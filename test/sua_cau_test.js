// Kiểm thử phần giáo viên sửa, ẩn, thêm câu: node test/sua_cau_test.js
// Kho nhỏ bịa trong bộ nhớ, trang giả đủ dùng; không mạng, không đọc bank/.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nap = (f) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8'), { filename: f + '.js' });

// ---------- Trang giả ----------
const RONG = new Set(['input', 'img', 'br', 'hr']);
const maHtml = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0' };
const giaiMa = (s) => s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, k) => maHtml[k]);
class Nut {
  constructor(tag) { this.tag = tag; this.tagName = tag.toUpperCase(); this.nodeType = 1; this.attr = {}; this.con = []; this.cha = null; this.nghe = {}; this.scrollTop = 0; this.style = {}; }
  get parentNode() { return this.cha; }
  get parentElement() { return this.cha instanceof Nut ? this.cha : null; }
  get children() { return this.con.filter((c) => c instanceof Nut); }
  get firstElementChild() { return this.children[0] || null; }
  getAttribute(k) { return k in this.attr ? this.attr[k] : null; }
  setAttribute(k, v) { this.attr[k] = String(v); }
  removeAttribute(k) { delete this.attr[k]; }
  hasAttribute(k) { return k in this.attr; }
  get id() { return this.attr.id || ''; } set id(v) { this.attr.id = v; }
  get className() { return this.attr.class || ''; } set className(v) { this.attr.class = v; }
  get classList() {
    const ds = () => this.className.split(/\s+/).filter(Boolean);
    const ghi = (l) => { this.className = l.join(' '); };
    return { contains: (c) => ds().includes(c), add: (c) => { if (!ds().includes(c)) ghi(ds().concat(c)); }, remove: (c) => ghi(ds().filter((x) => x !== c)), toggle: function (c, co) { const on = co === undefined ? !ds().includes(c) : co; if (on) this.add(c); else this.remove(c); return on; } };
  }
  get textContent() { return this.con.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this.con = [String(v)]; }
  set innerHTML(h) { this.con.forEach((c) => { if (c instanceof Nut) c.cha = null; }); this.con = []; docHtml(String(h), this); }
  get value() {
    if (this.tag === 'select') { const op = this.querySelectorAll('option'); const c = this._v != null ? op.find((x) => x.attr.value === this._v) : op.find((x) => 'selected' in x.attr) || op[0]; return c ? c.attr.value : ''; }
    return this._v != null ? this._v : (this.tag === 'textarea' ? this.textContent : this.attr.value || '');
  }
  set value(v) { this._v = String(v); this.selectionStart = this.selectionEnd = this._v.length; }
  appendChild(c) { c.cha = this; this.con.push(c); return c; }
  remove() { if (this.cha) { this.cha.con = this.cha.con.filter((c) => c !== this); this.cha = null; } }
  replaceWith(n) { const i = this.cha.con.indexOf(this); n.cha = this.cha; this.cha.con[i] = n; this.cha = null; }
  contains(x) { for (; x; x = x.cha) if (x === this) return true; return false; }
  get isConnected() { return document.documentElement.contains(this); }
  tatCa() { return this.children.reduce((l, c) => l.concat(c, c.tatCa()), []); }
  querySelectorAll(s) { return this.tatCa().filter((x) => x.matches(s)); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  matches(s) {
    return tach(s, ',').some((mot) => {
      const b = tach(mot.trim(), ' ');
      if (!khop(this, b.pop())) return false;
      let x = this.cha;
      while (b.length) { while (x && !(x instanceof Nut && khop(x, b[b.length - 1]))) x = x.cha; if (!x) return false; b.pop(); x = x.cha; }
      return true;
    });
  }
  closest(s) { for (let x = this; x instanceof Nut; x = x.cha) if (x.matches(s)) return x; return null; }
  addEventListener(k, f) { (this.nghe[k] = this.nghe[k] || []).push(f); }
  removeEventListener(k, f) { this.nghe[k] = (this.nghe[k] || []).filter((x) => x !== f); }
  focus() { document.activeElement = this; ban(this, 'focusin'); }
  click() { ban(this, 'click'); }
  setSelectionRange(a, b) { this.selectionStart = a; this.selectionEnd = b; }
  getClientRects() { return [1]; }
  getBoundingClientRect() { return { width: 10, height: 10, top: 0, left: 0 }; }
  scrollIntoView() {}
}
['disabled', 'hidden', 'checked', 'readOnly'].forEach((k) => Object.defineProperty(Nut.prototype, k, { get() { return k.toLowerCase() in this.attr; }, set(v) { if (v) this.attr[k.toLowerCase()] = ''; else delete this.attr[k.toLowerCase()]; } }));
function tach(s, dau) { const r = ['']; let o = 0; for (const c of s) { if (c === '[' || c === '(') o++; if (c === ']' || c === ')') o--; if (c === dau && !o) r.push(''); else r[r.length - 1] += c; } return r.filter((x) => x.trim()); }
function khop(x, s) {
  const re = /:not\(([^)]*)\)|\[([\w-]+)(?:="([^"]*)")?\]|\.([\w-]+)|#([\w-]+)|([a-z][a-z0-9]*)/gy;
  let m, het = 0;
  while ((m = re.exec(s))) {
    het = re.lastIndex;
    if (m[1] !== undefined ? khop(x, m[1]) : m[2] ? !(m[2] in x.attr) || (m[3] !== undefined && x.attr[m[2]] !== m[3]) : m[4] ? !x.classList.contains(m[4]) : m[5] ? x.id !== m[5] : x.tag !== m[6]) return false;
  }
  if (het !== s.length) throw new Error('Trang giả chưa hiểu bộ chọn ' + s);
  return true;
}
function docHtml(h, goc) {
  const re = /<\/([a-z0-9]+)>|<([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)|</gi;
  let cha = goc, m;
  while ((m = re.exec(h))) {
    if (m[1]) { let x = cha; while (x !== goc && x.tag !== m[1].toLowerCase()) x = x.cha; assert.ok(x !== goc, 'Thẻ đóng thừa </' + m[1] + '>'); assert.strictEqual(x, cha, 'Thẻ lồng sai quanh </' + m[1] + '>'); cha = x.cha; }
    else if (m[2]) {
      const n = new Nut(m[2].toLowerCase());
      m[3].replace(/([\w-]+)(?:="([^"]*)")?/g, (_, k, v) => { assert.ok(!/^on/i.test(k), 'Không gắn mã lệnh trong thẻ: ' + k); n.attr[k] = giaiMa(v || ''); return ''; });
      n.cha = cha; cha.con.push(n);
      if (!RONG.has(n.tag) && !m[4]) cha = n;
    } else if (m[5]) cha.con.push(giaiMa(m[5]));
    else assert.fail('Dấu < chưa được đổi trong: ' + h.slice(Math.max(0, m.index - 40), m.index + 40));
  }
  assert.strictEqual(cha, goc, 'Thiếu thẻ đóng của ' + cha.tag);
}
function ban(el, kieu, them) {
  if (el.disabled && kieu === 'click') return null;
  const ev = Object.assign({ type: kieu, target: el, dung: false, preventDefault() { this.chan = true; }, stopPropagation() { this.dung = true; } }, them);
  (document.bat[kieu] || []).slice().forEach((f) => f(ev));
  for (let x = el; x && !ev.dung; x = x.cha) (x.nghe[kieu] || []).slice().forEach((f) => f(ev));
  if (!ev.dung) (document.nghe[kieu] || []).slice().forEach((f) => f(ev));
  return ev;
}
const html = new Nut('html');
globalThis.document = {
  documentElement: html, body: html.appendChild(new Nut('body')), nghe: {}, bat: {}, readyState: 'complete', nodeType: 9,
  createElement: (t) => new Nut(t),
  addEventListener(k, f, c) { const o = c ? this.bat : this.nghe; (o[k] = o[k] || []).push(f); },
  removeEventListener(k, f, c) { const o = c ? this.bat : this.nghe; o[k] = (o[k] || []).filter((x) => x !== f); },
  querySelector: (s) => html.querySelector(s), querySelectorAll: (s) => html.querySelectorAll(s), getElementById: (i) => html.querySelector('#' + i)
};
document.activeElement = document.body;
globalThis.addEventListener = globalThis.removeEventListener = () => {};
const boNho = {};
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k) => (k in boNho ? boNho[k] : null), setItem: (k, v) => { boNho[k] = String(v); }, removeItem: (k) => { delete boNho[k]; } } });
// KaTeX giả: \sai là công thức hỏng
globalThis.katex = { renderToString: (t) => { if (/\\sai/.test(t)) throw new Error('hỏng'); return '<span class="katex">ct</span>'; } };

