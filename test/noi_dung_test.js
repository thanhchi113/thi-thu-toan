/**
 * Thử js/noi_dung.js: node test/noi_dung_test.js
 * Không mạng, không cổng, dữ liệu bịa. Trình sửa chạy trên một DOM giả nhỏ ở cuối tệp.
 */
'use strict';
const assert = require('assert');
const TEP = require.resolve('../js/noi_dung.js');

let kho = {}, khoHong = false;
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: function (k) { if (khoHong) throw new Error('chan'); return Object.prototype.hasOwnProperty.call(kho, k) ? kho[k] : null; },
    setItem: function (k, v) { if (khoHong) throw new Error('chan'); kho[k] = String(v); },
    removeItem: function (k) { if (khoHong) throw new Error('chan'); delete kho[k]; }
  }
});

/** Nạp lại mô-đun như khi mở lại trang */
function napLai() { delete require.cache[TEP]; return require(TEP); }
let ND = napLai();

let so = 0;
const viec = [];
function thu(ten, fn) { viec.push([ten, fn]); }
const cho = function (ms) { return new Promise(function (r) { setTimeout(r, ms || 0); }); };
const json = function (x) { return JSON.parse(JSON.stringify(x)); };

const DOC = [
  '<script>alert(1)</script>', '"><img src=x onerror=alert(1)>', '\' onmouseover=\'alert(1)', 'javascript:alert(1)',
  '</textarea><script>alert(1)</script>', '**<b onclick=alert(1)>**', '[x](javascript:alert(1))', '[<img src=x>](https://vi.du/"onx=1)', '$</span><script>alert(1)</script>$'
];

/** HTML chỉ được có thẻ và thuộc tính mà mô-đun tự đặt */
function anToan(html, ghiChu) {
  const cay = dung(html);
  cay.moi(function (e) {
    assert.ok(!/^(script|img|iframe|b|svg|object|style)$/.test(e.tag), ghiChu + ': có thẻ lạ ' + e.tag);
    Object.keys(e.tt).forEach(function (k) {
      if (k === 'onclick') assert.strictEqual(e.tt[k], "NoiDung.tat(this.getAttribute('data-nd-id'),this)");
      else assert.ok(!/^on/.test(k), ghiChu + ': có thuộc tính ' + k);
      if (k === 'href' || k === 'src') assert.ok(!/^\s*(javascript|data|vbscript):/i.test(e.tt[k]), ghiChu + ': link ' + e.tt[k]);
    });
  });
}

// ---------- Gộp dữ liệu ----------

thu('gop với dữ liệu hỏng', function () {
  const M = json(ND.MAC_DINH);
  [null, undefined, 0, 'abc', true, [], [1, 2], {}, NaN, function () {}, { muc: 5, menu: 'x', thongBao: {}, trangVao: [], lienHe: null, luyenTap: 3 }].forEach(function (x) {
    assert.deepStrictEqual(json(ND.gop(x)), M);
  });
  assert.deepStrictEqual(json(ND.gop(new Proxy({}, { getOwnPropertyDescriptor: function () { throw new Error('x'); } }))), M);
  const xau = JSON.parse('{"__proto__":{"ban":1},"la":2,"thuongHieu":{"__proto__":{"ban":1},"tenLop":"Lớp thử","la":1},"luyenTap":{"ten":{"__proto__":"x","constructor":"y","ly":"Lí"},"an":["__proto__","ly"]}}');
  const g = ND.gop(xau);
  assert.strictEqual({}.ban, undefined);
  assert.strictEqual(g.ban, undefined);
  assert.strictEqual(g.la, undefined);
  assert.strictEqual(g.thuongHieu.tenLop, 'Lớp thử');
  assert.strictEqual(g.thuongHieu.tenThay, M.thuongHieu.tenThay);
  assert.deepStrictEqual(Object.keys(g.luyenTap.ten), ['ly']);
  assert.deepStrictEqual(g.luyenTap.an, ['ly']);
  assert.notStrictEqual(ND.gop(null).menu, ND.gop(null).menu);
});

thu('gop giữ chỗ trống có chủ ý, chặn độ dài và số phần tử', function () {
  const g = ND.gop({ trangVao: { moTa: '', tieuDe1: '  ', diemManh: [], hienSoLieu: false, hienCaiApp: 'khong' }, menu: [], thuongHieu: { phuDe: 'x'.repeat(5000), tenLop: 12 }, thongBao: Array.from({ length: 200 }, function (_, i) { return { tieuDe: 'T' + i }; }) });
  assert.strictEqual(g.trangVao.moTa, '');
  assert.strictEqual(g.trangVao.tieuDe1, ND.MAC_DINH.trangVao.tieuDe1);
  assert.deepStrictEqual(g.trangVao.diemManh, []);
  assert.strictEqual(g.trangVao.hienSoLieu, false);
  assert.strictEqual(g.trangVao.hienCaiApp, true);
  assert.deepStrictEqual(g.menu, []);
  assert.ok(g.thuongHieu.phuDe.length <= 80);
  assert.strictEqual(g.thuongHieu.tenLop, '12');
  assert.ok(g.thongBao.length <= 30);
  assert.strictEqual(new Set(g.thongBao.map(function (x) { return x.id; })).size, g.thongBao.length);
});

