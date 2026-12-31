/**
 * NoiDung: nội dung trang web do giáo viên tự sửa (thông báo, trang vào, các mục, trang riêng, liên kết, môn luyện tập)
 * và trình sửa dùng trong trang quản trị. Mọi trường là chữ thuần; chỉ esc(), url(), icon(), vanBan() được đưa vào HTML.
 */
(function (root, factory) {
  const m = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = m;
  root.NoiDung = m;
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const KHOI = [6, 7, 8, 9, 10, 11, 12];
  const LOAI = [['tin', 'Tin thường', 'fa-circle-info'], ['quantrong', 'Quan trọng', 'fa-triangle-exclamation'], ['mung', 'Tin vui', 'fa-star']];
  const CHO = [['tatca', 'Mọi người'], ['khach', 'Người chưa đăng nhập'], ['hocsinh', 'Học sinh đã đăng nhập']];
  const TOI_DA = { thongBao: 30, menu: 12, lienKet: 30, trang: 20, diemManh: 8, soLieu: 6, lop: 60, mon: 80 };
  const DAI = { ten: 80, tieuDe: 160, moTa: 600, thongBao: 3000, trang: 20000, link: 1000 };
  const KHOA_TAT = 'nd_da_tat', KHOA_NHAP = 'nd_nhap', KHOA_LICH_SU = 'nd_lich_su';

  const BIEU_TUONG = [
    ['fa-link', 'Liên kết'], ['fa-globe', 'Trang web'], ['fa-book', 'Sách'], ['fa-book-open', 'Sách mở'], ['fa-file-lines', 'Trang chữ'],
    ['fa-file-pdf', 'Tệp PDF'], ['fa-folder-open', 'Thư mục'], ['fa-video', 'Video'], ['fa-circle-play', 'Bài giảng'], ['fa-image', 'Hình ảnh'],
    ['fa-pen', 'Bút'], ['fa-pen-to-square', 'Làm bài'], ['fa-clipboard-list', 'Danh sách việc'], ['fa-calendar-days', 'Lịch'], ['fa-clock', 'Giờ học'],
    ['fa-bell', 'Chuông'], ['fa-bullhorn', 'Loa'], ['fa-circle-info', 'Thông tin'], ['fa-circle-question', 'Hỏi đáp'], ['fa-circle-check', 'Đã xong'],
    ['fa-star', 'Ngôi sao'], ['fa-trophy', 'Cúp'], ['fa-medal', 'Huy chương'], ['fa-gift', 'Quà'], ['fa-graduation-cap', 'Mũ tốt nghiệp'],
    ['fa-school', 'Trường học'], ['fa-chalkboard-user', 'Giáo viên'], ['fa-users', 'Nhóm lớp'], ['fa-comments', 'Trao đổi'], ['fa-phone', 'Điện thoại'],
    ['fa-envelope', 'Thư'], ['fa-location-dot', 'Địa chỉ'], ['fa-chart-line', 'Tiến bộ'], ['fa-layer-group', 'Nền tảng'], ['fa-calculator', 'Máy tính bỏ túi'],
    ['fa-square-root-variable', 'Toán'], ['fa-atom', 'Vật lí'], ['fa-flask', 'Hoá học'], ['fa-dna', 'Sinh học'], ['fa-language', 'Ngoại ngữ'],
    ['fa-feather', 'Ngữ văn'], ['fa-landmark', 'Lịch sử'], ['fa-earth-asia', 'Địa lí'], ['fa-laptop-code', 'Tin học'], ['fa-lightbulb', 'Mẹo hay'], ['fa-heart', 'Yêu thích']
  ];
  const CO_BIEU_TUONG = new Set(BIEU_TUONG.map(function (b) { return b[0]; }));

  const WEB = 'https://thanhchi113.github.io/';
  const MAC_DINH = dongCung({
    v: 1,
    capNhat: 0,
    thuongHieu: { tenThay: 'Thầy Huỳnh Thanh Chí', tenLop: 'Lớp Toán Anh Chí', phuDe: 'Khối 6 – 12', chanTrang: '© 2026 Lớp Toán Anh Chí · Toán 6 – 12' },
    trangVao: {
      nhan: 'Thầy Huỳnh Thanh Chí · Lớp Toán Anh Chí',
      tieuDe1: 'Phòng thi trực tuyến.',
      tieuDe2: 'Bứt phá điểm 9+ Toán.',
      moTa: 'Hệ thống khảo thí và nộp bài tập trực tuyến chính thức của Lớp Toán Anh Chí (Khối 6 – 12). Làm đề theo cấu trúc mới (trắc nghiệm ABCD, đúng/sai 4 ý, trả lời ngắn và tự luận), nộp ảnh vở bài tập về nhà theo từng nhóm lớp và xem lời giải chi tiết.',
      ghiChuTay: 'Theo sát từng học sinh · Bám sát cấu trúc đề 3 phần GDPT 2018',
      diemManh: [
        { icon: 'fa-layer-group', chu: 'Toán 6 – 8 nền tảng' },
        { icon: 'fa-circle-check', chu: 'Luyện thi 9 vào 10' },
        { icon: 'fa-chart-line', chu: 'Toán 10 – 11 chuyên sâu' },
        { icon: 'fa-star', chu: 'Luyện thi THPT Quốc Gia' }
      ],
      soLieu: [
        { so: '130+', chu: 'học sinh đang theo học Khối 6 – 12' },
        { so: '13', chu: 'nhóm lớp & ca học phân hóa năng lực' },
        { so: '3 – 4', chu: 'phần đề thi chuẩn cấu trúc Bộ GD&ĐT' },
        { so: '24/7', chu: 'chấm điểm tự động & xem lời giải PDF' }
      ],
      hienSoLieu: true, hienDemNguoc: true, hienCaiApp: true, hienKhoPhieu: true
    },
    lienHe: { sdt: '090 595 7716', zalo: 'https://zalo.me/0905957716', email: 'chithanhhuynh11@gmail.com', facebook: '', website: WEB },
    menu: [
      { id: 'gioi-thieu', ten: 'Giới thiệu', url: WEB + '#gioi-thieu', hien: true },
      { id: 'lop-hoc', ten: 'Lớp học', url: WEB + '#lop-hoc', hien: true },
      { id: 'thanh-tich', ten: 'Thành tích', url: WEB + '#thanh-tich', hien: true },
      { id: 'tai-lieu', ten: 'Tài liệu', url: WEB + 'tai-lieu.html', hien: true },
      { id: 'tra-cuu-diem', ten: 'Tra cứu điểm', url: WEB + '#tra-cuu-diem', hien: true }
    ],
    thongBao: [],
    muc: [
      { key: 'exams', ten: 'Đề thi & Kiểm tra', tenNgan: 'Đề thi', moTa: 'Chọn đề theo khối và loại đề để làm bài trực tuyến.', hien: true },
      { key: 'homeworks', ten: 'BTVN & Chuyên đề', tenNgan: 'BTVN', moTa: 'Bài tập về nhà của lớp và phiếu bài tập theo từng chương, bài.', hien: true },
      { key: 'readings', ten: 'Tài liệu tự đọc', tenNgan: 'Tài liệu', moTa: 'Đọc hoặc tải sổ tay, tài liệu tham khảo và bài giảng đọc thêm.', hien: true },
      { key: 'chibank', ten: 'Luyện tập', tenNgan: 'Luyện tập', moTa: 'Luyện từng câu theo chương, bài, dạng hoặc tự thi thử có tính giờ.', hien: true },
      { key: 'dgnl', ten: 'Luyện thi ĐGNL', tenNgan: 'ĐGNL', moTa: 'Đề HSA, V-ACT, TSA theo cấu trúc của từng trường. Chỉ học sinh lớp 12 thấy mục này.', hien: true },
      { key: 'grades', ten: 'Kết quả & Xếp hạng', tenNgan: 'Kết quả', moTa: 'Xem lại các lượt nộp bài, đáp án chi tiết và thứ hạng trong lớp.', hien: true },
      { key: 'rewards', ten: 'Tích điểm & Đổi thưởng', tenNgan: 'Đổi quà', moTa: 'Tích điểm qua từng bài làm tốt và đổi phần thưởng.', hien: true }
    ],
    lienKet: [],
    trang: [],
    luyenTap: { an: [], ten: {}, thuTu: [] }
  });

  // ---------- Tiện ích ----------

  function dongCung(o) {
    Object.keys(o).forEach(function (k) { if (o[k] && typeof o[k] === 'object') dongCung(o[k]); });
    return Object.freeze(o);
  }

  function banSao(o) { return JSON.parse(JSON.stringify(o)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function url(u) {
    if (typeof u !== 'string') return '';
    const s = u.trim();
    if (!s || s.length > DAI.link) return '';
    // Trình duyệt bỏ qua kí tự điều khiển và coi \ như / nên phải chặn trước khi xét
    if (/[\u0000-\u0020\u007f-\u00a0\u1680\u2000-\u200f\u2028-\u202f\u205f-\u206f\u3000\ufeff"<>`\\]/.test(s)) return '';
    if (/&(#|colon;|tab;|newline;)/i.test(s)) return '';
    if (/^\/\//.test(s)) return '';
    const dau = /^([^\/?#]*?):/.exec(s);
    if (dau) {
      const giaoThuc = dau[1].toLowerCase();
      if (giaoThuc === 'http' || giaoThuc === 'https') { if (!/^https?:\/\/[^\/?#]/i.test(s)) return ''; }
      else if (giaoThuc !== 'mailto' && giaoThuc !== 'tel') return '';
    }
    const ra = s.replace(/'/g, '%27');
    return ra.length > DAI.link ? '' : ra;
  }

  function icon(ten) { return typeof ten === 'string' && CO_BIEU_TUONG.has(ten) ? ten : 'fa-link'; }

  function iHtml(ten) { return '<i class="fa-solid ' + ten + '" aria-hidden="true"></i>'; }

  /** Thuộc tính của thẻ a: trang ngoài mở thẻ mới, còn #, thư, điện thoại thì mở tại chỗ */
  function lienKetHtml(link, trong, lop) {
    const ngoai = !/^(#|mailto:|tel:)/i.test(link);
    return '<a href="' + esc(link) + '"' + (lop ? ' class="' + lop + '"' : '') + (ngoai ? ' target="_blank"' : '') + ' rel="noopener">' + trong + '</a>';
  }

  /** Ngày hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD */
  function ngayVN(now) {
    const ms = now == null ? Date.now() : (now instanceof Date ? now.getTime() : Number(now));
    return new Date((isFinite(ms) ? ms : Date.now()) + 7 * 3600000).toISOString().slice(0, 10);
  }

  function ngayDep(s) { return /^\d{4}-\d\d-\d\d$/.test(s) ? s.slice(8) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : ''; }

  function gioDep(ms) {
    if (!isFinite(ms) || !(ms > 0) || ms > 8e15) return 'không rõ giờ';
    const d = new Date(ms + 7 * 3600000).toISOString();
    return d.slice(11, 16) + ' ngày ' + ngayDep(d.slice(0, 10));
  }

  function docMay(khoa) {
    try { return JSON.parse(root.localStorage.getItem(khoa)); } catch (_) { return null; }
  }
  function ghiMay(khoa, v) {
    try { root.localStorage.setItem(khoa, JSON.stringify(v)); return true; } catch (_) { return false; }
  }
  function xoaMay(khoa) {
    try { root.localStorage.removeItem(khoa); } catch (_) { /* máy chặn lưu trữ */ }
  }

  function dauVan(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36) + s.length.toString(36);
  }

  // ---------- Làm sạch dữ liệu ----------

  function laObj(o) { return o !== null && typeof o === 'object' && !Array.isArray(o); }
  function lay1(o, k) { return laObj(o) && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined; }

  /** Chữ thuần: bỏ kí tự điều khiển, cắt độ dài. Trả undefined nếu không phải chữ hay số. */
  function chu(v, max, nhieuDong) {
    if (typeof v === 'number' && isFinite(v)) v = String(v);
    if (typeof v !== 'string') return undefined;
    let s = v.slice(0, max * 4 + 1000).replace(/\r\n?/g, '\n').replace(/\p{Surrogate}/gu, '')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff\ufff9-\ufffb]/g, '');
    s = nhieuDong ? s.replace(/\t/g, ' ').trim() : s.replace(/\s+/g, ' ').trim();
    return s.slice(0, max).replace(/\p{Surrogate}/gu, '').trim();
  }

  function chuO(o, k, max, macDinh, tc) {
    const s = chu(lay1(o, k), max, tc && tc.nhieuDong);
    return s === undefined || (tc && tc.batBuoc && !s) ? macDinh : s;
  }

  function dungSai(o, k, macDinh) { const v = lay1(o, k); return typeof v === 'boolean' ? v : macDinh; }

  function chonO(o, k, ds) { const v = lay1(o, k); return ds.some(function (x) { return x[0] === v; }) ? v : ds[0][0]; }

  function ngayO(o, k, giuDo) {
    const s = lay1(o, k);
    if (giuDo && s === 'sai') return s;
    if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(s)) return '';
    const d = new Date(s + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === s ? s : '';
  }

  function mang(v) { return Array.isArray(v) ? v.slice(0, 500) : []; }

  function khoiO(o) {
    const co = new Set(mang(lay1(o, 'khoi')).map(function (x) { return typeof x === 'number' || typeof x === 'string' ? Number(x) : 0; }));
    return KHOI.filter(function (k) { return co.has(k); });
  }

  function dsChu(v, max, soMuc) {
    const ra = new Set();
    mang(v).forEach(function (x) { const s = chu(x, max); if (s && ra.size < soMuc) ra.add(s); });
    return Array.from(ra);
  }

  function khoaMon(k) { return k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype'; }

  function hopLeId(id) { return typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(id); }

  /** Danh sách có id: giữ id đang có, thiếu hoặc trùng thì đặt mới theo cách cố định để gộp lại vẫn ra như cũ */
  function dsCoId(v, macDinh, soMuc, tienTo, lam) {
    if (!Array.isArray(v)) return banSao(macDinh);
    const tho = mang(v).filter(laObj);
    const daCo = new Set(tho.map(function (x) { return lay1(x, 'id'); }).filter(hopLeId));
    const daDung = new Set();
    const ra = [];
    tho.forEach(function (x) {
      if (ra.length >= soMuc) return;
      const sach = lam(x);
      if (!sach) return;
      let id = lay1(x, 'id');
      if (!hopLeId(id) || daDung.has(id)) {
        let n = 1;
        while (daCo.has(tienTo + n) || daDung.has(tienTo + n)) n++;
        id = tienTo + n;
      }
      daDung.add(id);
      ra.push(Object.assign({ id: id }, sach));
    });
    return ra;
  }

  function soZalo(s) { return /^\+?[\d\s.()-]{8,20}$/.test(s) ? 'https://zalo.me/' + s.replace(/\D/g, '') : s; }

  /** giuDo: bản nháp đang gõ dở, giữ lại dòng còn thiếu tên hoặc link sai để giáo viên sửa tiếp */
  function lamSach(d, giuDo) {
    const M = MAC_DINH;
    const link = function (o, k, macDinh) {
      let s = chu(lay1(o, k), DAI.link);
      if (s === undefined) return macDinh || '';
      if (k === 'zalo') s = soZalo(s);
      return giuDo ? s : url(s);
    };
    const chuan = function (o, goc, k, max, batBuoc, nhieuDong) { return chuO(o, k, max, giuDo && laObj(o) && k in o ? chu(o[k], max, nhieuDong) || '' : goc[k], { batBuoc: batBuoc, nhieuDong: nhieuDong }); };

    const th = lay1(d, 'thuongHieu'), tv = lay1(d, 'trangVao'), lh = lay1(d, 'lienHe'), lt = lay1(d, 'luyenTap');
    const luc = lay1(d, 'capNhat');

    const diemManh = lay1(tv, 'diemManh'), soLieu = lay1(tv, 'soLieu');
    const muc = [], daCoMuc = new Set();
    mang(lay1(d, 'muc')).forEach(function (x) {
      const key = lay1(x, 'key');
      const goc = M.muc.find(function (m) { return m.key === key; });
      if (!goc || daCoMuc.has(key)) return;
      daCoMuc.add(key);
      muc.push({ key: key, ten: chuan(x, goc, 'ten', 60, true), tenNgan: chuan(x, goc, 'tenNgan', 24, true), moTa: chuan(x, goc, 'moTa', 240), hien: dungSai(x, 'hien', true) });
    });
    M.muc.forEach(function (m) {
      if (daCoMuc.has(m.key)) return;
      // Bản lưu trước khi có mục ĐGNL: xếp mục này ngay sau Luyện tập
      const sau = m.key === 'dgnl' ? muc.findIndex(function (x) { return x.key === 'chibank'; }) + 1 : 0;
      muc.splice(sau || muc.length, 0, banSao(m));
    });
    if (!muc.some(function (m) { return m.hien; })) muc[0].hien = true;

    const email = chuO(lh, 'email', 120, M.lienHe.email);
    const sdt = chuO(lh, 'sdt', 24, M.lienHe.sdt);
    const tenMon = {};
    const tenLuu = lay1(lt, 'ten');
    if (laObj(tenLuu)) {
      Object.keys(tenLuu).slice(0, TOI_DA.mon).forEach(function (k) {
        const khoa = chu(k, 80), s = chu(tenLuu[k], 60);
        if (khoaMon(khoa) && s) tenMon[khoa] = s;
      });
    }

    return {
      v: 1,
      capNhat: typeof luc === 'number' && isFinite(luc) && luc > 0 ? Math.floor(luc) : 0,
      thuongHieu: {
        tenThay: chuan(th, M.thuongHieu, 'tenThay', DAI.ten, true),
        tenLop: chuan(th, M.thuongHieu, 'tenLop', DAI.ten, true),
        phuDe: chuan(th, M.thuongHieu, 'phuDe', DAI.ten),
        chanTrang: chuan(th, M.thuongHieu, 'chanTrang', 200)
      },
      trangVao: {
        nhan: chuan(tv, M.trangVao, 'nhan', 120),
        tieuDe1: chuan(tv, M.trangVao, 'tieuDe1', 100, true),
        tieuDe2: chuan(tv, M.trangVao, 'tieuDe2', 100),
        moTa: chuan(tv, M.trangVao, 'moTa', DAI.moTa, false, true),
        ghiChuTay: chuan(tv, M.trangVao, 'ghiChuTay', DAI.tieuDe),
        diemManh: !Array.isArray(diemManh) ? banSao(M.trangVao.diemManh) : mang(diemManh).filter(laObj).map(function (x) {
          return { icon: icon(lay1(x, 'icon')), chu: chuO(x, 'chu', DAI.ten, '') };
        }).filter(function (x) { return giuDo || x.chu; }).slice(0, TOI_DA.diemManh),
        soLieu: !Array.isArray(soLieu) ? banSao(M.trangVao.soLieu) : mang(soLieu).filter(laObj).map(function (x) {
          return { so: chuO(x, 'so', 16, ''), chu: chuO(x, 'chu', DAI.ten, '') };
        }).filter(function (x) { return giuDo || x.so; }).slice(0, TOI_DA.soLieu),
        hienSoLieu: dungSai(tv, 'hienSoLieu', true),
        hienDemNguoc: dungSai(tv, 'hienDemNguoc', true),
        hienCaiApp: dungSai(tv, 'hienCaiApp', true),
        hienKhoPhieu: dungSai(tv, 'hienKhoPhieu', true)
      },
      lienHe: {
        sdt: giuDo || laSdt(sdt) ? sdt : '',
        zalo: link(lh, 'zalo', M.lienHe.zalo),
        email: giuDo || laEmail(email) ? email : '',
        facebook: link(lh, 'facebook', M.lienHe.facebook),
        website: link(lh, 'website', M.lienHe.website)
      },
      menu: dsCoId(lay1(d, 'menu'), M.menu, TOI_DA.menu, 'menu-', function (x) {
        const r = { ten: chuO(x, 'ten', 40, ''), url: link(x, 'url'), hien: dungSai(x, 'hien', true) };
        return giuDo || (r.ten && r.url) ? r : null;
      }),
      thongBao: dsCoId(lay1(d, 'thongBao'), M.thongBao, TOI_DA.thongBao, 'tb-', function (x) {
        const n = lay1(x, 'nut');
        const nut = { ten: chuO(n, 'ten', 40, ''), url: link(n, 'url') };
        const r = {
          tieuDe: chuO(x, 'tieuDe', DAI.tieuDe, ''),
          noiDung: chuO(x, 'noiDung', DAI.thongBao, '', { nhieuDong: true }),
          loai: chonO(x, 'loai', LOAI),
          tu: ngayO(x, 'tu', giuDo), den: ngayO(x, 'den', giuDo),
          cho: chonO(x, 'cho', CHO),
          khoi: khoiO(x), lop: dsChu(lay1(x, 'lop'), 40, TOI_DA.lop),
          nut: giuDo || (nut.ten && nut.url) ? nut : { ten: '', url: '' },
          hien: dungSai(x, 'hien', true)
        };
        return giuDo || r.tieuDe || r.noiDung ? r : null;
      }),
      muc: muc,
      lienKet: dsCoId(lay1(d, 'lienKet'), M.lienKet, TOI_DA.lienKet, 'lk-', function (x) {
        const r = { ten: chuO(x, 'ten', DAI.ten, ''), moTa: chuO(x, 'moTa', 200, ''), url: link(x, 'url'), icon: icon(lay1(x, 'icon')), khoi: khoiO(x), hien: dungSai(x, 'hien', true) };
        return giuDo || (r.ten && r.url) ? r : null;
      }),
      trang: dsCoId(lay1(d, 'trang'), M.trang, TOI_DA.trang, 'trang-', function (x) {
        const r = { ten: chuO(x, 'ten', 40, ''), icon: icon(lay1(x, 'icon')), noiDung: chuO(x, 'noiDung', DAI.trang, '', { nhieuDong: true }), khoi: khoiO(x), hien: dungSai(x, 'hien', true) };
        return giuDo || r.ten ? r : null;
      }),
      luyenTap: {
        an: dsChu(lay1(lt, 'an'), 80, TOI_DA.mon).filter(khoaMon),
        ten: tenMon,
        thuTu: dsChu(lay1(lt, 'thuTu'), 80, TOI_DA.mon).filter(khoaMon)
      }
    };
  }

  function laEmail(s) { return /^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'().]+$/.test(s); }
  function laSdt(s) { return /^\+?[\d\s.()-]{6,24}$/.test(s) && s.replace(/\D/g, '').length >= 6; }

  function gop(daLuu) {
    try { return lamSach(daLuu, false); } catch (_) { return lamSach(null, false); }
  }

  let _dangDung = null;
  function dat(daLuu) { _dangDung = gop(daLuu); return _dangDung; }
  function lay() { return _dangDung || dat(null); }

  // ---------- Chữ có định dạng ----------

  function congThucHtml(tho) {
    const mr = root.MathRenderer;
    if (mr && typeof mr.preprocessLatexToHtml === 'function') {
      try {
        const h = mr.preprocessLatexToHtml(tho);
        // Chỉ nhận đúng dạng thẻ công thức, bên trong không có thẻ nào khác
        if (/^<(span|div) class="mst-math[a-z -]*"(?: data-d="1")?>[^<>]*<\/\1>$/.test(h)) return h;
      } catch (_) { /* giữ nguyên mã công thức */ }
    }
    return esc(tho);
  }

  function dongHtml(s) {
    return esc(s)
      .replace(/\*\*(\S(?:[^\n]{0,600}?\S)?)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^\p{L}\p{N}*])\*([^\s*](?:[^*\n]{0,600}[^\s*])?)\*(?![\p{L}\p{N}*])/gu, '$1<em>$2</em>');
  }

  /** Chữ thuần có đánh dấu → HTML an toàn. Công thức được vẽ sau bằng MathRenderer.renderMathInElementSafe. */
  function vanBan(text) {
    if (typeof text !== 'string' && typeof text !== 'number') return '';
    const cat = [];
    const giu = function (h) { cat.push(h); return '\u0001' + (cat.length - 1) + '\u0002'; };
    const toan = function (x) { return giu(congThucHtml(x.replace(/\u0001(\d+)\u0002/g, function (y, n) { return cat[Number(n)] === '$' ? '\\$' : y; }))); };
    let s = String(text).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '');
    s = s.replace(/\\\$/g, function () { return giu('$'); })
      .replace(/\$\$([^$]{1,4000}?)\$\$/g, function (x, t) { return t.trim() ? toan(x) : x; })
      // "500$ và 600$" là tiền, không phải công thức
      .replace(/\$([^$\n]{1,2000})\$/g, function (x, t) { return (/^\S(?:.*\S)?$/.test(t) || (t.trim() && /[\\^_{}=]/.test(t))) ? toan(x) : x; })
      .replace(/\[([^\[\]\n]{1,300})\]\(([^()\s]{1,1000})\)/g, function (x, ten, link) {
        const u = url(link);
        return u ? giu(lienKetHtml(u, dongHtml(ten))) : ten;
      });

    const ra = [];
    let doan = [], ds = [];
    const dongDoan = function () { if (doan.length) ra.push('<div class="nd-vb-doan">' + doan.map(dongHtml).join('<br>') + '</div>'); doan = []; };
    const dongDs = function () { if (ds.length) ra.push('<ul>' + ds.map(function (d) { return '<li>' + dongHtml(d) + '</li>'; }).join('') + '</ul>'); ds = []; };
    s.split('\n').forEach(function (dong) {
      const d = dong.trim();
      let m;
      if (!d) { dongDoan(); dongDs(); }
      else if ((m = /^#{2,3}\s+(.+)$/.exec(d))) { dongDoan(); dongDs(); ra.push('<h3>' + dongHtml(m[1]) + '</h3>'); }
      else if ((m = /^[-•]\s+(.+)$/.exec(d))) { dongDoan(); ds.push(m[1]); }
      else { dongDs(); doan.push(d); }
    });
    dongDoan(); dongDs();
    if (!ra.length) return '';
    let h = ra.join('');
    // Công thức có thể nằm trong chữ của liên kết nên phải trả lại vài lượt
    for (let i = 0; i < 3; i++) h = h.replace(/\u0001(\d+)\u0002/g, function (x, n) { return cat[Number(n)]; });
    return '<div class="nd-vb">' + h + '</div>';
  }

  // ---------- Thông báo ----------

  let _tatTam = [];
  function daTat() {
    const luu = docMay(KHOA_TAT);
    return (Array.isArray(luu) ? luu : []).concat(_tatTam).filter(function (x) { return typeof x === 'string'; });
  }

  function dauThongBao(x) { return x.id + ':' + dauVan(JSON.stringify([x.tieuDe, x.noiDung, x.loai, x.nut && x.nut.ten, x.nut && x.nut.url])); }

  function thongBao(tc) {
    const o = tc || {};
    const nay = ngayVN(o.now);
    const hs = o.vaiTro === 'hocsinh';
    const khoi = Number(o.khoi);
    const lop = (Array.isArray(o.lop) ? o.lop : [o.lop]).map(function (l) { return String(l == null ? '' : l).trim().toLowerCase(); });
    const tat_ = new Set(daTat());
    return lay().thongBao.filter(function (x) {
      if (!x.hien || (x.tu && nay < x.tu) || (x.den && nay > x.den)) return false;
      if (x.cho === 'khach') { if (hs) return false; }
      else {
        if (x.cho === 'hocsinh' && !hs) return false;
        if (x.khoi.length && !(hs && x.khoi.indexOf(khoi) >= 0)) return false;
        if (x.lop.length && !(hs && x.lop.some(function (l) { return lop.indexOf(l.trim().toLowerCase()) >= 0; }))) return false;
      }
      return !tat_.has(dauThongBao(x));
    });
  }

  function thongBaoHtml(danhSach, xemThu) {
    const ds = mang(danhSach).filter(laObj);
    if (!ds.length) return '';
    return '<div class="nd-tb-ds" role="region" aria-label="Thông báo">' + ds.map(function (x) {
      const loai = LOAI.find(function (l) { return l[0] === x.loai; }) || LOAI[0];
      const link = x.nut && x.nut.ten ? url(x.nut.url) : '';
      return '<div class="nd-tb nd-tb-' + loai[0] + '" data-nd-tb="' + esc(x.id) + '" data-nd-dau="' + esc(dauThongBao(x)) + '">' +
        '<span class="nd-tb-hinh">' + iHtml(loai[2]) + '</span>' +
        '<div class="nd-tb-than">' +
          (x.tieuDe ? '<strong class="nd-tb-ten">' + (loai[0] === 'quantrong' ? '<span class="nd-chi-doc">Quan trọng: </span>' : '') + esc(x.tieuDe) + '</strong>' : '') +
          vanBan(x.noiDung) +
          (link ? lienKetHtml(link, esc(x.nut.ten), 'nd-tb-nut') : '') +
        '</div>' +
        (xemThu === true ? '' : '<button type="button" class="nd-tb-dong" aria-label="Đóng thông báo" title="Đóng" onclick="NoiDung.tat(this.getAttribute(\'data-nd-id\'),this)" data-nd-id="' + esc(x.id) + '">' + iHtml('fa-xmark') + '</button>') +
      '</div>';
    }).join('') + '</div>';
  }

  function tat(id, nut) {
    const dai = nut && nut.closest ? nut.closest('[data-nd-tb]') : null;
    const x = lay().thongBao.find(function (t) { return t.id === id; });
    const dau = (dai && dai.getAttribute('data-nd-dau')) || (x && dauThongBao(x));
    if (dau) {
      const ds = daTat().filter(function (d) { return d !== dau; }).concat(dau).slice(-100);
      _tatTam = ghiMay(KHOA_TAT, ds) ? [] : ds;
    }
    if (dai) {
      const khung = dai.parentNode;
      dai.remove();
      if (khung && khung.classList && khung.classList.contains('nd-tb-ds') && !khung.querySelector('[data-nd-tb]')) khung.remove();
    }
  }

  // ---------- Kiểm tra trước khi lưu ----------

  /** Link gõ thiếu https:// thì tự thêm; số điện thoại ở ô Zalo thành link Zalo */
  function suaLink(duong, v) {
    let s = String(v || '').trim();
    if (duong === 'lienHe.zalo') s = soZalo(s);
    if (/^[^\s@\/:]+@[^\s@\/]+\.[a-z]{2,}$/i.test(s)) return 'mailto:' + s;
    const m = /^([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?=$|[\/?#:])/i.exec(s);
    return m && !/\.(html?|pdf|php|png|jpe?g|webp|svg|json|docx?|xlsx?|pptx?)$/i.test(m[1]) ? 'https://' + s : s;
  }

  function loiLink(s) {
    const t = String(s || '').trim();
    if (!t) return 'Cần nhập link.';
    if (url(t) && (/^(https?:|mailto:|tel:|#)/i.test(t) || /[.\/]/.test(t))) return '';
    return /\s/.test(t) ? 'Link không được có khoảng trắng.' : 'Link chưa đúng. Hãy chép nguyên địa chỉ, bắt đầu bằng https://';
  }

  function kiemTra(nd) {
    const ra = [];
    const loi = function (phan, duong, chuLoi) { if (chuLoi) ra.push({ phan: phan, duong: duong, chu: chuLoi }); };
    const can = function (phan, duong, v, chuLoi) { if (!String(v || '').trim()) loi(phan, duong, chuLoi); };

    nd.thongBao.forEach(function (x, i) {
      const d = 'thongBao.' + i;
      can('thongbao', d + '.tieuDe', x.tieuDe, 'Cần nhập tiêu đề thông báo.');
      if (x.tu === 'sai') loi('thongbao', d + '.tu', 'Ngày chưa đúng.');
      if (x.den === 'sai') loi('thongbao', d + '.den', 'Ngày chưa đúng.');
      else if (x.tu && x.den && x.tu !== 'sai' && x.den < x.tu) loi('thongbao', d + '.den', 'Ngày kết thúc đang trước ngày bắt đầu.');
      const ten = String(x.nut.ten || '').trim(), link = String(x.nut.url || '').trim();
      if (link && !ten) loi('thongbao', d + '.nut.ten', 'Cần nhập chữ trên nút.');
      if (ten || link) loi('thongbao', d + '.nut.url', loiLink(link));
    });

    can('trangvao', 'thuongHieu.tenThay', nd.thuongHieu.tenThay, 'Cần nhập tên giáo viên.');
    can('trangvao', 'thuongHieu.tenLop', nd.thuongHieu.tenLop, 'Cần nhập tên lớp.');
    can('trangvao', 'trangVao.tieuDe1', nd.trangVao.tieuDe1, 'Cần nhập tiêu đề.');
    nd.trangVao.diemManh.forEach(function (x, i) { can('trangvao', 'trangVao.diemManh.' + i + '.chu', x.chu, 'Cần nhập chữ.'); });
    nd.trangVao.soLieu.forEach(function (x, i) { can('trangvao', 'trangVao.soLieu.' + i + '.so', x.so, 'Cần nhập con số.'); });

    nd.muc.forEach(function (x, i) {
      can('muc', 'muc.' + i + '.ten', x.ten, 'Cần nhập tên mục.');
      can('muc', 'muc.' + i + '.tenNgan', x.tenNgan, 'Cần nhập tên ngắn.');
    });
    nd.trang.forEach(function (x, i) { can('trang', 'trang.' + i + '.ten', x.ten, 'Cần nhập tên trang.'); });
    nd.lienKet.forEach(function (x, i) {
      can('lienket', 'lienKet.' + i + '.ten', x.ten, 'Cần nhập tên liên kết.');
      loi('lienket', 'lienKet.' + i + '.url', loiLink(x.url));
    });
    nd.menu.forEach(function (x, i) {
      can('menu', 'menu.' + i + '.ten', x.ten, 'Cần nhập tên liên kết.');
      loi('menu', 'menu.' + i + '.url', loiLink(x.url));
    });
    const lh = nd.lienHe, sdt = String(lh.sdt).trim(), email = String(lh.email).trim();
    if (sdt && !laSdt(sdt)) loi('menu', 'lienHe.sdt', 'Số điện thoại chưa đúng.');
    if (email && !laEmail(email)) loi('menu', 'lienHe.email', 'Địa chỉ email chưa đúng.');
    ['zalo', 'facebook', 'website'].forEach(function (k) { if (String(lh[k]).trim()) loi('menu', 'lienHe.' + k, loiLink(lh[k])); });
    return ra;
  }

  /** Dấu để so hai bản có khác nhau không; thứ tự chọn khối, lớp và giờ lưu không tính là thay đổi */
  function dauBan(nd) {
    return JSON.stringify(nd, function (k, v) {
      if (k === 'capNhat') return 0;
      if ((k === 'an' || k === 'lop') && Array.isArray(v)) return v.slice().sort();
      if (k === 'ten' && laObj(v)) return Object.keys(v).sort().map(function (t) { return [t, v[t]]; });
      return v;
    });
  }

  // ---------- Trình sửa ----------

  const PHAN = [
    { id: 'thongbao', ten: 'Thông báo', icon: 'fa-bullhorn', khoa: ['thongBao'] },
    { id: 'trangvao', ten: 'Trang vào & đăng nhập', icon: 'fa-school', khoa: ['thuongHieu', 'trangVao'] },
    { id: 'muc', ten: 'Các mục học sinh', icon: 'fa-clipboard-list', khoa: ['muc'] },
    { id: 'trang', ten: 'Trang riêng', icon: 'fa-file-lines', khoa: ['trang'] },
    { id: 'lienket', ten: 'Liên kết thêm', icon: 'fa-link', khoa: ['lienKet'] },
    { id: 'menu', ten: 'Menu & liên hệ', icon: 'fa-phone', khoa: ['menu', 'lienHe'] },
    { id: 'luyentap', ten: 'Môn luyện tập', icon: 'fa-pen-to-square', khoa: ['luyenTap'] },
    { id: 'saoluu', ten: 'Sao lưu', icon: 'fa-clock-rotate-left', khoa: [] }
  ];

  const DINH_DANG = [['dam', 'Đậm', 'fa-bold'], ['nghieng', 'Nghiêng', 'fa-italic'], ['muc', 'Đầu mục', 'fa-heading'], ['ds', 'Danh sách', 'fa-list-ul'], ['lk', 'Liên kết', 'fa-link']];

  let _soId = 0;
  let _dangMo = null;
  let _vuaDong = null;

  function moTrinhSua(host, tuyChon) {
    const tc = tuyChon || {};
    const cacMon = mang(tc.cacMon).filter(function (m) { return laObj(m) && khoaMon(m.key); }).map(function (m) { return { key: String(m.key), label: String(m.label || m.key) }; });
    const cacLop = dsChu(tc.cacLop, 40, 300);
    const baoTin = function (chuBao, kieu) { if (typeof tc.baoTin === 'function') tc.baoTin(chuBao, kieu); };
    const hoi = async function (cau) { return typeof tc.hoi === 'function' ? Boolean(await tc.hoi(cau)) : true; };
    const doc = host.ownerDocument || root.document;

    if (_dangMo) _dangMo.destroy();

    let goc = gop(tc.noiDung);
    let nhap = banSao(goc);
    let phan = 'thongbao';
    let mo = {};
    let cham = new Set();
    let daThu = false, dangLuu = false, huy = false, loiLuu = '';
    let nhapCu = null;
    let henNhap = null;

    // Trang quản trị có thể vẽ lại cả trang khi có dữ liệu mới: mở lại ngay thì giữ nguyên chỗ đang sửa
    if (_vuaDong && Date.now() - _vuaDong.luc < 1500 && _vuaDong.goc === dauBan(goc)) {
      nhap = _vuaDong.nhap; phan = _vuaDong.phan; mo = _vuaDong.mo; cham = _vuaDong.cham; daThu = _vuaDong.daThu; nhapCu = _vuaDong.nhapCu;
    } else {
      const cu = docMay(KHOA_NHAP);
      if (laObj(cu) && laObj(cu.duLieu)) {
        let du = null;
        try { du = lamSach(cu.duLieu, true); } catch (_) { /* nháp hỏng */ }
        if (du && dauBan(du) !== dauBan(goc)) nhapCu = { luc: Number(cu.luc), du: du, gocLuc: Number(cu.gocLuc) || 0 };
        else xoaMay(KHOA_NHAP);
      }
    }
    _vuaDong = null;

    // ----- Đọc, ghi theo đường dẫn "thongBao.0.tieuDe" -----

    function tach(duong) {
      return duong.indexOf('luyenTap.ten.') === 0 ? ['luyenTap', 'ten', duong.slice(13)] : duong.split('.');
    }
    function doc1(duong) {
      return tach(duong).reduce(function (o, k) { return o == null || !Object.prototype.hasOwnProperty.call(o, k) ? undefined : o[k]; }, nhap);
    }
    function dat1(duong, v) {
      const ks = tach(duong), cuoi = ks.pop();
      let o = nhap;
      ks.forEach(function (k) { o = o[k]; });
      if (ks[1] === 'ten' && ks[0] === 'luyenTap' && !String(v).trim()) delete o[cuoi];
      else o[cuoi] = v;
    }
    /** "thongBao.0.nut.url" → { ds: "thongBao", i: 0, duong: "thongBao.0" } */
    function dongCua(duong) {
      const kd = Object.keys(DS).find(function (k) { return duong.indexOf(k + '.') === 0; });
      const m = kd && /^\d+/.exec(duong.slice(kd.length + 1));
      return m ? { ds: kd, i: Number(m[0]), duong: kd + '.' + m[0] } : null;
    }
    function khac(khoa) {
      if (!khoa) return dauBan(nhap) !== dauBan(goc);
      return khoa.some(function (k) { const a = {}, b = {}; a[k] = nhap[k]; b[k] = goc[k]; return dauBan(a) !== dauBan(b); });
    }

    // ----- Mảnh HTML -----

    function oNhap(duong, nhan, o) {
      const t = o || {};
      const id = 'nd-' + (++_soId);
      const v = doc1(duong);
      const chung = ' id="' + id + '" class="nd-nhap" data-nd-truong="' + esc(duong) + '"' + (t.link ? ' data-nd-link="1"' : '') +
        (t.kieu === 'date' ? '' : ' maxlength="' + (t.max || 120) + '"') + ' aria-describedby="' + (t.goi ? id + '-g ' : '') + id + '-l"' + (t.mau ? ' placeholder="' + esc(t.mau) + '"' : '');
      const trong = t.dong
        ? '<textarea' + chung + ' rows="' + t.dong + '">' + esc(v) + '</textarea>'
        : '<input type="' + (t.kieu || 'text') + '"' + chung + (t.go ? ' inputmode="' + t.go + '"' : '') + ' autocomplete="off" value="' + esc(v === 'sai' ? '' : v) + '">';
      return '<div class="nd-o' + (t.lop ? ' ' + t.lop : '') + '">' +
        '<label for="' + id + '">' + esc(nhan) + (t.batBuoc ? ' <span class="nd-can">(bắt buộc)</span>' : '') + '</label>' +
        (t.dinhDang ? '<div class="nd-cong-cu" role="toolbar" aria-label="Định dạng chữ">' + DINH_DANG.map(function (d) {
          return '<button type="button" class="nd-nut-nho" data-nd-viec="dinhdang" data-nd-gt="' + d[0] + '" title="' + d[1] + '">' + iHtml(d[2]) + '<span>' + d[1] + '</span></button>';
        }).join('') + '</div>' : '') +
        trong +
        (t.goi ? '<p class="nd-goi" id="' + id + '-g">' + esc(t.goi) + '</p>' : '') +
        '<p class="nd-loi" id="' + id + '-l" data-nd-loi="' + esc(duong) + '" hidden></p>' +
      '</div>';
    }

    /** Hàng nút chọn: một lựa chọn (nhieu = false) hoặc nhiều lựa chọn */
    function nhomChon(duong, nhan, cacGiaTri, o) {
      const t = o || {}, v = doc1(duong), id = 'nd-' + (++_soId);
      return '<div class="nd-o" role="group" aria-labelledby="' + id + '">' +
        '<div class="nd-nhan" id="' + id + '">' + esc(nhan) + '</div>' +
        '<div class="nd-chips' + (t.dai ? ' nd-chips-dai' : '') + '">' + cacGiaTri.map(function (g) {
          const chon = t.nhieu ? v.map(String).indexOf(String(g[0])) >= 0 : v === g[0];
          return '<button type="button" class="nd-chip" data-nd-viec="' + (t.nhieu ? 'chonnhieu' : 'chon') + '" data-nd-duong="' + esc(duong) + '" data-nd-gt="' + esc(g[0]) + '" aria-pressed="' + chon + '">' + esc(g[1]) + '</button>';
        }).join('') + '</div>' +
        (t.goi ? '<p class="nd-goi">' + esc(t.goi) + '</p>' : '') +
      '</div>';
    }

    function chonKhoi(duong, goi) {
      return nhomChon(duong, 'Khối', KHOI.map(function (k) { return [k, 'Khối ' + k]; }), { nhieu: true, goi: goi || 'Không chọn khối nào thì mọi khối đều thấy.' });
    }

    function congTac(duong, bat, nhan, coChu) {
      return '<button type="button" class="nd-cong-tac' + (coChu ? ' nd-cong-tac-dai' : '') + '" role="switch" aria-checked="' + Boolean(bat) + '" data-nd-viec="bat" data-nd-duong="' + esc(duong) + '" aria-label="' + esc(nhan) + '">' +
        '<span class="nd-gat" aria-hidden="true"></span><span class="nd-gat-chu" aria-hidden="true">' + (coChu ? esc(nhan) : (bat ? 'Hiện' : 'Ẩn')) + '</span></button>';
    }

    function chonIcon(duong) {
      const v = icon(doc1(duong));
      return '<details class="nd-bt" data-nd-bt="' + esc(duong) + '"><summary><span class="nd-bt-dang">' + iHtml(v) + '</span><span>Đổi biểu tượng</span></summary>' +
        '<div class="nd-bt-luoi" role="group" aria-label="Chọn biểu tượng">' + BIEU_TUONG.map(function (b) {
          return '<button type="button" class="nd-bt-o" data-nd-viec="icon" data-nd-duong="' + esc(duong) + '" data-nd-gt="' + b[0] + '" aria-pressed="' + (b[0] === v) + '" aria-label="' + esc(b[1]) + '" title="' + esc(b[1]) + '">' + iHtml(b[0]) + '</button>';
        }).join('') + '</div></details>';
    }

    function nutHinh(viec, duong, hinh, nhan, khoa, lop) {
      return '<button type="button" class="nd-nut-hinh' + (lop ? ' ' + lop : '') + '" data-nd-viec="' + viec + '" data-nd-duong="' + esc(duong) + '" aria-label="' + nhan + '" title="' + nhan + '"' + (khoa ? ' disabled' : '') + '>' + iHtml(hinh) + '</button>';
    }

    function xemTruoc(duong) {
      return '<div class="nd-xem"><div class="nd-xem-nhan">Xem trước</div><div class="nd-xem-khung" data-nd-xem="' + esc(duong) + '">' + xemHtml(duong) + '</div></div>';
    }

    function xemHtml(duong) {
      const x = doc1(duong);
      if (duong === 'trangVao') {
        return '<div class="nd-vao">' + (x.nhan ? '<div class="nd-vao-nhan">' + esc(x.nhan) + '</div>' : '') +
          '<div class="nd-vao-ten">' + esc(x.tieuDe1) + (x.tieuDe2 ? '<br><em>' + esc(x.tieuDe2) + '</em>' : '') + '</div>' +
          (x.moTa ? '<div class="nd-vao-mota">' + esc(x.moTa) + '</div>' : '') +
          (x.ghiChuTay ? '<div class="nd-vao-tay">' + esc(x.ghiChuTay) + '</div>' : '') + '</div>';
      }
      if (duong.indexOf('thongBao.') === 0) return x.tieuDe || x.noiDung ? thongBaoHtml([x], true) : '<p class="nd-goi">Gõ tiêu đề hoặc nội dung để xem trước.</p>';
      return '<div class="nd-xem-trang"><div class="nd-xem-ten">' + iHtml(icon(x.icon)) + '<span>' + esc(x.ten || 'Trang chưa có tên') + '</span></div>' + (vanBan(x.noiDung) || '<p class="nd-goi">Trang chưa có nội dung.</p>') + '</div>';
    }

    // ----- Các danh sách -----

    function choAi(x) {
      const o = [];
      if (x.khoi.length) o.push('khối ' + x.khoi.join(', '));
      if (x.lop && x.lop.length) o.push('lớp ' + (x.lop.length > 3 ? x.lop.slice(0, 3).join(', ') + ' và ' + (x.lop.length - 3) + ' lớp nữa' : x.lop.join(', ')));
      return o.join(', ');
    }

    function trangThai(x) {
      const nay = ngayVN();
      if (!x.hien) return 'Đang ẩn';
      if (x.den && x.den !== 'sai' && nay > x.den) return 'Đã hết hạn ngày ' + ngayDep(x.den);
      if (x.tu && x.tu !== 'sai' && nay < x.tu) return 'Sẽ hiện từ ngày ' + ngayDep(x.tu);
      return x.den && x.den !== 'sai' ? 'Đang hiện đến hết ngày ' + ngayDep(x.den) : 'Đang hiện';
    }

    const DS = {
      'thongBao': {
        mot: 'thông báo', them: 'Thêm thông báo', max: TOI_DA.thongBao, trong: 'Chưa có thông báo nào.', dau: true, tienTo: 'tb-',
        moi: function () { return { tieuDe: '', noiDung: '', loai: 'tin', tu: '', den: '', cho: 'tatca', khoi: [], lop: [], nut: { ten: '', url: '' }, hien: true }; },
        ten: function (x) { return x.tieuDe || 'Thông báo chưa có tiêu đề'; },
        phu: function (x) { const ai = x.cho === 'khach' ? '' : choAi(x); return trangThai(x) + ' · ' + CHO.find(function (c) { return c[0] === x.cho; })[1] + (ai ? ' (' + ai + ')' : ''); },
        than: function (x, d) {
          const lop = cacLop.concat(x.lop.filter(function (l) { return cacLop.indexOf(l) < 0; }));
          return oNhap(d + '.tieuDe', 'Tiêu đề', { max: DAI.tieuDe, batBuoc: true, mau: 'Ví dụ: Nghỉ học tối thứ sáu' }) +
            oNhap(d + '.noiDung', 'Nội dung', { max: DAI.thongBao, dong: 4, dinhDang: true, goi: 'Có thể để trống. Công thức viết giữa hai dấu $, ví dụ $x^2$.' }) +
            xemTruoc(d) +
            nhomChon(d + '.loai', 'Loại', LOAI) +
            '<div class="nd-hai">' + oNhap(d + '.tu', 'Hiện từ ngày', { kieu: 'date', goi: 'Để trống là hiện ngay.' }) +
            oNhap(d + '.den', 'Đến hết ngày', { kieu: 'date', goi: 'Để trống là không hết hạn.' }) + '</div>' +
            nhomChon(d + '.cho', 'Ai thấy', CHO) +
            '<div data-nd-hoc-sinh="' + d + '"' + (x.cho === 'khach' ? ' hidden' : '') + '>' +
            chonKhoi(d + '.khoi', 'Không chọn khối nào thì mọi khối đều thấy. Đã chọn khối hoặc lớp thì chỉ học sinh đăng nhập mới thấy.') +
            (lop.length ? nhomChon(d + '.lop', 'Lớp', lop.map(function (l) { return [l, l]; }), { nhieu: true, dai: true, goi: 'Chọn cả khối và lớp thì chỉ học sinh thuộc cả hai mới thấy.' }) : '') + '</div>' +
            '<div class="nd-hai">' + oNhap(d + '.nut.ten', 'Chữ trên nút', { max: 40, mau: 'Ví dụ: Xem lịch học', goi: 'Để trống nếu không cần nút.' }) +
            oNhap(d + '.nut.url', 'Link của nút', { max: DAI.link, link: true, go: 'url', mau: 'https://' }) + '</div>';
        }
      },
      'trangVao.diemManh': {
        mot: 'dòng', them: 'Thêm điểm mạnh', max: TOI_DA.diemManh, trong: 'Chưa có điểm mạnh nào.',
        moi: function () { return { icon: 'fa-circle-check', chu: '' }; },
        ten: function (x) { return x.chu || 'Dòng chưa có chữ'; }, phu: function () { return ''; }, icon: true,
        than: function (x, d) { return oNhap(d + '.chu', 'Chữ', { max: DAI.ten, batBuoc: true, mau: 'Ví dụ: Lớp ít học sinh' }) + chonIcon(d + '.icon'); }
      },
      'trangVao.soLieu': {
        mot: 'số liệu', them: 'Thêm số liệu', max: TOI_DA.soLieu, trong: 'Chưa có số liệu nào.',
        moi: function () { return { so: '', chu: '' }; },
        ten: function (x) { return x.so || 'Chưa có con số'; }, phu: function (x) { return x.chu; },
        than: function (x, d) { return '<div class="nd-hai">' + oNhap(d + '.so', 'Con số', { max: 16, batBuoc: true, mau: 'Ví dụ: 130+' }) + oNhap(d + '.chu', 'Chú thích', { max: DAI.ten, mau: 'Ví dụ: học sinh đang theo học' }) + '</div>'; }
      },
      'muc': {
        mot: 'mục', coDinh: true, max: 6,
        ten: function (x) { return x.ten || 'Mục chưa có tên'; },
        phu: function (x) { const g = MAC_DINH.muc.find(function (m) { return m.key === x.key; }); return (x.hien ? 'Đang hiện' : 'Đang ẩn') + (x.key === 'dgnl' ? ' · Chỉ lớp 12' : '') + (g.ten !== x.ten ? ' · Tên gốc: ' + g.ten : ''); },
        than: function (x, d) {
          return '<div class="nd-hai">' + oNhap(d + '.ten', 'Tên mục', { max: 60, batBuoc: true }) + oNhap(d + '.tenNgan', 'Tên ngắn', { max: 24, batBuoc: true, goi: 'Dùng trên điện thoại.' }) + '</div>' +
            oNhap(d + '.moTa', 'Mô tả', { max: 240, dong: 2, goi: 'Một câu ngắn hiện dưới thanh mục khi học sinh mở mục này.' });
        }
      },
      'trang': {
        mot: 'trang', them: 'Thêm trang', max: TOI_DA.trang, trong: 'Chưa có trang riêng nào.', tienTo: 'trang-', icon: true,
        moi: function () { return { ten: '', icon: 'fa-file-lines', noiDung: '', khoi: [], hien: true }; },
        ten: function (x) { return x.ten || 'Trang chưa có tên'; },
        phu: function (x) { return (x.hien ? 'Đang hiện' : 'Đang ẩn') + (x.khoi.length ? ' · ' + choAi(x) : '') + (x.noiDung.trim() ? '' : ' · Chưa có nội dung'); },
        than: function (x, d) {
          return oNhap(d + '.ten', 'Tên trang', { max: 40, batBuoc: true, mau: 'Ví dụ: Nội quy lớp' }) + chonIcon(d + '.icon') +
            oNhap(d + '.noiDung', 'Nội dung', { max: DAI.trang, dong: 12, dinhDang: true, goi: 'Dòng bắt đầu bằng ## là đầu mục, bằng dấu - là danh sách. Công thức viết giữa hai dấu $.' }) +
            xemTruoc(d) + chonKhoi(d + '.khoi');
        }
      },
      'lienKet': {
        mot: 'liên kết', them: 'Thêm liên kết', max: TOI_DA.lienKet, trong: 'Chưa có liên kết nào.', tienTo: 'lk-', icon: true,
        moi: function () { return { ten: '', moTa: '', url: '', icon: 'fa-link', khoi: [], hien: true }; },
        ten: function (x) { return x.ten || 'Liên kết chưa có tên'; },
        phu: function (x) { return (x.hien ? 'Đang hiện' : 'Đang ẩn') + (x.khoi.length ? ' · ' + choAi(x) : '') + (x.url ? ' · ' + x.url : ''); },
        than: function (x, d) {
          return oNhap(d + '.ten', 'Tên', { max: DAI.ten, batBuoc: true, mau: 'Ví dụ: Nhóm học tập' }) +
            oNhap(d + '.url', 'Link', { max: DAI.link, batBuoc: true, link: true, go: 'url', mau: 'https://' }) +
            oNhap(d + '.moTa', 'Mô tả', { max: 200, goi: 'Một câu ngắn dưới tên. Có thể để trống.' }) + chonIcon(d + '.icon') + chonKhoi(d + '.khoi');
        }
      },
      'menu': {
        mot: 'liên kết', them: 'Thêm liên kết', max: TOI_DA.menu, trong: 'Menu đang trống.', tienTo: 'menu-',
        moi: function () { return { ten: '', url: '', hien: true }; },
        ten: function (x) { return x.ten || 'Liên kết chưa có tên'; },
        phu: function (x) { return (x.hien ? 'Đang hiện' : 'Đang ẩn') + (x.url ? ' · ' + x.url : ''); },
        than: function (x, d) {
          return '<div class="nd-hai">' + oNhap(d + '.ten', 'Tên', { max: 40, batBuoc: true }) + oNhap(d + '.url', 'Link', { max: DAI.link, batBuoc: true, link: true, go: 'url', mau: 'https://' }) + '</div>';
        }
      }
    };

    function dsHtml(kd) {
      const c = DS[kd], ds = doc1(kd), day = ds.length >= c.max;
      const them = c.coDinh ? '' : '<div class="nd-them"><button type="button" class="nd-nut nd-nut-chinh" data-nd-viec="them" data-nd-duong="' + kd + '"' + (day ? ' disabled' : '') + '>' + iHtml('fa-plus') + '<span>' + c.them + '</span></button>' +
        (day ? '<span class="nd-goi">Đã đủ ' + c.max + ' ' + c.mot + '.</span>' : '') + '</div>';
      const than = ds.length ? '<ul class="nd-ds">' + ds.map(function (x, i) {
        const d = kd + '.' + i, dangMo = mo[kd] === i;
        return '<li class="nd-dong' + (x.hien === false ? ' nd-dang-an' : '') + (dangMo ? ' nd-dang-mo' : '') + '" data-nd-dong="' + d + '">' +
          '<div class="nd-dong-dau">' +
            '<div class="nd-dong-ten">' + (c.icon ? '<span class="nd-dong-hinh" data-nd-hinh="' + d + '">' + iHtml(icon(x.icon)) + '</span>' : '') +
              '<div class="nd-dong-chu"><strong data-nd-ten="' + d + '">' + esc(c.ten(x)) + '</strong><small data-nd-phu="' + d + '">' + esc(c.phu(x)) + '</small></div></div>' +
            '<div class="nd-dong-nut">' +
              (typeof x.hien === 'boolean' ? congTac(d + '.hien', x.hien, 'Hiện ' + c.mot + ' này') : '') +
              nutHinh('len', d, 'fa-arrow-up', 'Đưa lên', i === 0) + nutHinh('xuong', d, 'fa-arrow-down', 'Đưa xuống', i === ds.length - 1) +
              (c.coDinh ? '' : nutHinh('xoa', d, 'fa-trash-can', 'Xoá', false, 'nd-nut-xoa')) +
              '<button type="button" class="nd-nut" data-nd-viec="mo" data-nd-duong="' + d + '" aria-expanded="' + dangMo + '">' + (dangMo ? 'Thu gọn' : 'Sửa') + '</button>' +
            '</div>' +
          '</div>' +
          (dangMo ? '<div class="nd-dong-than">' + c.than(x, d) + '</div>' : '') +
        '</li>';
      }).join('') + '</ul>' : '<p class="nd-trong">' + c.trong + '</p>';
      return c.dau ? them + than : than + them;
    }

    function nhomHtml(ten, trong, goi) {
      return '<section class="nd-nhom"><h3>' + ten + '</h3>' + (goi ? '<p class="nd-goi">' + goi + '</p>' : '') + trong + '</section>';
    }

    /** Môn theo thứ tự đang chọn; môn mới chưa xếp thì nằm cuối */
    function monTheoThuTu() {
      const tt = nhap.luyenTap.thuTu;
      const viTri = function (m) { const i = tt.indexOf(m.key); return i < 0 ? 1e6 : i; };
      return cacMon.map(function (m, i) { return [m, i]; }).sort(function (a, b) { return viTri(a[0]) - viTri(b[0]) || a[1] - b[1]; }).map(function (x) { return x[0]; });
    }

    const VE = {
      thongbao: function () { return dsHtml('thongBao'); },
      trangvao: function () {
        const bat = function (k, nhan) { return congTac('trangVao.' + k, nhap.trangVao[k], nhan, true); };
        return nhomHtml('Tên lớp', '<div class="nd-hai">' +
            oNhap('thuongHieu.tenThay', 'Tên giáo viên', { max: DAI.ten, batBuoc: true }) + oNhap('thuongHieu.tenLop', 'Tên lớp', { max: DAI.ten, batBuoc: true }) +
            oNhap('thuongHieu.phuDe', 'Dòng phụ', { max: DAI.ten, goi: 'Hiện cạnh tên lớp ở đầu trang.' }) + oNhap('thuongHieu.chanTrang', 'Chữ cuối trang', { max: 200 }) + '</div>') +
          nhomHtml('Lời giới thiệu', oNhap('trangVao.nhan', 'Dòng nhỏ trên tiêu đề', { max: 120 }) +
            '<div class="nd-hai">' + oNhap('trangVao.tieuDe1', 'Tiêu đề, dòng 1', { max: 100, batBuoc: true }) + oNhap('trangVao.tieuDe2', 'Tiêu đề, dòng 2', { max: 100, goi: 'Dòng này được tô nổi.' }) + '</div>' +
            oNhap('trangVao.moTa', 'Đoạn giới thiệu', { max: DAI.moTa, dong: 5 }) + oNhap('trangVao.ghiChuTay', 'Dòng chữ viết tay', { max: DAI.tieuDe }) + xemTruoc('trangVao')) +
          nhomHtml('Điểm mạnh', dsHtml('trangVao.diemManh')) +
          nhomHtml('Số liệu', dsHtml('trangVao.soLieu')) +
          nhomHtml('Phần hiện trên trang vào', '<div class="nd-cac-cong-tac">' + bat('hienSoLieu', 'Dải số liệu') + bat('hienDemNguoc', 'Đếm ngược ngày thi') + bat('hienCaiApp', 'Hướng dẫn cài ứng dụng') + bat('hienKhoPhieu', 'Kho phiếu bài tập') + '</div>');
      },
      muc: function () { return dsHtml('muc'); },
      trang: function () { return dsHtml('trang'); },
      lienket: function () { return dsHtml('lienKet'); },
      menu: function () {
        return nhomHtml('Menu', dsHtml('menu'), 'Hiện ở đầu trang và cuối trang.') +
          nhomHtml('Liên hệ', '<div class="nd-hai">' +
            oNhap('lienHe.sdt', 'Số điện thoại', { max: 24, kieu: 'tel' }) + oNhap('lienHe.email', 'Email', { max: 120, go: 'email' }) +
            oNhap('lienHe.zalo', 'Zalo', { max: DAI.link, link: true, goi: 'Nhập số điện thoại Zalo hoặc link nhóm.' }) + oNhap('lienHe.facebook', 'Facebook', { max: DAI.link, link: true, go: 'url', mau: 'https://' }) +
            oNhap('lienHe.website', 'Trang web', { max: DAI.link, link: true, go: 'url', mau: 'https://' }) + '</div>', 'Ô nào để trống thì không hiện trên web.');
      },
      luyentap: function () {
        const ds = monTheoThuTu();
        if (!ds.length) return '<p class="nd-trong">Chưa có môn luyện tập nào.</p>';
        return '<ul class="nd-ds">' + ds.map(function (m, i) {
          const an = nhap.luyenTap.an.indexOf(m.key) >= 0;
          return '<li class="nd-dong' + (an ? ' nd-dang-an' : '') + '"><div class="nd-dong-dau nd-dong-mon">' +
            oNhap('luyenTap.ten.' + m.key, m.label, { max: 60, mau: m.label }) +
            '<div class="nd-dong-nut">' +
              '<button type="button" class="nd-cong-tac" role="switch" aria-checked="' + !an + '" data-nd-viec="batmon" data-nd-duong="' + esc(m.key) + '" aria-label="' + esc('Hiện môn ' + m.label) + '"><span class="nd-gat" aria-hidden="true"></span><span class="nd-gat-chu" aria-hidden="true">' + (an ? 'Ẩn' : 'Hiện') + '</span></button>' +
              nutHinh('monlen', m.key, 'fa-arrow-up', 'Đưa lên', i === 0) + nutHinh('monxuong', m.key, 'fa-arrow-down', 'Đưa xuống', i === ds.length - 1) +
            '</div></div></li>';
        }).join('') + '</ul>';
      },
      saoluu: function () {
        const ls = lichSu();
        return nhomHtml('Tệp sao lưu', '<div class="nd-hang-nut"><button type="button" class="nd-nut" data-nd-viec="taive">' + iHtml('fa-download') + '<span>Tải tệp về máy</span></button>' +
            '<button type="button" class="nd-nut" data-nd-viec="chontep">' + iHtml('fa-upload') + '<span>Nạp lại từ tệp</span></button>' +
            '<input type="file" accept=".json,application/json" data-nd-tep="1" aria-label="Chọn tệp sao lưu" hidden></div>', 'Tệp chứa toàn bộ nội dung đang có trong trình sửa, kể cả chỗ chưa lưu.') +
          nhomHtml('Các lần lưu trên máy này', ls.length ? '<ul class="nd-ds">' + ls.map(function (x, i) {
            return '<li class="nd-dong"><div class="nd-dong-dau"><div class="nd-dong-ten"><div class="nd-dong-chu"><strong>' + esc(x.luc > 0 ? 'Bản lúc ' + gioDep(x.luc) : 'Bản có sẵn ban đầu') + '</strong><small>' + x.duLieu.thongBao.length + ' thông báo, ' + x.duLieu.trang.length + ' trang riêng, ' + x.duLieu.lienKet.length + ' liên kết thêm</small></div></div>' +
              '<div class="nd-dong-nut"><button type="button" class="nd-nut" data-nd-viec="quaylai" data-nd-gt="' + i + '">Dùng lại bản này</button></div></div></li>';
          }).join('') + '</ul>' : '<p class="nd-trong">Chưa có lần lưu nào trên máy này.</p>', 'Giữ 5 bản gần nhất.') +
          nhomHtml('Trả về mặc định', '<ul class="nd-ds">' + PHAN.filter(function (p) { return p.khoa.length; }).map(function (p) {
            return '<li class="nd-dong"><div class="nd-dong-dau"><div class="nd-dong-ten"><div class="nd-dong-chu"><strong>' + esc(p.ten) + '</strong></div></div><div class="nd-dong-nut"><button type="button" class="nd-nut" data-nd-viec="macdinh" data-nd-gt="' + p.id + '" aria-label="' + esc('Trả về mặc định: ' + p.ten) + '">Về mặc định</button></div></div></li>';
          }).join('') + '</ul><div class="nd-them"><button type="button" class="nd-nut nd-nut-xoa" data-nd-viec="macdinh" data-nd-gt="tatca">Trả tất cả về mặc định</button></div>', 'Web chỉ đổi sau khi bấm Lưu và áp dụng.');
      }
    };

    const LOI_DAN = {
      thongbao: 'Tin nhắn hiện ở đầu trang cho học sinh hoặc người ghé thăm.',
      trangvao: 'Những gì mọi người thấy trước khi đăng nhập.',
      muc: 'Đổi tên, xếp thứ tự hoặc ẩn các mục trong cổng học sinh.',
      trang: 'Mỗi trang là một mục mới trong cổng học sinh, như nội quy hay lịch thi.',
      lienket: 'Thẻ liên kết trên trang chủ của học sinh.',
      menu: '',
      luyentap: 'Đặt tên khác, xếp thứ tự hoặc ẩn môn. Để trống tên thì dùng tên gốc.',
      saoluu: ''
    };

    // ----- Vẽ -----

    host.innerHTML = '<div class="nd-root">' +
      '<div class="nd-dai-nhap" data-nd-cho="dai" role="status" hidden></div>' +
      '<div class="nd-khung"><nav class="nd-nav" aria-label="Các phần nội dung">' + PHAN.map(function (p) {
        return '<button type="button" class="nd-nav-nut" data-nd-viec="phan" data-nd-gt="' + p.id + '">' + iHtml(p.icon) + '<span>' + esc(p.ten) + '</span><span class="nd-nav-dau" data-nd-dau-phan="' + p.id + '" hidden></span></button>';
      }).join('') + '</nav><div class="nd-chinh" data-nd-cho="chinh" tabindex="-1"></div></div>' +
      '<div class="nd-luu" data-nd-cho="luu" hidden><div class="nd-luu-chu" data-nd-cho="luuchu" role="status"></div>' +
        '<div class="nd-luu-nut"><button type="button" class="nd-nut" data-nd-viec="bo">Bỏ thay đổi</button><button type="button" class="nd-nut nd-nut-chinh" data-nd-viec="luu">Lưu và áp dụng</button></div></div>' +
    '</div>';
    const goc_ = host.querySelector('.nd-root');
    const cho = function (ten) { return goc_.querySelector('[data-nd-cho="' + ten + '"]'); };
    const oDai = cho('dai'), oChinh = cho('chinh'), oLuu = cho('luu'), oLuuChu = cho('luuchu');

    function veToan(el) {
      const mr = root.MathRenderer;
      if (mr && typeof mr.renderMathInElementSafe === 'function') { try { mr.renderMathInElementSafe(el); } catch (_) { /* giữ mã công thức */ } }
    }

    function ve() {
      const p = PHAN.find(function (x) { return x.id === phan; });
      oChinh.innerHTML = '<h2>' + esc(p.ten) + '</h2>' + (LOI_DAN[phan] ? '<p class="nd-loi-dan">' + esc(LOI_DAN[phan]) + '</p>' : '') + VE[phan]();
      veToan(oChinh);
      capNhat();
    }

    function veDai() {
      oDai.hidden = !nhapCu;
      oDai.innerHTML = nhapCu ? '<div><strong>Có bản nháp chưa lưu từ ' + esc(gioDep(nhapCu.luc)) + '.</strong> ' +
        (nhapCu.gocLuc !== goc.capNhat ? 'Nội dung trên web đã được lưu lại sau bản nháp này. ' : '') + 'Dùng tiếp bản nháp không?</div>' +
        '<div class="nd-hang-nut"><button type="button" class="nd-nut nd-nut-chinh" data-nd-viec="dungnhap">Dùng bản nháp</button><button type="button" class="nd-nut" data-nd-viec="bonhap">Bỏ bản nháp</button></div>' : '';
    }

    /** Thanh lưu, dấu ở cột trái và lỗi tại ô; không đụng vào ô đang gõ */
    function capNhat() {
      const doi = khac();
      const ds = kiemTra(nhap);
      const theoO = {};
      ds.forEach(function (l) { theoO[l.duong] = l.chu; });

      goc_.querySelectorAll('[data-nd-loi]').forEach(function (p) {
        const d = p.getAttribute('data-nd-loi');
        const l = (daThu || cham.has(d)) && theoO[d];
        p.hidden = !l;
        if (p.textContent !== (l || '')) p.textContent = l || '';
        const khung = p.closest('.nd-o'), o = khung && khung.querySelector('[data-nd-truong]');
        if (o) { if (l) o.setAttribute('aria-invalid', 'true'); else o.removeAttribute('aria-invalid'); }
      });
      goc_.querySelectorAll('[data-nd-dong]').forEach(function (li) {
        const d = li.getAttribute('data-nd-dong') + '.';
        li.classList.toggle('nd-dong-loi', daThu && ds.some(function (l) { return l.duong.indexOf(d) === 0; }));
      });
      goc_.querySelectorAll('[data-nd-viec="phan"]').forEach(function (b) {
        const id = b.getAttribute('data-nd-gt');
        if (id === phan) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      });
      goc_.querySelectorAll('[data-nd-dau-phan]').forEach(function (s) {
        const id = s.getAttribute('data-nd-dau-phan'), p = PHAN.find(function (x) { return x.id === id; });
        const soLoi = daThu ? ds.filter(function (l) { return l.phan === id; }).length : 0;
        const coDoi = khac(p.khoa);
        s.hidden = !soLoi && !coDoi;
        s.classList.toggle('nd-nav-loi', soLoi > 0);
        s.innerHTML = soLoi ? '<span aria-hidden="true">' + soLoi + '</span><span class="nd-chi-doc"> chỗ cần sửa</span>' : (coDoi ? '<span class="nd-chi-doc"> có thay đổi chưa lưu</span>' : '');
      });

      oLuu.hidden = !doi && !dangLuu;
      oLuu.classList.toggle('nd-luu-loi', Boolean(loiLuu) || (daThu && ds.length > 0));
      const chuThanh = dangLuu ? 'Đang lưu…' : (loiLuu || (daThu && ds.length ? 'Còn ' + ds.length + ' chỗ cần sửa trước khi lưu' : 'Có thay đổi chưa lưu'));
      if (oLuuChu.textContent !== chuThanh) oLuuChu.textContent = chuThanh;
      oLuu.querySelectorAll('button').forEach(function (b) { b.disabled = dangLuu; });
      return ds;
    }

    function henGhiNhap() {
      if (henNhap) clearTimeout(henNhap);
      henNhap = setTimeout(ghiNhap, 400);
    }
    function ghiNhap() {
      if (henNhap) clearTimeout(henNhap);
      henNhap = null;
      if (khac()) ghiMay(KHOA_NHAP, { luc: Date.now(), gocLuc: goc.capNhat, duLieu: nhap });
      else if (nhapCu) ghiMay(KHOA_NHAP, { luc: nhapCu.luc, gocLuc: nhapCu.gocLuc, duLieu: nhapCu.du });
      else xoaMay(KHOA_NHAP);
    }

    /** Sau khi một trường đổi: sửa đúng những chỗ liên quan, không vẽ lại biểu mẫu */
    function sauDoi(duong) {
      const dg = duong && dongCua(duong);
      if (dg) {
        const x = doc1(dg.duong), c = DS[dg.ds];
        const dat = function (thuocTinh, chuMoi) { const el = oChinh.querySelector('[' + thuocTinh + '="' + dg.duong + '"]'); if (el) el.textContent = chuMoi; };
        dat('data-nd-ten', c.ten(x));
        dat('data-nd-phu', c.phu(x));
        const hinh = oChinh.querySelector('[data-nd-hinh="' + dg.duong + '"]');
        if (hinh) hinh.innerHTML = iHtml(icon(x.icon));
        const li = oChinh.querySelector('[data-nd-dong="' + dg.duong + '"]');
        if (li) li.classList.toggle('nd-dang-an', x.hien === false);
        const hs = oChinh.querySelector('[data-nd-hoc-sinh="' + dg.duong + '"]');
        if (hs) hs.hidden = x.cho === 'khach';
        veXem(dg.duong);
      }
      if (duong && duong.indexOf('trangVao.') === 0) veXem('trangVao');
      loiLuu = '';
      capNhat();
      henGhiNhap();
    }
    function veXem(duong) {
      const el = oChinh.querySelector('[data-nd-xem="' + duong + '"]');
      if (el) { el.innerHTML = xemHtml(duong); veToan(el); }
    }

    function dua(el, giuaManHinh) {
      if (!el) return;
      if (giuaManHinh && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
      if (el.focus) el.focus(giuaManHinh ? { preventScroll: true } : undefined);
    }
    function timO(duong) {
      return Array.prototype.find.call(goc_.querySelectorAll('[data-nd-truong]'), function (x) { return x.getAttribute('data-nd-truong') === duong; });
    }
    /** Vẽ lại xong thì con trỏ bàn phím về đúng nút vừa bấm, ở vị trí mới */
    function dungLaiNut(viec, duong) {
      const tim = function (v) { return Array.prototype.find.call(goc_.querySelectorAll('[data-nd-viec="' + v + '"]'), function (b) { return b.getAttribute('data-nd-duong') === duong && !b.disabled; }); };
      const cap = { len: 'xuong', xuong: 'len', monlen: 'monxuong', monxuong: 'monlen' };
      dua(tim(viec) || (cap[viec] && tim(cap[viec])));
    }

    function doiPhan(id) {
      phan = id;
      ve();
      const nut = goc_.querySelector('[data-nd-viec="phan"][data-nd-gt="' + id + '"]');
      if (nut && nut.scrollIntoView) nut.scrollIntoView({ block: 'nearest', inline: 'center' });
      if (oChinh.getBoundingClientRect && oChinh.getBoundingClientRect().top < 0) goc_.scrollIntoView({ block: 'start' });
    }

    /** Thay cả bản đang sửa (nạp tệp, quay lại bản cũ, về mặc định) */
    function thayBan(moi) {
      nhap = moi;
      mo = {}; cham = new Set(); daThu = false; loiLuu = '';
      ve();
      ghiNhap();
    }

    // ----- Lưu -----

    function lichSu() {
      return mang(docMay(KHOA_LICH_SU)).filter(function (x) { return laObj(x) && laObj(x.duLieu); }).slice(0, 5).map(function (x) { return { luc: Number(x.luc) || 0, duLieu: gop(x.duLieu) }; });
    }
    function themLichSu(cu, moi) {
      let ds = lichSu();
      // Lần lưu đầu trên máy này: giữ luôn bản đang chạy trên web để còn đường lùi
      if (!ds.some(function (x) { return dauBan(x.duLieu) === dauBan(cu); })) ds.unshift({ luc: cu.capNhat, duLieu: cu });
      ds = [{ luc: moi.capNhat, duLieu: moi }].concat(ds).slice(0, 5);
      while (ds.length && !ghiMay(KHOA_LICH_SU, ds)) ds.pop();
    }

    async function luuLai() {
      if (dangLuu || huy) return;
      daThu = true;
      loiLuu = '';
      const ds = capNhat();
      if (ds.length) {
        const l = ds[0], dg = dongCua(l.duong);
        const canVe = phan !== l.phan || (dg && mo[dg.ds] !== dg.i);
        phan = l.phan;
        if (dg) mo[dg.ds] = dg.i;
        if (canVe) ve();
        dua(timO(l.duong), true);
        return;
      }
      const dauLuc = dauBan(nhap);
      const gui = gop(nhap);
      gui.capNhat = Date.now();
      dangLuu = true;
      capNhat();
      let kq;
      try { kq = await tc.luu(banSao(gui)); } catch (e) { kq = { ok: false, error: e && e.message }; }
      dangLuu = false;
      if (!kq || !kq.ok) {
        const vi = kq && kq.error ? String(kq.error).slice(0, 300).replace(/[.\s]+$/, '') + '. ' : '';
        loiLuu = 'Chưa lưu được. ' + vi + 'Nội dung đang sửa vẫn còn, hãy thử lại.';
        if (!huy) capNhat();
        baoTin('Chưa lưu được nội dung trang web.', 'loi');
        return;
      }
      themLichSu(goc, gui);
      goc = gui;
      dat(banSao(gui));
      const doiTrongLucLuu = dauBan(nhap) !== dauLuc;
      if (!doiTrongLucLuu) { nhap = banSao(gui); nhapCu = null; }
      daThu = false;
      cham = new Set();
      if (huy) { if (!doiTrongLucLuu) xoaMay(KHOA_NHAP); }
      else {
        veDai();
        if (doiTrongLucLuu) capNhat(); else ve();
        ghiNhap();
        if (!doiTrongLucLuu) oChinh.focus({ preventScroll: true });
      }
      baoTin('Đã lưu và áp dụng cho trang web.', 'ok');
    }

    function taiVe() {
      const url_ = root.URL.createObjectURL(new root.Blob([JSON.stringify(gop(nhap), null, 2)], { type: 'application/json' }));
      const a = doc.createElement('a');
      a.href = url_;
      a.download = 'noi-dung-web-' + ngayVN() + '.json';
      doc.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { root.URL.revokeObjectURL(url_); }, 10000);
    }

    async function napTep(tep) {
      let d = null;
      try { if (tep.size <= 5e6) d = JSON.parse((await tep.text()).replace(/^\ufeff/, '')); } catch (_) { /* không phải JSON */ }
      if (huy) return;
      if (!laObj(d) || !PHAN.some(function (p) { return p.khoa.some(function (k) { return lay1(d, k) !== undefined; }); })) {
        baoTin('Tệp này không phải tệp sao lưu nội dung web.', 'loi');
        return;
      }
      if (khac() && !(await hoi('Thay nội dung đang sửa bằng nội dung trong tệp?'))) return;
      if (huy) return;
      thayBan(gop(d));
      baoTin('Đã nạp tệp. Xem lại rồi bấm Lưu và áp dụng.', 'tin');
    }

    // ----- Thanh định dạng -----

    function thayChu(o, tu, den, chuMoi, chonTu, chonDen) {
      const truoc = o.value;
      o.focus();
      o.setSelectionRange(tu, den);
      // execCommand giữ được Ctrl+Z; trình duyệt nào không có thì gán thẳng
      let xong = false;
      try { xong = Boolean(doc && doc.execCommand && doc.execCommand('insertText', false, chuMoi)) && o.value !== truoc; } catch (_) { /* dùng cách dưới */ }
      if (!xong) o.value = truoc.slice(0, tu) + chuMoi + truoc.slice(den);
      o.setSelectionRange(chonTu, chonDen);
      const d = o.getAttribute('data-nd-truong');
      dat1(d, o.value);
      sauDoi(d);
    }

    function dinhDang(o, kieu) {
      let a = o.selectionStart, b = o.selectionEnd;
      const v = o.value;
      if (kieu === 'ds' || kieu === 'muc') {
        a = v.lastIndexOf('\n', a - 1) + 1;
        const het = v.indexOf('\n', b);
        b = het < 0 ? v.length : het;
        const dau = kieu === 'ds' ? '- ' : '## ', dong = v.slice(a, b).split('\n');
        const boDau = dong.some(function (d) { return d.trim(); }) && dong.every(function (d) { return !d.trim() || d.indexOf(dau) === 0; });
        const moi = dong.map(function (d) { return boDau ? d.slice(dau.length) : (d.trim() || dong.length === 1 ? dau + d : d); }).join('\n');
        thayChu(o, a, b, moi, a + moi.length, a + moi.length);
        return;
      }
      // Bấm đúp trên Windows chọn luôn khoảng trắng phía sau
      while (b > a && /\s/.test(v[b - 1])) b--;
      while (a < b && /\s/.test(v[a])) a++;
      const chon = v.slice(a, b);
      if (kieu === 'lk') {
        const ten = chon.replace(/[\[\]\n]/g, ' ') || 'chữ hiện ra';
        const tu = a + ten.length + 3;
        thayChu(o, a, b, '[' + ten + '](https://)', tu, tu + 8);
        return;
      }
      const dau = kieu === 'dam' ? '**' : '*';
      const moi = (chon || (kieu === 'dam' ? 'chữ đậm' : 'chữ nghiêng')).split('\n').map(function (d) { return d.trim() ? dau + d.trim() + dau : d; }).join('\n');
      thayChu(o, a, b, moi, a + dau.length, a + moi.length - dau.length);
    }

    // ----- Việc của từng nút -----

    function doiCho(kd, i, j) {
      const ds = doc1(kd);
      if (j < 0 || j >= ds.length) return false;
      const x = ds[i]; ds[i] = ds[j]; ds[j] = x;
      if (mo[kd] === i) mo[kd] = j; else if (mo[kd] === j) mo[kd] = i;
      cham = new Set();
      return true;
    }

    function xepMon(key, buoc) {
      const ks = monTheoThuTu().map(function (m) { return m.key; });
      const i = ks.indexOf(key), j = i + buoc;
      if (i < 0 || j < 0 || j >= ks.length) return;
      ks[i] = ks[j]; ks[j] = key;
      nhap.luyenTap.thuTu = ks.concat(nhap.luyenTap.thuTu.filter(function (k) { return ks.indexOf(k) < 0; }));
      ve();
      henGhiNhap();
    }

    const VIEC = {
      phan: function (b) { doiPhan(b.getAttribute('data-nd-gt')); },
      mo: function (b, d) {
        const dg = dongCua(d + '.');
        mo[dg.ds] = mo[dg.ds] === dg.i ? null : dg.i;
        ve();
        dungLaiNut('mo', d);
      },
      them: function (b, kd) {
        const c = DS[kd], ds = doc1(kd);
        if (ds.length >= c.max) return;
        let x = c.moi();
        if (c.tienTo) {
          let id;
          do { id = c.tienTo + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); } while (ds.some(function (y) { return y.id === id; }));
          x = Object.assign({ id: id }, x);
        }
        if (c.dau) ds.unshift(x); else ds.push(x);
        const i = c.dau ? 0 : ds.length - 1;
        mo[kd] = i;
        cham = new Set();
        ve();
        henGhiNhap();
        const li = oChinh.querySelector('[data-nd-dong="' + kd + '.' + i + '"]');
        dua(li && li.querySelector('[data-nd-truong]'), true);
      },
      xoa: async function (b, d) {
        const dg = dongCua(d + '.'), c = DS[dg.ds], x = doc1(d);
        if (!(await hoi('Xoá ' + c.mot + ' “' + c.ten(x) + '”?')) || huy) return;
        const ds = doc1(dg.ds), i = ds.indexOf(x);
        if (i < 0) return;
        ds.splice(i, 1);
        if (mo[dg.ds] === i) mo[dg.ds] = null; else if (mo[dg.ds] > i) mo[dg.ds]--;
        cham = new Set();
        ve();
        henGhiNhap();
        dua(Array.prototype.find.call(goc_.querySelectorAll('[data-nd-viec="them"]'), function (n) { return n.getAttribute('data-nd-duong') === dg.ds; }));
      },
      len: function (b, d) { const dg = dongCua(d + '.'); if (doiCho(dg.ds, dg.i, dg.i - 1)) { ve(); henGhiNhap(); dungLaiNut('len', dg.ds + '.' + (dg.i - 1)); } },
      xuong: function (b, d) { const dg = dongCua(d + '.'); if (doiCho(dg.ds, dg.i, dg.i + 1)) { ve(); henGhiNhap(); dungLaiNut('xuong', dg.ds + '.' + (dg.i + 1)); } },
      bat: function (b, d) {
        const moi = !doc1(d);
        if (!moi && d.indexOf('muc.') === 0 && nhap.muc.filter(function (m) { return m.hien; }).length <= 1) {
          baoTin('Phải còn ít nhất một mục hiện cho học sinh.', 'loi');
          return;
        }
        dat1(d, moi);
        gatCongTac(b, moi);
        sauDoi(d);
      },
      batmon: function (b, key) {
        const an = nhap.luyenTap.an, i = an.indexOf(key);
        if (i >= 0) an.splice(i, 1); else an.push(key);
        gatCongTac(b, i >= 0);
        const li = b.closest('.nd-dong');
        if (li) li.classList.toggle('nd-dang-an', i < 0);
        sauDoi('');
      },
      monlen: function (b, key) { xepMon(key, -1); dungLaiNut('monlen', key); },
      monxuong: function (b, key) { xepMon(key, 1); dungLaiNut('monxuong', key); },
      chon: function (b, d) {
        dat1(d, b.getAttribute('data-nd-gt'));
        b.parentNode.querySelectorAll('[data-nd-viec="chon"]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        sauDoi(d);
      },
      chonnhieu: function (b, d) {
        const laKhoi = /\.khoi$/.test(d);
        const g = laKhoi ? Number(b.getAttribute('data-nd-gt')) : b.getAttribute('data-nd-gt');
        const v = doc1(d), co = v.indexOf(g) >= 0;
        const moi = co ? v.filter(function (x) { return x !== g; }) : v.concat([g]);
        dat1(d, laKhoi ? KHOI.filter(function (k) { return moi.indexOf(k) >= 0; }) : moi);
        b.setAttribute('aria-pressed', String(!co));
        sauDoi(d);
      },
      icon: function (b, d) {
        const g = icon(b.getAttribute('data-nd-gt'));
        dat1(d, g);
        const khung = b.closest('.nd-bt');
        khung.querySelectorAll('.nd-bt-o').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        khung.querySelector('.nd-bt-dang').innerHTML = iHtml(g);
        sauDoi(d);
      },
      dinhdang: function (b) { dinhDang(b.closest('.nd-o').querySelector('textarea'), b.getAttribute('data-nd-gt')); },
      luu: luuLai,
      bo: async function () {
        if (!(await hoi('Bỏ mọi thay đổi chưa lưu?')) || huy || dangLuu) return;
        thayBan(banSao(goc));
        oChinh.focus({ preventScroll: true });
      },
      dungnhap: async function () {
        if ((khac() && !(await hoi('Thay nội dung đang sửa bằng bản nháp cũ?'))) || huy || !nhapCu) return;
        const du = nhapCu.du;
        nhapCu = null;
        veDai();
        thayBan(du);
        oChinh.focus({ preventScroll: true });
      },
      bonhap: function () { nhapCu = null; veDai(); ghiNhap(); oChinh.focus({ preventScroll: true }); },
      taive: taiVe,
      chontep: function () { oChinh.querySelector('[data-nd-tep]').click(); },
      quaylai: async function (b) {
        const x = lichSu()[Number(b.getAttribute('data-nd-gt'))];
        if (!x || (khac() && !(await hoi('Thay nội dung đang sửa bằng bản đã chọn?'))) || huy) return;
        thayBan(x.duLieu);
        baoTin('Đã lấy lại bản cũ. Xem lại rồi bấm Lưu và áp dụng.', 'tin');
      },
      macdinh: async function (b) {
        const p = PHAN.find(function (x) { return x.id === b.getAttribute('data-nd-gt'); });
        if (!(await hoi(p ? 'Trả phần “' + p.ten + '” về mặc định?' : 'Trả tất cả nội dung về mặc định?')) || huy) return;
        const moi = p ? nhap : banSao(MAC_DINH);
        if (p) p.khoa.forEach(function (k) { moi[k] = banSao(MAC_DINH[k]); });
        thayBan(moi);
        baoTin('Đã trả về mặc định. Bấm Lưu và áp dụng để đổi trên web.', 'tin');
      }
    };

    function gatCongTac(b, bat) {
      b.setAttribute('aria-checked', String(bat));
      if (!b.classList.contains('nd-cong-tac-dai')) b.querySelector('.nd-gat-chu').textContent = bat ? 'Hiện' : 'Ẩn';
    }

    // ----- Sự kiện -----

    function khiBam(e) {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[data-nd-xem]')) { if (t.closest('a')) e.preventDefault(); return; }
      const b = t.closest('[data-nd-viec]');
      if (!b || b.disabled) return;
      const viec = VIEC[b.getAttribute('data-nd-viec')];
      if (viec) viec(b, b.getAttribute('data-nd-duong') || '');
    }

    function khiGo(e) {
      const o = e.target, d = o && o.getAttribute && o.getAttribute('data-nd-truong');
      if (!d) return;
      // Ngày gõ dở (31/02) trình duyệt trả về rỗng: ghi dấu để còn báo lỗi
      dat1(d, o.type === 'date' && o.validity && o.validity.badInput ? 'sai' : o.value);
      sauDoi(d);
    }

    function khiXong(e) {
      const o = e.target;
      if (!o || !o.getAttribute) return;
      if (o.getAttribute('data-nd-tep')) {
        const tep = o.files && o.files[0];
        if (tep) napTep(tep);
        o.value = '';
        return;
      }
      const d = o.getAttribute('data-nd-truong');
      if (!d) return;
      if (o.getAttribute('data-nd-link')) {
        const s = suaLink(d, o.value);
        if (s !== o.value) o.value = s;
      }
      cham.add(d);
      if (/\.tu$/.test(d)) cham.add(d.replace(/tu$/, 'den'));
      khiGo(e);
    }

    host.addEventListener('click', khiBam);
    host.addEventListener('input', khiGo);
    host.addEventListener('change', khiXong);

    const the = {
      destroy: function () {
        if (huy) return;
        ghiNhap();
        huy = true;
        if (henNhap) clearTimeout(henNhap);
        _vuaDong = { luc: Date.now(), goc: dauBan(goc), nhap: nhap, phan: phan, mo: mo, cham: cham, daThu: daThu, nhapCu: nhapCu };
        host.removeEventListener('click', khiBam);
        host.removeEventListener('input', khiGo);
        host.removeEventListener('change', khiXong);
        if (goc_.parentNode === host) goc_.remove();
        if (_dangMo === the) _dangMo = null;
      },
      coThayDoi: function () { return khac(); }
    };
    _dangMo = the;
    veDai();
    ve();
    return the;
  }

  return {
    MAC_DINH: MAC_DINH,
    gop: gop, dat: dat, lay: lay,
    esc: esc, url: url, icon: icon, vanBan: vanBan,
    thongBao: thongBao, thongBaoHtml: thongBaoHtml, tat: tat,
    moTrinhSua: moTrinhSua
  };
}));