// ---------- Kho giả ----------
const cau = (n, k, ls, tp, lv, t, x) => ({ k, ls, tp, body: Object.assign({ id: n, id6: k + lv + ls + (tp === '_' ? '' : '-' + tp), q: 'Đề gốc ' + n, sol: 'Giải ' + n }, x), t, lv });
const TN = { ch: ['một', 'hai', 'ba', 'bốn'], ok: '0100' };
const KHO = [
  cau(1, '2D1', '1', '1', 'N', 'TN', TN), cau(2, '2D1', '1', '1', 'H', 'TN', TN), cau(3, '2D1', '1', '2', 'V', 'DS', { ch: ['a', 'b', 'c', 'd'], ok: '1010' }),
  cau(4, '2D1', '2', '_', 'N', 'TLN', { sa: '2,5' }), cau(5, '2D1', '2', '_', 'C', 'TL', { figs: { abc123: [100, 50] }, q: 'Xem \\cbfig{abc123}' }),
  cau(6, '2D2', '1', '1', 'N', 'TN', TN), cau('m7', '2L1', '1', '1', 'N', 'TN', TN), cau('m8', '2L1', '1', '1', 'H', 'TLN', { sa: 'x+1' })
];
const demO = (loc) => KHO.filter(loc).length;
const nhom = (loc, lay, lam) => Object.fromEntries([...new Set(KHO.filter(loc).map(lay))].map((k, i) => [k, lam(k, i)]));
const cay = (ph) => ({ 2: { count: demO((q) => q.k[1] === ph), subjects: { [ph]: { o: 1, label: '', count: demO((q) => q.k[1] === ph),
  chapters: nhom((q) => q.k[1] === ph, (q) => q.k, (k, i) => ({ o: i, label: 'Chương <' + k + '>', count: demO((q) => q.k === k),
    lessons: nhom((q) => q.k === k, (q) => q.ls, (ls) => ({ o: +ls, label: 'Bài số ' + ls, count: demO((q) => q.k === k && q.ls === ls),
      topics: nhom((q) => q.k === k && q.ls === ls, (q) => q.tp, (tp, j) => ({ o: j, label: 'Dạng ' + tp + ' của bài', count: demO((q) => q.k === k && q.ls === ls && q.tp === tp) })) })) })) } } } });