thu('muc luôn đủ key, giữ thứ tự, còn ít nhất một mục hiện', function () {
  const du = ['exams', 'homeworks', 'readings', 'chibank', 'dgnl', 'grades', 'rewards'];
  const g = ND.gop({ muc: [{ key: 'grades', ten: 'Điểm số' }, { key: 'la' }, { key: 'exams', hien: false }, { key: 'grades', ten: 'Trùng' }, null] });
  assert.deepStrictEqual(g.muc.map(function (m) { return m.key; }), ['grades', 'exams', 'homeworks', 'readings', 'chibank', 'dgnl', 'rewards']);
  // Bản lưu cũ chưa có mục ĐGNL: mục mới đứng ngay sau Luyện tập
  assert.deepStrictEqual(ND.gop({ muc: ['chibank', 'exams', 'homeworks', 'readings', 'grades', 'rewards'].map(function (k) { return { key: k }; }) }).muc.map(function (m) { return m.key; }).slice(0, 3), ['chibank', 'dgnl', 'exams']);
  assert.strictEqual(g.muc[0].ten, 'Điểm số');
  assert.strictEqual(g.muc[0].tenNgan, 'Kết quả');
  assert.strictEqual(g.muc[1].hien, false);
  const an = ND.gop({ muc: du.map(function (k) { return { key: k, hien: false }; }) });
  assert.strictEqual(an.muc.filter(function (m) { return m.hien; }).length, 1);
  assert.deepStrictEqual(ND.gop({ menu: [{ ten: 'B', url: '#b' }, { ten: 'A', url: '#a' }] }).menu.map(function (m) { return m.ten; }), ['B', 'A']);
});

thu('gop hai lần như một lần', function () {
  const la = 'a\ud800 \u200b b\u0007  c';
  const bay = {
    capNhat: 12.7, thuongHieu: { tenThay: la, tenLop: 'x'.repeat(79) + ' 😀y' }, lienHe: { zalo: '0900 000 000', email: 'sai', sdt: 'abc', facebook: 'https://vi.du/' + "'".repeat(900) },
    menu: [{ ten: 'Không id', url: '#1' }, { id: 'menu-1', ten: 'Có id', url: '#2' }, { id: 'menu-1', ten: 'Trùng', url: '#3' }, { id: '<x>', ten: 'Id xấu', url: '/a' }],
    thongBao: DOC.map(function (x) { return { id: x, tieuDe: x, noiDung: x + '\r\n\r\n' + x, khoi: ['12', 9, 9, 'x', 99], lop: [x, x], tu: '2026-02-31', den: '2026-02-28', nut: { ten: x, url: x } }; }),
    trang: [{ ten: 'T', noiDung: ' \n a \t b \n\n' }], luyenTap: { ten: { 'mon a': ' Tên  ' }, thuTu: ['b', 'a', 'b'] }
  };
  const mot = ND.gop(bay);
  assert.deepStrictEqual(json(ND.gop(mot)), json(mot));
  assert.deepStrictEqual(json(ND.gop(json(mot))), json(mot));
  assert.strictEqual(mot.lienHe.zalo, 'https://zalo.me/0900000000');
  assert.strictEqual(mot.lienHe.email, '');
  assert.strictEqual(mot.lienHe.sdt, '');
  assert.deepStrictEqual(mot.thongBao[0].khoi, [9, 12]);
  assert.strictEqual(mot.thongBao[0].tu, '');
  assert.strictEqual(new Set(mot.menu.map(function (m) { return m.id; })).size, 4);
  assert.strictEqual(mot.menu[1].id, 'menu-1');
});

// ---------- Link, chữ ----------

thu('url chỉ nhận link an toàn', function () {
  ['https://vi.du/a?b=1&c=2#d', 'http://vi.du', 'HTTPS://VI.DU', 'mailto:a@vi.du', 'tel:0900', '/a/b', './a.html', 'tai-lieu.html#x', '#muc', '?a=b:c', 'a/b:c'].forEach(function (u) { assert.strictEqual(ND.url(u), u); });
  ['', '   ', null, {}, 5, 'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\nscript:alert(1)', 'java\tscript:x', '\u0001javascript:x', 'java\u200bscript:x', 'data:text/html,x', 'vbscript:x',
    'file:///c:/x', 'blob:x', '//evil.com', '/\\evil.com', '\\\\evil.com', '/\t/evil.com', 'https:evil', 'https://', 'http:///x', 'https://a.b/ c', 'https://a.b/"x', 'https://a.b/<x>', '&#106;avascript:x', 'javascript&colon;x', ':x', 'x'.repeat(3000)]
    .forEach(function (u) { assert.strictEqual(ND.url(u), '', 'phải chặn: ' + String(u).slice(0, 40)); });
  assert.strictEqual(ND.url("https://a.b/'x"), 'https://a.b/%27x');
  assert.strictEqual(ND.esc('<a b="c" d=\'e\'>&'), '&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;');
  assert.strictEqual(ND.icon('fa-star'), 'fa-star');
  ['fa-la"onx', 'constructor', '', null, 'fa-star fa-spin'].forEach(function (i) { assert.strictEqual(ND.icon(i), 'fa-link'); });
});

thu('vanBan', function () {
  const v = ND.vanBan;
  assert.strictEqual(v(''), '');
  assert.strictEqual(v(null), '');
  assert.strictEqual(v('a **b c** *d* e'), '<div class="nd-vb"><div class="nd-vb-doan">a <strong>b c</strong> <em>d</em> e</div></div>');
  assert.strictEqual(v('## Mục\n- một\n- **hai**\nxong\nhết'), '<div class="nd-vb"><h3>Mục</h3><ul><li>một</li><li><strong>hai</strong></li></ul><div class="nd-vb-doan">xong<br>hết</div></div>');
  assert.ok(v('xem [trang **này**](https://vi.du/?a=1&b=2)').includes('<a href="https://vi.du/?a=1&amp;b=2" target="_blank" rel="noopener">trang <strong>này</strong></a>'));
  assert.ok(!v('[x](javascript:alert(1))').includes('<a'));
  assert.ok(!v('2*3*4').includes('<em>'));
  assert.ok(v('$x<y$ và $$a^2$$').includes('$x&lt;y$ và $$a^2$$'));
  DOC.forEach(function (x) { anToan(v(x), 'vanBan ' + x); anToan(v('- ' + x + '\n## ' + x), 'vanBan ' + x); });
  assert.ok(!v('a\u00010\u0002b').includes('\u0001'));

  globalThis.MathRenderer = require('../js/math_renderer.js');
  assert.ok(v('Tính $x<y^2$ nhé').includes('Tính <span class="mst-math">x&lt;y^2</span> nhé'));
  assert.ok(v('$$\\dfrac{1}{2}$$').includes('<div class="mst-math mst-math-block" data-d="1">'));
  assert.ok(v('[bài $x^2$](#a)').includes('<a href="#a" rel="noopener">bài <span class="mst-math">x^2</span></a>'));
  assert.ok(!v('Học phí 500$ và 600$ một tháng').includes('mst-math'));
  assert.ok(v('giá 5\\$').includes('giá 5$'));
  DOC.forEach(function (x) { anToan(v(x + ' $' + x + '$'), 'vanBan có công thức ' + x); });
  delete globalThis.MathRenderer;
});

thu('chặn chèn mã ở mọi trường', function () {
  DOC.forEach(function (x) {
    const hong = JSON.parse(JSON.stringify(ND.MAC_DINH), function (k, v) { return typeof v === 'string' && k !== 'key' ? x : v; });
    hong.thongBao = [{ id: x, tieuDe: x, noiDung: x, loai: x, tu: x, den: x, cho: x, khoi: [x], lop: [x], nut: { ten: x, url: x } }];
    hong.lienKet = [{ id: x, ten: x, moTa: x, url: 'https://vi.du/', icon: x }, { ten: x, url: x }];
    hong.trang = [{ id: x, ten: x, icon: x, noiDung: x }];
    hong.luyenTap = { an: [x], thuTu: [x], ten: { [x]: x } };
    const g = ND.gop(hong);
    [].concat(g.menu, g.lienKet, g.thongBao.map(function (t) { return t.nut; }), [{ url: g.lienHe.zalo }, { url: g.lienHe.facebook }, { url: g.lienHe.website }]).forEach(function (l) { assert.ok(l.url === '' || ND.url(l.url) === l.url); });
    g.thongBao.concat(g.menu, g.lienKet, g.trang).forEach(function (t) { assert.ok(/^[A-Za-z0-9_-]+$/.test(t.id)); });
    assert.strictEqual(g.trang[0].icon, 'fa-link');
    assert.strictEqual(g.thongBao[0].loai, 'tin');
    anToan(ND.thongBaoHtml(g.thongBao), 'thongBaoHtml');
    anToan(ND.thongBaoHtml([{ id: x, tieuDe: x, noiDung: x, loai: x, nut: { ten: x, url: x } }]), 'thongBaoHtml thô');
  });
});

// ---------- Thông báo ----------

thu('thongBao theo ngày, vai trò, khối, lớp', function () {
  kho = {};
  const co = function (tc) { return ND.thongBao(tc).map(function (x) { return x.id; }).join(' '); };
  ND.dat({ thongBao: [
    { id: 'a', tieuDe: 'Mọi người' }, { id: 'b', tieuDe: 'Khách', cho: 'khach' }, { id: 'c', tieuDe: 'Khối 12', cho: 'hocsinh', khoi: [12] },
    { id: 'd', tieuDe: 'Lớp', cho: 'hocsinh', lop: ['12A1'] }, { id: 'e', tieuDe: 'Ngày', tu: '2027-01-02', den: '2027-01-03' }, { id: 'f', tieuDe: 'Ẩn', hien: false }, { id: 'g', tieuDe: 'Khối 9', khoi: [9] }
  ] });
  const luc = function (s) { return Date.parse(s); };
  assert.strictEqual(co({ vaiTro: 'khach', now: luc('2027-01-01T12:00:00+07:00') }), 'a b');
  assert.strictEqual(co({ vaiTro: 'hocsinh', khoi: 12, lop: '12a1 ', now: luc('2027-01-01T23:59:59+07:00') }), 'a c d');
  assert.strictEqual(co({ vaiTro: 'hocsinh', khoi: '12', lop: '12A2', now: luc('2027-01-02T00:00:00+07:00') }), 'a c e');
  assert.strictEqual(co({ vaiTro: 'hocsinh', khoi: 9, now: new Date('2027-01-03T23:59:59+07:00') }), 'a e g');
  assert.strictEqual(co({ vaiTro: 'hocsinh', khoi: 9, now: luc('2027-01-04T00:00:00+07:00') }), 'a g');
  assert.ok(Array.isArray(ND.thongBao()));
});