const MANIFEST = { ver: 'v1', iv: 'i1', block: 2, publishedQuestions: KHO.length, chapters: { '2D1': 5, '2D2': 1, '2L1': 2 }, tree: cay('D'), mon: [{ key: 'toan', label: 'Toán', count: 6 }, { key: 'li', label: 'Vật lí', count: 2, tree: cay('L') }] };
const TEP = { 'k/manifest.json': MANIFEST, 'k/de.json': { mon: [{ key: 'toan', label: 'Toán' }, { key: 'li', label: 'Vật lí' }], de: [{ id: 9, ten: 'Đề thử', ki: 'GK1', lop: 12, mon: 'toan', nam: '2026-2027', n: [2, 1, 1, 0], cham: 4, phut: 45, v: 'x' }] } };
Object.keys(MANIFEST.chapters).forEach((k) => {
  const l = KHO.filter((q) => q.k === k);
  TEP['k/i/' + k + '.json'] = l.map((q) => [q.body.id, q.ls, q.tp, q.lv, q.t, q.t === 'TL' || q.body.sa === 'x+1' ? 0 : 1, q.body.figs ? 1 : 0, 26]);
  for (let i = 0; i * 2 < l.length; i++) TEP['k/q/' + k + '/' + i + '.json'] = l.slice(i * 2, i * 2 + 2).map((q) => q.body);
});
TEP['k/d/9.json'] = [0, 1, 2, 3].map((i) => Object.assign({ t: KHO[i].t, lv: KHO[i].lv, b: '2D1.' + KHO[i].ls, tp: KHO[i].tp }, KHO[i].body));
let matMang = false;
globalThis.fetch = async (url) => {
  const u = url.split('?')[0];
  if (matMang) throw new Error('mất mạng');
  return { ok: u in TEP, status: 404, json: async () => JSON.parse(JSON.stringify(TEP[u])) };
};

['grading', 'latex_engine', 'math_renderer', 'chibank_view', 'practice_view'].forEach(nap);
const Bank = globalThis.ChiBankView, P = globalThis.PracticeView, MR = globalThis.MathRenderer;
const URL_KHO = 'k/manifest.json';
const doi = async (dk, noi) => { for (let i = 0; i < 400; i++) { if (dk()) return; await new Promise((r) => setTimeout(r, 5)); } assert.fail('Chờ mãi không thấy: ' + noi); };
const nghi = () => new Promise((r) => setTimeout(r, 30));
const chupKho = async () => {
  const m = await Bank.fetchManifest(URL_KHO);
  const l = [].concat(...await Promise.all(Object.keys(m.chapters).map((k) => Bank.loadChapter('k', m, k))));
  await Bank.loadBodies(l);
  const de = await Bank.loadPaper('k', (await Bank.loadPapers('k'))[0]);
  return { m, l, de, chu: JSON.stringify([m, l, de]) };
};