thu('tắt thông báo, sửa nội dung thì hiện lại, máy chặn lưu trữ vẫn chạy', function () {
  kho = {};
  const nd = { thongBao: [{ id: 'a', tieuDe: 'Một' }, { id: 'b', tieuDe: 'Hai' }] };
  ND.dat(nd);
  const con = function () { return ND.thongBao({ vaiTro: 'khach' }).map(function (x) { return x.id; }).join(' '); };
  const khung = dung(ND.thongBaoHtml(ND.thongBao({ vaiTro: 'khach' })));
  assert.strictEqual(khung.querySelectorAll('[data-nd-tb]').length, 2);
  ND.tat('a', khung.querySelectorAll('.nd-tb-dong')[0]);
  assert.strictEqual(khung.querySelectorAll('[data-nd-tb]').length, 1);
  assert.strictEqual(con(), 'b');
  ND = napLai(); ND.dat(nd);
  assert.strictEqual(con(), 'b');
  nd.thongBao[0].noiDung = 'Đã sửa'; ND.dat(nd);
  assert.strictEqual(con(), 'a b');
  khoHong = true;
  assert.strictEqual(con(), 'a b');
  ND.tat('b', null);
  assert.strictEqual(con(), 'a');
  ND.tat('khong-co', null);
  khoHong = false;
  kho = { nd_da_tat: '{"hỏng' };
  assert.strictEqual(ND.thongBaoHtml([]), '');
  assert.strictEqual(ND.thongBaoHtml(null), '');
});

thu('dat và lay', function () {
  ND = napLai();
  assert.deepStrictEqual(json(ND.lay()), json(ND.MAC_DINH));
  ND.dat({ thuongHieu: { tenLop: 'Lớp Lí' } });
  assert.strictEqual(ND.lay().thuongHieu.tenLop, 'Lớp Lí');
  assert.strictEqual(ND.lay(), ND.lay());
});

// ---------- Trình sửa ----------

function moThu(them) {
  const host = new Nut('div');
  const nk = { luu: [], tin: [], hoi: [], traLoi: true, kq: { ok: true } };
  const ts = ND.moTrinhSua(host, Object.assign({
    noiDung: { capNhat: 5 }, cacMon: [{ key: 'toan', label: 'Toán' }, { key: 'ly.10', label: 'Vật lí' }, { key: 'anh', label: 'Tiếng Anh' }], cacLop: ['12A1', '9B'],
    luu: async function (o) { nk.luu.push(o); await cho(1); if (nk.kq instanceof Error) throw nk.kq; return nk.kq; },
    baoTin: function (c, k) { nk.tin.push(k + ':' + c); }, hoi: async function (c) { nk.hoi.push(c); return nk.traLoi; }
  }, them));
  const m = {
    host: host, nk: nk, ts: ts,
    o: function (d) { return host.querySelectorAll('[data-nd-truong]').find(function (x) { return x.getAttribute('data-nd-truong') === d; }); },
    nut: function (v, d, g) { return host.querySelectorAll('[data-nd-viec="' + v + '"]').find(function (b) { return (d == null || b.getAttribute('data-nd-duong') === d) && (g == null || b.getAttribute('data-nd-gt') === String(g)); }); },
    bam: async function (v, d, g) { const b = m.nut(v, d, g); assert.ok(b, 'không thấy nút ' + v + ' ' + d + ' ' + g); assert.ok(!b.disabled, 'nút đang khoá ' + v); b.phat('click'); await cho(4); },
    go: function (d, chu, xong) { const e = m.o(d); assert.ok(e, 'không thấy ô ' + d); e.value = chu; e.phat('input'); if (xong !== false) e.phat('change'); return e; },
    loi: function (d) { const p = host.querySelectorAll('[data-nd-loi]').find(function (x) { return x.getAttribute('data-nd-loi') === d; }); return p && !p.hidden ? p.textContent : ''; },
    thanh: function () { return host.querySelector('[data-nd-cho="luu"]'); }
  };
  return m;
}
function moiTrang() { kho = {}; ND = napLai(); }

function kiemCay(m, ghiChu) {
  const id = new Set();
  m.host.moi(function (e) { if (e.tt.id) { assert.ok(!id.has(e.tt.id), 'trùng id'); id.add(e.tt.id); } });
  m.host.moi(function (e) {
    if (e.tag === 'label') assert.ok(id.has(e.tt.for), ghiChu + ': label không gắn ô');
    if (e.tt['data-nd-truong']) assert.ok(e.tt['aria-describedby'].split(' ').every(function (x) { return id.has(x); }));
    if (e.tag === 'button') { assert.strictEqual(e.tt.type, 'button'); assert.ok(e.tt['aria-label'] || e.textContent.trim(), ghiChu + ': nút không tên'); }
  });
}

thu('mở đủ các phần, chữ độc không thành mã', async function () {
  for (const x of ['Bình thường'].concat(DOC)) {
    moiTrang();
    const nd = {
      thuongHieu: { tenLop: x, tenThay: x }, trangVao: { nhan: x, tieuDe1: x, moTa: x, diemManh: [{ chu: x }], soLieu: [{ so: x, chu: x }] },
      thongBao: [{ tieuDe: x, noiDung: x, lop: [x] }], trang: [{ ten: x, noiDung: x }], lienKet: [{ ten: x, moTa: x, url: 'https://vi.du/' }], muc: [{ key: 'exams', ten: x, moTa: x }], luyenTap: { ten: { toan: x } }
    };
    const m = moThu({ noiDung: nd, cacLop: [x], cacMon: [{ key: x, label: x }, { key: 'toan', label: 'Toán' }] });
    assert.strictEqual(m.host.querySelector('[aria-current]').getAttribute('data-nd-gt'), 'thongbao');
    for (const p of ['thongbao', 'trangvao', 'muc', 'trang', 'lienket', 'menu', 'luyentap', 'saoluu']) {
      await m.bam('phan', null, p);
      const n = m.host.querySelectorAll('[data-nd-viec="mo"]');
      if (n.length) { n[0].phat('click'); await cho(); }
      anToan(m.host.innerHTML, p);
      kiemCay(m, p);
    }
    assert.strictEqual(m.ts.coThayDoi(), false);
    assert.ok(m.thanh().hidden);
    m.ts.destroy();
    assert.strictEqual(m.host.con.length, 0);
    assert.strictEqual(m.host.soNghe(), 0);
  }
});

thu('thêm thông báo, xem trước, báo lỗi, lưu', async function () {
  moiTrang();
  const m = moThu();
  await m.bam('them', 'thongBao');
  assert.ok(m.ts.coThayDoi());
  assert.ok(!m.thanh().hidden);
  assert.strictEqual(dangChon, m.o('thongBao.0.tieuDe'));
  assert.strictEqual(m.loi('thongBao.0.tieuDe'), '');

  await m.bam('luu');
  assert.strictEqual(m.nk.luu.length, 0);
  assert.ok(/tiêu đề/.test(m.loi('thongBao.0.tieuDe')));

  const o = m.go('thongBao.0.tieuDe', 'Nghỉ <b>tối</b> thứ sáu', false);
  assert.strictEqual(m.o('thongBao.0.tieuDe'), o, 'gõ chữ không được vẽ lại ô');
  assert.strictEqual(m.loi('thongBao.0.tieuDe'), '');
  assert.ok(m.host.querySelector('[data-nd-xem]').textContent.includes('Nghỉ <b>tối</b> thứ sáu'));
  assert.strictEqual(m.host.querySelector('[data-nd-ten="thongBao.0"]').textContent, 'Nghỉ <b>tối</b> thứ sáu');
  m.go('thongBao.0.tu', '2027-02-10');
  m.go('thongBao.0.den', '2027-02-01');
  assert.ok(/trước ngày bắt đầu/.test(m.loi('thongBao.0.den')));
  m.go('thongBao.0.nut.ten', 'Xem lịch');
  m.go('thongBao.0.nut.url', 'javascript:alert(1)');
  assert.ok(/Link chưa đúng/.test(m.loi('thongBao.0.nut.url')));
  await m.bam('phan', null, 'menu');
  await m.bam('luu');
  assert.strictEqual(m.nk.luu.length, 0);
  assert.strictEqual(m.host.querySelector('[aria-current]').getAttribute('data-nd-gt'), 'thongbao');
  assert.strictEqual(dangChon, m.o('thongBao.0.den'));

  m.go('thongBao.0.den', '2027-02-20');
  assert.strictEqual(m.go('thongBao.0.nut.url', 'lop.vi-du.vn/lich').value, 'https://lop.vi-du.vn/lich');
  await m.bam('chonnhieu', 'thongBao.0.khoi', 12);
  await m.bam('chonnhieu', 'thongBao.0.khoi', 9);
  await m.bam('chonnhieu', 'thongBao.0.lop', '9B');
  await m.bam('chon', 'thongBao.0.loai', 'quantrong');
  await m.bam('chon', 'thongBao.0.cho', 'khach');
  assert.ok(m.host.querySelector('[data-nd-hoc-sinh]').hidden);
  await m.bam('chon', 'thongBao.0.cho', 'hocsinh');
  assert.ok(!m.host.querySelector('[data-nd-hoc-sinh]').hidden);
  m.nut('luu').phat('click');
  assert.ok(m.nut('luu').disabled && m.nut('bo').disabled, 'đang lưu phải khoá nút');
  await cho(10);
  assert.strictEqual(m.nk.luu.length, 1);
  const x = m.nk.luu[0].thongBao[0];
  assert.deepStrictEqual([x.khoi, x.lop, x.loai, x.cho, x.nut.url, x.tu, x.den], [[9, 12], ['9B'], 'quantrong', 'hocsinh', 'https://lop.vi-du.vn/lich', '2027-02-10', '2027-02-20']);
  assert.ok(m.nk.luu[0].capNhat > 1e12);
  assert.ok(m.thanh().hidden && !m.ts.coThayDoi());
  assert.strictEqual(ND.lay().thongBao.length, 1);
  assert.strictEqual(kho.nd_nhap, undefined);
  assert.strictEqual(JSON.parse(kho.nd_lich_su).length, 2);
  m.ts.destroy();
});