(async () => {
  // 0. Chưa có SuaCau thì tầng dữ liệu vẫn chạy
  assert.strictEqual(globalThis.SuaCau, undefined);
  const goc = await chupKho();
  assert.strictEqual(goc.l.length, 8);
  nap('sua_cau');
  const S = globalThis.SuaCau;

  // 1. Dữ liệu rỗng: y như không có SuaCau, đến cả đối tượng cũng là một
  [null, undefined, 'x', 5, [], {}, { v: 1, an: [], sua: {}, them: [] }, { an: 'cb_1', sua: [1], them: {} }].forEach((d) => assert.deepStrictEqual(S.gop(d), { v: 1, capNhat: 0, an: [], sua: {}, them: [], vt: {} }));
  S.dat(null);
  assert.strictEqual(S.phien(), 0, 'Dữ liệu không đổi thì không phải tính lại');
  const rong = await chupKho();
  assert.strictEqual(rong.chu, goc.chu);
  assert.strictEqual(rong.m, goc.m);
  rong.l.forEach((q, i) => assert.strictEqual(q, goc.l[i]));

  // 2. Làm sạch, chống chèn mã
  const doc = JSON.parse('{"__proto__":{"an":["cb_9"]},"an":["cb_1","cb_1","__proto__",{},"x\\" onclick=1",null],"sua":{"__proto__":{"q":"hỏng"},"constructor":{"q":"hỏng"},"cb_2":{"q":"a\\u0000b","lv":"Z","figs":{"__proto__":{"url":"https://a.vn/x.png"},"h1":{"url":"javascript:alert(1)"},"h2":{"url":"https://a.vn/x.png\\" onerror=\\"x"},"h3":{"url":"data:image/svg+xml;base64,AAAA"},"h4":{"url":"bank/../x"},"h5":{"url":"https://a.vn/x.png","w":"9\\"","h":3},"h6":{"url":"data:image/webp;base64,AAAA","w":10,"h":20},"h7":"bank/v2/f/ab/x.webp"}},"cb_3":"x","cb_4":{"lv":"Q"}},"them":[null,{"id":"cb_1"},{"id":"gv1","g":"2","s":"D","c":"1","t":"TN","q":""},{"id":"gv2","g":"2","s":"<","c":"1","t":"TN","q":"x"}],"vt":{"cb_1":"2D1-1-1","cb_2":"<img>","cb_8":"2D1-1-1"},"la":1}');
  const sach = S.gop(doc);
  assert.deepStrictEqual(Object.keys(sach), ['v', 'capNhat', 'an', 'sua', 'them', 'vt']);
  assert.deepStrictEqual([sach.an, Object.keys(sach.sua), sach.them, sach.vt], [['cb_1'], ['cb_2'], [], { cb_1: '2D1-1-1' }]);
  assert.deepStrictEqual(sach.sua.cb_2, { q: 'ab', figs: { h5: { url: 'https://a.vn/x.png' }, h6: { url: 'data:image/webp;base64,AAAA', w: 10, h: 20 }, h7: { url: 'bank/v2/f/ab/x.webp' } }, luc: 0 });
  assert.strictEqual({}.an, undefined, 'Không làm bẩn Object.prototype');
  const xau = { an: [], them: [] }; Object.defineProperty(xau, 'sua', { enumerable: true, get() { throw new Error('x'); } });
  assert.deepStrictEqual(S.gop(xau).an, []);
  const vong = {}; vong.sua = vong; assert.strictEqual(S.dungLuong(vong), 0); S.gop(vong);
  assert.strictEqual(S.dungLuong({ a: 'đ' }), Buffer.byteLength('{"a":"đ"}'));
  assert.strictEqual(S.TOI_DA, 700000);
  assert.deepStrictEqual(S.gop(sach), sach, 'Làm sạch hai lần vẫn vậy');

  // 3. Ẩn, sửa, thêm (không ghi vt, như dữ liệu chép tay)
  const MOI = { id: 'gvmoi1', g: '2', s: 'D', c: '1', ls: '1', tp: '2', lv: 'V', t: 'TLN', q: 'Câu tôi soạn $x$ <img src=x onerror=alert(1)>', sa: '-3,5', sol: 'Vì thế', nam: '2025-2026', luc: 5 };
  const DL = { v: 1, capNhat: 1, an: ['cb_1', 'cb_m7'], sua: {
    cb_2: { q: 'Đề đã sửa', ch: ['1', '2', '3', '4'].map((x, i) => ({ text: x, ok: i === 3 })), lv: 'C', luc: 3 }, cb_m8: { sa: '7', luc: 2 }, cb_4: { sa: 'chưa rõ', luc: 1 }
  }, them: [MOI, Object.assign({}, MOI, { id: 'gvlac', c: '9' })] };
  S.dat(DL);
  const nay = await chupKho();
  assert.deepStrictEqual(nay.l.map((q) => q.id), ['cb_2', 'gvmoi1', 'cb_3', 'cb_4', 'cb_5', 'cb_6', 'cb_m8'], 'Câu thêm nằm đúng dạng, câu ẩn không còn');
  const c = Object.fromEntries(nay.l.map((q) => [q.id, q]));
  assert.deepStrictEqual([c.cb_2.q, c.cb_2.sol, c.cb_2.lv, c.cb_2.id6, c.cb_2.ch[3].ok], ['Đề đã sửa', 'Giải 2', 'C', '2D1C1-1', true]);
  assert.ok(P.gradeOne(c.cb_2, 'D').ok && !P.gradeOne(c.cb_2, 'B').ok, 'Chấm theo đáp án mới');
  assert.ok(P.gradeOne(c.gvmoi1, '-3.5').ok && !P.gradeOne(c.gvmoi1, '3,5').ok && c.gvmoi1.y === 25);
  assert.deepStrictEqual([c.cb_m8.gr, c.cb_4.gr, c.gvmoi1.gr, c.cb_2.gr], [1, 0, 1, 1]);
  nay.l.forEach((q) => assert.strictEqual(q.gr === 1, P.canGrade(q), 'Mục lục và nội dung cùng nói ' + q.id));
  const l1 = nay.m.tree[2].subjects.D.chapters['2D1'];
  assert.deepStrictEqual([l1.count, l1.lessons[1].count, l1.lessons[1].topics[1].count, l1.lessons[1].topics[2].count, nay.m.tree[2].count, nay.m.chapters['2D1']], [5, 3, 1, 2, 6, 5]);
  assert.deepStrictEqual([nay.m.mon[0].count, nay.m.mon[1].count, nay.m.publishedQuestions, nay.m.mon[1].tree[2].count], [6, 1, 7, 1]);
  assert.deepStrictEqual([goc.m.publishedQuestions, goc.l[1].q, goc.l[1].lv], [8, 'Đề gốc 2', 'H'], 'Kho gốc không bị ghi vào');
  P.buildMenu(nay.m, 'toan').forEach((g) => g.groups.forEach((x) => x.chapters.forEach((k) => [k].concat(k.lessons, ...k.lessons.map((b) => b.topics)).forEach((n) => assert.strictEqual(nay.l.filter((q) => P.matchesKey(q, n.key)).length, n.count, 'Số câu của mục ' + n.key)))));
  assert.deepStrictEqual(nay.de.map((q) => q.id), ['cb_2', 'cb_3', 'cb_4']);
  assert.ok(nay.de[0].q === 'Đề đã sửa' && P.gradeOne(nay.de[0], 'D').ok);
  assert.deepStrictEqual((await Bank.timCau('k', nay.m, ['cb_m7', 'gvmoi1', 'cb_1', 'cb_999'])).map((q) => q.id), ['cb_m7', 'gvmoi1', 'cb_1'], 'Tìm câu ở mọi môn, kể cả câu ẩn');
  assert.ok(!/<img|<script/.test(MR.renderQuestionCardHtml(c.gvmoi1, {})), 'Chữ của giáo viên không thành thẻ');
  assert.ok(!P.pickExam(nay.l, { TN: 9, DS: 9, TLN: 9 }).some((q) => q.id === 'cb_1' || q.id === 'cb_m7'));
  assert.strictEqual(await Bank.fetchManifest(URL_KHO), nay.m, 'Chưa đổi gì thì dùng lại, không tính lần nữa');

  // Chưa tải nội dung: mức độ và chấm được hay không đã theo bản sửa
  const tuoi = await Bank.loadChapter('k', Object.assign({}, nay.m, { iv: 'i2' }), '2D1');
  assert.ok(tuoi.every((q) => q.id !== 'cb_1') && P.canGrade(tuoi[0]) && !P.canGrade(tuoi[3]) && tuoi[0].lv === 'C');

  // 4. Bỏ sửa là về đúng bản gốc
  S.lay().an.length = 0; S.lay().sua.cb_2.q = 'x';
  assert.ok(S.lay().an.length === 2 && S.lay().sua.cb_2.q === 'Đề đã sửa', 'lay() trả bản chép');
  S.dat({ v: 1, an: [], sua: {}, them: [] });
  assert.strictEqual((await chupKho()).chu, goc.chu);

  // 5. Kiểm tra trước khi lưu, chỉ ghi phần khác
  const [g1, , g3, g4] = goc.l;
  assert.deepStrictEqual(Object.keys(S.kiemTra({ t: 'TN', q: ' ', ch: [{ text: 'a' }, { text: '' }] })), ['q', 'ch1', 'ch2', 'ch3', 'dapAn']);
  assert.ok(S.kiemTra({ t: 'DS', q: 'x', ch: ['a', 'b', 'c', 'd'].map((x, i) => ({ text: x, ok: i ? false : null })) }).ch0 && S.kiemTra({ t: 'TLN', q: 'x', sa: 'ba' }).sa && S.kiemTra({ t: 'TLN', q: 'x', sa: '' }).sa);
  assert.deepStrictEqual(S.kiemTra({ t: 'TLN', q: 'x', sa: '$2{,}5$' }), {});
  assert.ok(S.kiemTra({ t: 'TL', q: 'x \\cbfig{matroi}' }).hinh);
  assert.deepStrictEqual(S.kiemTra({ t: 'TLN', q: 'đổi chữ', sa: 'x+1' }, goc.l[7]), {}, 'Đáp án gốc không phải số mà không đụng tới thì cho qua');
  assert.strictEqual(S.soSanh(g1, { t: 'TN', lv: 'N', q: g1.q, ch: g1.ch, sol: g1.sol }), null);
  const khac = S.soSanh(g4, { t: 'TLN', lv: 'N', q: g4.q, sa: '3', sol: g4.sol });
  assert.deepStrictEqual([Object.keys(khac), khac.sa, khac.dau], [['sa', 'dau', 'luc'], '3', S.dauCua(g4)]);
  assert.notStrictEqual(S.dauCua(g3), S.dauCua(g4));

  // 6. Môn: ẩn, đổi tên, đổi thứ tự
  const ds = Bank.subjectsOf(goc.m);
  const ten = (mon, het) => P.chonMon(ds, mon, het).map((m) => m.key + ':' + m.label);
  assert.deepStrictEqual(ten(), ['toan:Toán', 'li:Vật lí']);
  assert.deepStrictEqual(ten({ thuTu: ['li'], ten: { li: 'Lí' } }), ['li:Lí', 'toan:Toán']);
  assert.deepStrictEqual(ten({ an: ['toan'] }), ['li:Vật lí']);
  assert.deepStrictEqual([ten({ an: ['toan', 'li'], thuTu: ['li', 'toan'] }), ten({ an: ['toan', 'li'] }, true)], [['li:Vật lí'], []], 'Luôn còn ít nhất một môn');

  // 7. Màn hình học sinh
  const khung = () => document.body.appendChild(new Nut('div'));
  const sv = khung();
  const maCau = (h) => h.querySelectorAll('.mst-qcard').map((x) => x.getAttribute('data-qid'));
  let man = P.mount(sv, { manifestUrl: URL_KHO, userKey: 'a', grade: 12 });
  await doi(() => sv.querySelectorAll('.mst-qcard').length === 5, 'chương đầu');
  sv.querySelector('[data-lt-pick="2D1-1"]').click();
  await doi(() => maCau(sv).length === 3, 'bài 1');
  man.destroy();
  S.dat(DL);
  man = P.mount(sv, { manifestUrl: URL_KHO, userKey: 'a', grade: 12, mon: { ten: { toan: 'Toán học' }, thuTu: ['li', 'toan'] } });
  await doi(() => maCau(sv).join() === 'cb_2,gvmoi1,cb_3', 'dữ liệu mới, vẫn đứng ở bài đang xem');
  assert.deepStrictEqual(sv.querySelectorAll('[data-lt-mon]').map((b) => b.textContent), ['Vật lí', 'Toán học']);
  assert.ok(/^Toán học › Lớp 12 › /.test(sv.querySelector('.lt-scope').textContent));
  const the = () => sv.querySelectorAll('.mst-qcard')[0];
  the().querySelector('[data-mst-opt="D"]').click();
  the().querySelector('[data-lt-check]').click();
  assert.ok(the().querySelector('.lt-ok'), 'Đáp án mới được chấm đúng');
  // Hộp chọn của trang chính chỉ báo bằng change
  const xepSel = sv.querySelector('[data-lt-set="sort"]'); xepSel.value = 'kho'; ban(xepSel, 'change');
  assert.strictEqual(sv.querySelector('[data-lt-set="sort"]').value, 'kho');
  // Đề: câu ẩn bị bỏ, số câu đúng
  sv.querySelector('[data-lt="papers"]').click();
  await doi(() => sv.querySelector('[data-lt-paper]'), 'danh sách đề');
  sv.querySelector('[data-lt-paper]').click();
  await doi(() => maCau(sv).slice().sort().join() === 'cb_2,cb_3,cb_4', 'đề không có câu ẩn');
  sv.querySelector('[data-lt="papers"]').click();
  assert.ok(/3 câu: 1 trắc nghiệm, 1 đúng sai, 1 trả lời ngắn/.test(sv.querySelector('.lt-paper').textContent), 'Thẻ đề ghi đúng số câu còn lại');
  assert.deepStrictEqual((await Bank.loadPapers('k'))[0].n, [2, 1, 1, 0], 'Danh sách đề gốc giữ nguyên');
  man.destroy();
  man = P.mount(sv, { manifestUrl: URL_KHO, userKey: 'a', grade: 12, mon: { an: ['toan'] } });
  await doi(() => sv.querySelectorAll('[data-lt-mon]').length === 0 && sv.querySelector('[data-lt-tree]').textContent.includes('2L1'), 'ẩn môn đang mở thì sang môn còn lại');
  assert.ok(!sv.querySelector('[data-lt-paper]'), 'Đề của môn ẩn cũng không hiện');
  man.destroy();
  sv.remove();

  // 8. Màn hình giáo viên: không có opts.suaCau thì không có công cụ sửa
  S.dat(null);
  const gv = khung();
  man = Bank.mount(gv, { manifestUrl: URL_KHO });
  await doi(() => maCau(gv).length === 6, 'kho lớp 12');
  assert.ok(!gv.querySelector('[data-cb-sua], [data-cb-them], [data-cb-nguon]') && gv.querySelector('[data-mst-toggle-select]') && gv.querySelector('[data-mst-toggle-sol]'));
  man.destroy();

  // Có thì sửa, ẩn, thêm được; lưu hỏng thì không đổi gì
  let luuDuoc = true, daLuu = null, dongY = true;
  const tin = [];
  const suaCau = { luu: async (d) => { if (!luuDuoc) return { ok: false, error: 'Mạng hỏng.' }; daLuu = JSON.parse(JSON.stringify(d)); return { ok: true }; }, baoTin: (t, k) => tin.push(k), hoi: async () => dongY };
  man = Bank.mount(gv, { manifestUrl: URL_KHO, suaCau });
  await doi(() => gv.querySelectorAll('[data-cb-sua]').length === 6, 'nút sửa');
  const nutCua = (id, viec) => gv.querySelectorAll('.mst-qcard').find((x) => x.getAttribute('data-qid') === id).querySelector('[data-cb-' + viec + ']');
  const hop = () => document.querySelector('#suaCauHop');
  const go = (s, v) => { const el = hop().querySelector(s); el.value = v; ban(el, 'input'); };
  luuDuoc = false;
  nutCua('cb_1', 'an').click();
  await doi(() => tin.length === 1, 'báo lỗi');
  assert.ok(tin[0] === 'error' && maCau(gv).length === 6 && !nutCua('cb_1', 'an').disabled);
  luuDuoc = true;
  document.body.scrollTop = 321;
  nutCua('cb_1', 'an').click();
  await doi(() => maCau(gv).length === 5, 'ẩn xong');
  await nghi();
  assert.deepStrictEqual([daLuu.an, daLuu.vt], [['cb_1'], { cb_1: '2D1-1-1' }]);
  assert.ok(document.body.scrollTop === 321 && gv.querySelector('[data-cb-nguon="an"]').textContent.includes('(1)'));
  assert.ok(gv.querySelector('[data-cb-chapter="2D1"]').textContent.endsWith('4'), 'Số đếm mục lục giảm');

  // Hộp sửa
  nutCua('cb_2', 'sua').click();
  await doi(hop, 'mở hộp');
  assert.ok(man.isBusy() && document.activeElement === hop().querySelector('.sc-hop') && !hop().querySelector('[data-sc-noi]'));
  go('#sc_q', '');
  hop().querySelector('[data-sc="luu"]').click();
  assert.strictEqual(hop().querySelector('#scLoi_q').hidden, false, 'Lỗi hiện ngay tại ô');
  go('#sc_q', 'Tính <b> $\\sai$');
  hop().querySelector('[data-sc-dung="0"]').click();
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(hop().querySelector('[data-sc-xem]').textContent.includes('Tính <b>') && !hop().querySelector('[data-sc-loi-ct]').hidden && !hop().querySelector('#scLoi_q').textContent);
  dongY = false;
  ban(document.activeElement, 'keydown', { key: 'Escape' });
  await nghi();
  assert.ok(hop(), 'Đang sửa dở thì hỏi, không đồng ý thì vẫn mở');
  luuDuoc = false;
  hop().querySelector('[data-sc="luu"]').click();
  await nghi();
  assert.ok(hop().querySelector('[data-sc-loi]').textContent.includes('Mạng hỏng') && hop().querySelector('#sc_q').value === 'Tính <b> $\\sai$', 'Lưu lỗi vẫn còn chữ đang gõ');
  // Trang chính vẽ lại giữa chừng: hộp vẫn còn, lưu xong màn hình mới được cập nhật
  man.destroy();
  man = Bank.mount(gv, { manifestUrl: URL_KHO, suaCau });
  await nghi();
  assert.ok(hop());
  luuDuoc = true;
  hop().querySelector('[data-sc="luu"]').click();
  await doi(() => !hop() && nutCua('cb_2', 'goc'), 'lưu xong, có nút trả về bản gốc');
  assert.deepStrictEqual(Object.keys(daLuu.sua.cb_2).sort(), ['ch', 'dau', 'luc', 'q']);
  const tieu = document.activeElement;
  assert.ok(gv.contains(tieu) && tieu === nutCua('cb_2', 'sua'), 'Trả tiêu điểm về nút cũ');
  assert.ok(tieu.closest('.mst-qcard').textContent.includes('Đã sửa'));

  // Thêm câu ở mục đang mở
  gv.querySelector('[data-cb-chapter="2D2"]').click();
  await doi(() => maCau(gv).join() === 'cb_6', 'chương 2');
  gv.querySelector('[data-cb-them]').click();
  assert.deepStrictEqual(['mon', 'g', 'key', 'ls', 'tp'].map((k) => hop().querySelector('[data-sc-noi="' + k + '"]').value), ['toan', '2', '2D2', '1', '1']);
  const oDang = hop().querySelector('[data-sc-dang]'); oDang.value = 'DS'; ban(oDang, 'change');
  go('#sc_q', 'Câu đúng sai');
  ['a', 'b', 'c', 'd'].forEach((x, i) => go('[data-sc-ch="' + i + '"]', 'ý ' + x));
  hop().querySelector('[data-sc="luu"]').click();
  assert.ok(!hop().querySelector('#scLoi_ch0').hidden, 'Chưa chọn đúng sai');
  hop().querySelectorAll('[data-sc-y][data-v="true"]').slice(0, 2).forEach((b) => b.click());
  hop().querySelectorAll('[data-sc-y][data-v="false"]').slice(2).forEach((b) => b.click());
  // Trang chính giữ bản sửa trên máy nhưng chưa gửi được: bấm lưu lại không sinh thêm câu
  const luuThat = suaCau.luu;
  suaCau.luu = async (d) => { S.dat(d); return { ok: false, error: 'Chưa gửi được.' }; };
  hop().querySelector('[data-sc="luu"]').click();
  await doi(() => hop().querySelector('[data-sc-loi]').textContent.includes('Chưa gửi được') && maCau(gv).length === 2, 'giữ trên máy, chưa gửi');
  suaCau.luu = luuThat;
  hop().querySelector('[data-sc="luu-tiep"]').click();
  await doi(() => daLuu.them.length === 1 && maCau(gv).length === 2, 'câu mới có trong chương');
  await nghi();
  assert.ok(hop() && hop().querySelector('#sc_q').value === '', 'Lưu xong soạn tiếp câu nữa');
  hop().querySelector('[data-sc="dong"]').click();
  await nghi();
  assert.ok(!hop(), 'Chưa gõ gì thì đóng luôn');
  assert.strictEqual(daLuu.them.length, 1);
  assert.deepStrictEqual(daLuu.them[0].ch.map((x) => x.ok), [true, true, false, false]);
  const idMoi = daLuu.them[0].id;
  assert.strictEqual(maCau(gv)[0], idMoi);
  assert.ok(nutCua(idMoi, 'xoa') && !nutCua(idMoi, 'an'));

  // Bộ lọc nhanh, mọi môn
  S.dat(Object.assign(S.lay(), { sua: Object.assign(S.lay().sua, { cb_m8: { sa: '7', luc: 9 } }) }));
  gv.querySelector('[data-cb-nguon="sua"]').click();
  await doi(() => maCau(gv).sort().join() === 'cb_2,cb_m8', 'câu đã sửa ở cả hai môn');
  assert.ok(nutCua('cb_m8', 'goc').closest('.mst-qcard').querySelector('.mst-qcard-trail').textContent.startsWith('Vật lí › Lớp 12'));
  dongY = true;
  nutCua('cb_2', 'goc').click();
  await doi(() => maCau(gv).join() === 'cb_m8', 'trả về bản gốc');
  gv.querySelector('[data-cb-nguon="an"]').click();
  await doi(() => maCau(gv).join() === 'cb_1', 'câu đã ẩn');
  assert.ok(gv.querySelector('.mst-qcard').textContent.includes('Đã ẩn'));
  nutCua('cb_1', 'hien').click();
  await doi(() => maCau(gv).length === 0 && !daLuu.an.length, 'hiện lại');
  gv.querySelector('[data-cb-nguon="them"]').click();
  await doi(() => maCau(gv).join() === idMoi, 'câu của tôi');
  nutCua(idMoi, 'sua').click();
  await doi(hop, 'sửa câu của tôi');
  go('#sc_sol', 'Giải thêm');
  hop().querySelector('[data-sc="luu"]').click();
  await doi(() => !hop(), 'lưu câu của tôi');
  assert.ok(daLuu.them.length === 1 && daLuu.them[0].sol === 'Giải thêm' && daLuu.them[0].id === idMoi && daLuu.them[0].c === '2');
  // Vẽ lại trang vẫn đứng ở bộ lọc cũ
  man.destroy();
  man = Bank.mount(gv, { manifestUrl: URL_KHO, suaCau });
  assert.deepStrictEqual(maCau(gv), [idMoi]);
  nutCua(idMoi, 'xoa').click();
  await doi(() => maCau(gv).length === 0 && !daLuu.them.length, 'xoá');

  // Quá dung lượng: không gọi máy chủ
  const nang = [];
  for (let i = 0; i < 30; i++) nang.push(Object.assign({}, MOI, { id: 'gvn' + i, sol: 'x'.repeat(24000) }));
  S.dat({ them: nang });
  daLuu = null; tin.length = 0;
  gv.querySelector('[data-cb-chapter="2D2"]').click();
  await doi(() => maCau(gv).join() === 'cb_6', 'về mục lục');
  nutCua('cb_6', 'an').click();
  await doi(() => tin.length === 1, 'báo đầy');
  assert.ok(tin[0] === 'error' && daLuu === null && S.lay().an.length === 0);
  man.destroy();

  // Mất mạng lúc dò chỗ câu ẩn: vẫn vào được kho
  S.dat({ an: ['cb_khongco'] });
  matMang = true;
  assert.strictEqual((await Bank.fetchManifest(URL_KHO)).publishedQuestions, 8);
  console.log('[OK] Sửa, ẩn, thêm câu: làm sạch dữ liệu, số đếm, đề, chấm điểm, môn học, màn hình học sinh và giáo viên');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