thu('lưu lỗi giữ nguyên nội dung', async function () {
  moiTrang();
  const m = moThu();
  await m.bam('phan', null, 'trangvao');
  m.go('thuongHieu.tenLop', 'Lớp Hoá');
  for (const kq of [{ ok: false, error: 'Hết phiên <i>đăng nhập</i>' }, new Error('Mất mạng'), null]) {
    m.nk.kq = kq;
    await m.bam('luu');
    await cho(5);
    assert.ok(/^Chưa lưu được/.test(m.thanh().querySelector('[data-nd-cho="luuchu"]').textContent));
    assert.ok(!m.nut('luu').disabled);
    assert.strictEqual(m.o('thuongHieu.tenLop').value, 'Lớp Hoá');
    assert.ok(m.ts.coThayDoi());
  }
  assert.ok(!m.host.querySelector('i.la'));
  m.nk.kq = { ok: true };
  // Sửa tiếp trong lúc đang lưu thì chỗ sửa sau không mất
  m.nut('luu').phat('click');
  m.go('thuongHieu.phuDe', 'Khối 10');
  await cho(10);
  assert.strictEqual(m.o('thuongHieu.phuDe').value, 'Khối 10');
  assert.ok(m.ts.coThayDoi());
  await m.bam('bo');
  assert.strictEqual(m.o('thuongHieu.tenLop').value, 'Lớp Hoá');
  assert.ok(!m.ts.coThayDoi());
  m.ts.destroy();
});

thu('xếp thứ tự, ẩn hiện, xoá, môn luyện tập', async function () {
  moiTrang();
  const m = moThu();
  await m.bam('phan', null, 'muc');
  await m.bam('xuong', 'muc.0');
  assert.strictEqual(dangChon, m.nut('xuong', 'muc.1'));
  for (let i = 0; i < 6; i++) await m.bam('bat', 'muc.' + i + '.hien');
  await m.bam('bat', 'muc.6.hien');
  assert.strictEqual(m.nut('bat', 'muc.6.hien').getAttribute('aria-checked'), 'true');
  assert.ok(m.nk.tin.some(function (t) { return /ít nhất một mục/.test(t); }));
  await m.bam('bat', 'muc.0.hien');

  await m.bam('phan', null, 'menu');
  m.nk.traLoi = false;
  await m.bam('xoa', 'menu.1');
  assert.strictEqual(m.host.querySelectorAll('[data-nd-dong]').length, 5);
  m.nk.traLoi = true;
  await m.bam('mo', 'menu.2');
  await m.bam('xoa', 'menu.1');
  assert.strictEqual(m.o('menu.1.ten').value, 'Thành tích');

  await m.bam('phan', null, 'luyentap');
  await m.bam('monlen', 'anh');
  m.go('luyenTap.ten.ly.10', 'Lí 10');
  await m.bam('batmon', 'toan');

  await m.bam('phan', null, 'trang');
  await m.bam('them', 'trang');
  m.go('trang.0.ten', 'Nội quy');
  await m.bam('icon', 'trang.0.icon', 'fa-flask');
  const o = m.go('trang.0.noiDung', 'một\nhai');
  o.setSelectionRange(0, 7); await m.bam('dinhdang', null, 'ds');
  assert.strictEqual(o.value, '- một\n- hai');
  o.setSelectionRange(2, 6); await m.bam('dinhdang', null, 'dam');
  assert.strictEqual(o.value, '- **một**\n- hai');
  o.setSelectionRange(12, 15); await m.bam('dinhdang', null, 'lk');
  assert.strictEqual(o.value, '- **một**\n- [hai](https://)');
  assert.strictEqual(o.value.slice(o.selectionStart, o.selectionEnd), 'https://');
  assert.ok(m.host.querySelector('[data-nd-xem]').querySelector('strong'));

  await m.bam('luu'); await cho(5);
  const g = m.nk.luu[0];
  assert.deepStrictEqual(g.muc.map(function (x) { return x.key; }).slice(0, 2), ['homeworks', 'exams']);
  assert.deepStrictEqual(g.muc.map(function (x) { return x.hien; }), [true, false, false, false, false, false, true]);
  assert.deepStrictEqual(g.menu.map(function (x) { return x.ten; }), ['Giới thiệu', 'Thành tích', 'Tài liệu', 'Tra cứu điểm']);
  assert.deepStrictEqual(g.luyenTap, { an: ['toan'], ten: { 'ly.10': 'Lí 10' }, thuTu: ['toan', 'anh', 'ly.10'] });
  assert.strictEqual(g.trang[0].icon, 'fa-flask');
  m.ts.destroy();
});

thu('bản nháp', async function () {
  moiTrang();
  let m = moThu();
  await m.bam('phan', null, 'lienket');
  await m.bam('them', 'lienKet');
  m.go('lienKet.0.url', 'chua xong');
  m.ts.destroy();
  assert.ok(kho.nd_nhap);
  // Trang chính vẽ lại ngay: giữ chỗ đang sửa, không hỏi
  m = moThu();
  assert.strictEqual(m.o('lienKet.0.url').value, 'chua xong');
  assert.ok(m.host.querySelector('[data-nd-cho="dai"]').hidden);
  m.ts.destroy();
  // Mở lại trang: hỏi
  ND = napLai();
  m = moThu();
  assert.ok(!m.host.querySelector('[data-nd-cho="dai"]').hidden);
  assert.ok(!m.ts.coThayDoi());
  m.ts.destroy();
  ND = napLai();
  m = moThu();
  await m.bam('dungnhap');
  await m.bam('phan', null, 'lienket');
  await m.bam('mo', 'lienKet.0');
  assert.strictEqual(m.o('lienKet.0.url').value, 'chua xong');
  assert.ok(m.ts.coThayDoi());
  m.ts.destroy();
  ND = napLai();
  m = moThu();
  await m.bam('bonhap');
  assert.strictEqual(kho.nd_nhap, undefined);
  m.ts.destroy();
  kho.nd_nhap = '{hỏng'; ND = napLai();
  m = moThu(); m.ts.destroy();
  khoHong = true; ND = napLai();
  m = moThu(); await m.bam('them', 'thongBao'); m.go('thongBao.0.tieuDe', 'Thử'); await m.bam('luu'); await cho(5);
  assert.strictEqual(m.nk.luu.length, 1);
  m.ts.destroy(); khoHong = false;
});

thu('sao lưu, nạp tệp, về mặc định, quay lại bản cũ', async function () {
  moiTrang();
  const m = moThu();
  for (let i = 1; i <= 6; i++) {
    await m.bam('phan', null, 'trangvao');
    m.go('thuongHieu.tenLop', 'Lớp ' + i);
    await m.bam('luu'); await cho(5);
  }
  await m.bam('phan', null, 'saoluu');
  assert.strictEqual(m.host.querySelectorAll('[data-nd-viec="quaylai"]').length, 5);
  await m.bam('quaylai', null, 1);
  assert.ok(m.ts.coThayDoi());
  await m.bam('luu'); await cho(5);
  assert.strictEqual(m.nk.luu[6].thuongHieu.tenLop, 'Lớp 5');

  const nap = async function (chu) { const o = m.host.querySelector('[data-nd-tep]'); o.files = [{ size: chu.length, text: async function () { return chu; } }]; o.phat('change'); await cho(8); };
  await nap('không phải json');
  await nap('{"la":1}');
  assert.strictEqual(m.nk.tin.filter(function (t) { return /không phải tệp sao lưu/.test(t); }).length, 2);
  assert.ok(!m.ts.coThayDoi());
  await nap('\ufeff' + JSON.stringify({ thuongHieu: { tenLop: 'Từ tệp' }, menu: [{ ten: 'x', url: 'javascript:x' }] }));
  await m.bam('luu'); await cho(5);
  assert.strictEqual(m.nk.luu[7].thuongHieu.tenLop, 'Từ tệp');
  assert.deepStrictEqual(m.nk.luu[7].menu, []);
  await m.bam('macdinh', null, 'menu');
  await m.bam('luu'); await cho(5);
  assert.strictEqual(m.nk.luu[8].menu.length, 5);
  assert.strictEqual(m.nk.luu[8].thuongHieu.tenLop, 'Từ tệp');
  await m.bam('macdinh', null, 'tatca');
  await m.bam('luu'); await cho(5);
  assert.deepStrictEqual(Object.assign(json(m.nk.luu[9]), { capNhat: 0 }), json(ND.MAC_DINH));
  m.ts.destroy();
});

// ---------- DOM giả: đủ cho HTML mà mô-đun sinh ra ----------

const RONG = /^(input|br|img|hr)$/;
let dangChon = null;
function giaiMa(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&'); }
function maHoa(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

class Nut {
  constructor(tag) { this.tag = tag; this.tt = {}; this.con = []; this.parentNode = null; this.nghe = {}; this.selectionStart = this.selectionEnd = 0; }
  getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.tt, k) ? this.tt[k] : null; }
  setAttribute(k, v) { this.tt[k] = String(v); }
  removeAttribute(k) { delete this.tt[k]; }
  get hidden() { return 'hidden' in this.tt; } set hidden(v) { if (v) this.tt.hidden = ''; else delete this.tt.hidden; }
  get disabled() { return 'disabled' in this.tt; } set disabled(v) { if (v) this.tt.disabled = ''; else delete this.tt.disabled; }
  get type() { return this.tt.type; }
  get value() { return this._v !== undefined ? this._v : (this.tag === 'textarea' ? this.textContent : this.tt.value || ''); } set value(v) { this._v = String(v); }
  get classList() {
    const n = this, ds = function () { return (n.tt.class || '').split(/\s+/).filter(Boolean); };
    return {
      contains: function (c) { return ds().includes(c); },
      toggle: function (c, bat) { const l = ds().filter(function (x) { return x !== c; }); if (bat) l.push(c); n.tt.class = l.join(' '); }
    };
  }
  moi(fn) { this.con.forEach(function (c) { if (c instanceof Nut) { fn(c); c.moi(fn); } }); }
  get textContent() { return this.con.map(function (c) { return c instanceof Nut ? c.textContent : c; }).join(''); } set textContent(s) { this.con = s === '' ? [] : [String(s)]; }
  get innerHTML() {
    return this.con.map(function (c) {
      if (!(c instanceof Nut)) return maHoa(c);
      const dau = '<' + c.tag + Object.keys(c.tt).map(function (k) { return ' ' + k + '="' + maHoa(c.tt[k]) + '"'; }).join('') + '>';
      return RONG.test(c.tag) ? dau : dau + c.innerHTML + '</' + c.tag + '>';
    }).join('');
  }
  set innerHTML(h) {
    this.con.forEach(function (c) { if (c instanceof Nut) c.parentNode = null; });
    this.con = [];
    let cha = this, m, i = 0;
    const them = function (n) { if (n instanceof Nut) n.parentNode = cha; cha.con.push(n); };
    const re = /<\/([a-z0-9]+)>|<([a-z0-9]+)((?:\s+[a-z-]+(?:="[^"]*")?)*)\s*>/g;
    while ((m = re.exec(h))) {
      const chu = h.slice(i, m.index);
      assert.ok(!/[<>]/.test(chu), 'HTML lỗi gần: ' + chu.slice(0, 80));
      if (chu) them(giaiMa(chu));
      i = re.lastIndex;
      if (m[1]) { assert.strictEqual(cha.tag, m[1], 'thẻ đóng lệch gần: ' + h.slice(Math.max(0, i - 80), i)); cha = cha.parentNode; continue; }
      const n = new Nut(m[2]);
      (m[3].match(/[a-z-]+(?:="[^"]*")?/g) || []).forEach(function (a) { const p = a.indexOf('='); if (p < 0) n.tt[a] = ''; else n.tt[a.slice(0, p)] = giaiMa(a.slice(p + 2, -1)); });
      them(n);
      if (!RONG.test(n.tag)) cha = n;
    }
    assert.strictEqual(cha, this, 'thiếu thẻ đóng');
    assert.ok(!/[<>]/.test(h.slice(i)), 'HTML lỗi ở cuối: ' + h.slice(i, i + 80));
    if (i < h.length) them(giaiMa(h.slice(i)));
  }
  matches(sel) {
    const n = this;
    return (sel.match(/^[a-z0-9]+|\.[\w-]+|\[[\w-]+(?:="[^"]*")?\]/g) || []).every(function (p) {
      if (p[0] === '.') return n.classList.contains(p.slice(1));
      if (p[0] === '[') { const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(p); return m[1] in n.tt && (m[2] === undefined || n.tt[m[1]] === m[2]); }
      return n.tag === p;
    });
  }
  querySelectorAll(sel) { const ra = []; this.moi(function (e) { if (e.matches(sel)) ra.push(e); }); return ra; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { let n = this; while (n && !n.matches(sel)) n = n.parentNode; return n; }
  remove() { if (this.parentNode) this.parentNode.con.splice(this.parentNode.con.indexOf(this), 1); this.parentNode = null; }
  focus() { dangChon = this; }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  addEventListener(k, fn) { (this.nghe[k] = this.nghe[k] || new Set()).add(fn); }
  removeEventListener(k, fn) { if (this.nghe[k]) this.nghe[k].delete(fn); }
  soNghe() { return Object.values(this.nghe).reduce(function (t, s) { return t + s.size; }, 0); }
  phat(k) { const e = { target: this, preventDefault: function () {} }; for (let n = this; n; n = n.parentNode) if (n.nghe[k]) n.nghe[k].forEach(function (fn) { fn(e); }); }
}
function dung(h) { const n = new Nut('div'); n.innerHTML = h; return n; }

(async function () {
  const t0 = Date.now();
  let hong = 0;
  for (const v of viec) {
    khoHong = false;
    try { await v[1](); so++; } catch (e) { hong++; console.error('HỎNG: ' + v[0] + '\n' + (e && e.stack || e)); }
  }
  console.log((hong ? 'CÒN LỖI' : 'ĐẠT') + ': ' + so + '/' + viec.length + ' bài thử nội dung trang web (' + (Date.now() - t0) + ' ms)');
  process.exit(hong ? 1 : 0);
}());
