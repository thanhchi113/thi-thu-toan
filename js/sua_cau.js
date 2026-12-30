/**
 * SuaCau: phần giáo viên sửa, ẩn, thêm câu của kho luyện tập mà không đụng tới tệp trong bank/.
 * Dữ liệu nằm trong cài đặt máy chủ và chỉ ghi phần khác với kho:
 * { v:1, capNhat, an:[mã câu], sua:{ mã câu: {q?, ch?, sa?, sol?, lv?, figs?, dau?, luc} }, them:[câu mới], vt:{ mã câu: '2D1-1-3' } }
 * vt là chỗ của câu bị ẩn, bị sửa trong mục lục, nhờ nó mà không phải tải cả kho để trừ số đếm.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.SuaCau = factory(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const TOI_DA = 700000;
  const HINH_TOI_DA = 60 * 1024;
  const DANG = [['TN', 'Trắc nghiệm'], ['DS', 'Đúng sai'], ['TLN', 'Trả lời ngắn'], ['TL', 'Tự luận']];
  const MUC = [['N', 'Nhận biết'], ['H', 'Thông hiểu'], ['V', 'Vận dụng'], ['C', 'Vận dụng cao']];
  const LOP = [['2', 12], ['1', 11], ['0', 10], ['9', 9], ['8', 8], ['7', 7], ['6', 6]];
  const CHU_CAI = ['A', 'B', 'C', 'D', 'E', 'F'];
  const LA_CAU_KHO = /^cb_[A-Za-z0-9_-]{1,40}$/;
  const LA_CAU_THEM = /^gv[A-Za-z0-9_-]{1,40}$/;
  const LA_CHO = /^\d[A-Z][0-9A-Za-z]-[0-9A-Za-z_]{1,3}-[0-9A-Za-z_]{1,3}$/;
  const LA_SO = /^[-\u2212]?\d+([.,]\d+)?(\/\d+)?$/;
  const HINH_TRONG_BAI = /\\cbfig\{([^{}]+)\}|\[\[FIG:([^\]]+)\]\]/g;

  // ---------- Làm sạch ----------

  function laObj(x) { return Boolean(x) && typeof x === 'object' && !Array.isArray(x); }

  function chu(x, max) {
    if (typeof x === 'number' && isFinite(x)) x = String(x);
    if (typeof x !== 'string') return undefined;
    return x.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, max);
  }

  function so(x) { const n = Number(x); return isFinite(n) && n > 0 ? Math.floor(n) : 0; }

  /** Link hình được phép dùng, sai thì trả '' */
  function linkHinh(u) {
    const s = typeof u === 'string' ? u.trim() : '';
    if (/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s)) return s.length <= 120000 ? s : '';
    if (/^https:\/\/[^\s"'<>\\`]+$/i.test(s)) return s.length <= 2000 ? s : '';
    if (/^bank\/[A-Za-z0-9_./-]+$/.test(s) && s.indexOf('..') < 0) return s.length <= 300 ? s : '';
    return '';
  }

  function sachHinh(f) {
    if (!laObj(f)) return undefined;
    const r = {};
    Object.keys(f).slice(0, 20).forEach(function (k) {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(k)) return;
      const v = f[k];
      const url = linkHinh(laObj(v) ? v.url : v);
      if (!url) return;
      r[k] = { url: url };
      const w = so(laObj(v) && v.w), h = so(laObj(v) && v.h);
      if (w && h && w < 10000 && h < 10000) { r[k].w = w; r[k].h = h; }
    });
    return Object.keys(r).length ? r : undefined;
  }

  function sachPhuongAn(ch) {
    if (!Array.isArray(ch) || !ch.length) return undefined;
    return ch.slice(0, 6).map(function (c) {
      return laObj(c) ? { text: chu(c.text, 8000) || '', ok: c.ok === true || c.isTrue === true || c.ok === 1 } : { text: '', ok: false };
    });
  }

  function sachBanSua(p) {
    if (!laObj(p)) return null;
    const r = {};
    const q = chu(p.q, 30000), ch = sachPhuongAn(p.ch), sa = chu(p.sa, 200), sol = chu(p.sol, 30000);
    if (q && q.trim()) r.q = q;
    if (ch) r.ch = ch;
    if (sa !== undefined) r.sa = sa.trim();
    if (sol !== undefined) r.sol = sol;
    if (MUC.some(function (m) { return m[0] === p.lv; })) r.lv = p.lv;
    if (!Object.keys(r).length) return null;
    const figs = sachHinh(p.figs), dau = chu(p.dau, 24);
    if (figs) r.figs = figs;
    if (dau) r.dau = dau;
    r.luc = so(p.luc);
    return r;
  }

  /** 26, 2026 hay '2026-2027' đều về 26, đúng kiểu của mục lục kho */
  function sachNam(n) {
    let y = parseInt(String(n == null ? '' : n).slice(0, 4), 10);
    if (y >= 2000) y -= 2000;
    return y >= 10 && y <= 40 ? y : 0;
  }

  function sachCauThem(t) {
    if (!laObj(t) || !LA_CAU_THEM.test(t.id)) return null;
    const g = { 12: '2', 11: '1', 10: '0' }[t.g] || String(t.g);
    const s = String(t.s), c = String(t.c);
    const ls = t.ls == null || t.ls === '' ? '_' : String(t.ls), tp = t.tp == null || t.tp === '' ? '_' : String(t.tp);
    const q = chu(t.q, 30000);
    if (!LA_CHO.test(g + s + c + '-' + ls + '-' + tp) || !q || !q.trim()) return null;
    if (!DANG.some(function (d) { return d[0] === t.t; })) return null;
    const r = { id: t.id, g: g, s: s, c: c, ls: ls, tp: tp, lv: MUC.some(function (m) { return m[0] === t.lv; }) ? t.lv : 'N', t: t.t, q: q };
    if (t.t === 'TN' || t.t === 'DS') r.ch = sachPhuongAn(t.ch) || [];
    else r.sa = (chu(t.sa, 200) || '').trim();
    r.sol = chu(t.sol, 30000) || '';
    const nam = sachNam(t.nam), figs = sachHinh(t.figs);
    if (nam) r.nam = nam;
    if (figs) r.figs = figs;
    r.luc = so(t.luc);
    return r;
  }

  function trong() { return { v: 1, capNhat: 0, an: [], sua: {}, them: [], vt: {} }; }

  /** Dữ liệu bất kì → dữ liệu dùng được. Không ném lỗi, không giữ tham chiếu tới dữ liệu vào. */
  function gop(d) {
    try {
      const r = trong();
      if (!laObj(d)) return r;
      r.capNhat = so(d.capNhat);
      const an = new Set();
      (Array.isArray(d.an) ? d.an : []).forEach(function (id) {
        if (typeof id === 'string' && (LA_CAU_KHO.test(id) || LA_CAU_THEM.test(id))) an.add(id);
      });
      r.an = Array.from(an);
      if (laObj(d.sua)) Object.keys(d.sua).forEach(function (id) {
        const b = LA_CAU_KHO.test(id) ? sachBanSua(d.sua[id]) : null;
        if (b) r.sua[id] = b;
      });
      const co = new Set();
      (Array.isArray(d.them) ? d.them : []).forEach(function (t) {
        const c = sachCauThem(t);
        if (c && !co.has(c.id)) { co.add(c.id); r.them.push(c); }
      });
      if (laObj(d.vt)) Object.keys(d.vt).forEach(function (id) {
        if ((an.has(id) || r.sua[id]) && LA_CAU_KHO.test(id) && LA_CHO.test(d.vt[id])) r.vt[id] = String(d.vt[id]);
      });
      return r;
    } catch (_) { return trong(); }
  }

  function dungLuong(d) {
    let s = '';
    try { s = JSON.stringify(d) || ''; } catch (_) { return 0; }
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }

  // ---------- Dữ liệu đang dùng ----------

  let _dl = trong();
  let _phien = 0;

  /** Nhận dữ liệu mới. Dữ liệu y như cũ thì phiên không đổi, màn hình khỏi phải tính lại. */
  function dat(d) {
    const moi = gop(d);
    if (JSON.stringify(moi) !== JSON.stringify(_dl)) { _dl = moi; _phien++; }
    return lay();
  }
  function lay() { return JSON.parse(JSON.stringify(_dl)); }
  /** Chỉ để đọc nhanh, không được sửa */
  function xem() { return _dl; }
  function phien() { return _phien; }
  function rong() { return !_dl.an.length && !_dl.them.length && !Object.keys(_dl.sua).length; }

  // ---------- Áp lên câu hỏi ----------

  function gonDapSo(sa) {
    return String(sa == null ? '' : sa).replace(/\$/g, '').replace(/\{,\}/g, ',').replace(/\\,/g, '').trim();
  }

  /** Cùng quy tắc với PracticeView.canGrade */
  function chamDuoc(t, ch, sa) {
    const l = Array.isArray(ch) ? ch : [];
    if (t === 'TN') return l.length === 4 && l.filter(function (c) { return c.ok; }).length === 1;
    if (t === 'DS') return l.length === 4;
    return t === 'TLN' && LA_SO.test(gonDapSo(sa));
  }

  function chep(ch) { return ch.map(function (c) { return { text: c.text, ok: Boolean(c.ok) }; }); }

  /** Phần nằm trong mục lục chương: mức độ, có hình, máy chấm được hay không */
  function apMuc(q, b) {
    if (b.lv && b.lv !== q.lv) {
      if (q.id6 && q.id6[3] === q.lv) q.id6 = q.id6.slice(0, 3) + b.lv + q.id6.slice(4);
      q.lv = b.lv;
    }
    if (b.figs) q.hasTikz = true;
    const coPA = q.t === 'TN' || q.t === 'DS';
    if (q.gr != null && (coPA ? b.ch : b.sa !== undefined)) q.gr = chamDuoc(q.t, b.ch, b.sa) ? 1 : 0;
    return q;
  }

  /** Ghi bản sửa lên một câu đã có nội dung */
  function apDung(q, b) {
    apMuc(q, b);
    if (b.ch && (q.t === 'TN' || q.t === 'DS')) q.ch = chep(b.ch);
    if (b.sa !== undefined) q.sa = b.sa;
    if (b.sol !== undefined) q.sol = b.sol;
    if (b.figs) q.figs = Object.assign({}, q.figs, b.figs);
    if (b.q) q.q = b.q;
    return q;
  }

  function dungCau(t) {
    const q = {
      id: t.id, id6: t.g + t.s + t.c + t.lv + t.ls + (t.tp === '_' ? '' : '-' + t.tp),
      g: t.g, s: t.s, c: t.c, ls: t.ls, tp: t.tp, lv: t.lv, t: t.t, gr: chamDuoc(t.t, t.ch, t.sa) ? 1 : 0,
      hasTikz: Boolean(t.figs), y: t.nam || 0,
      ch: chep(t.ch || []), sa: t.sa || '', sol: t.sol || '', figs: Object.assign({}, t.figs), q: t.q
    };
    Object.defineProperty(q, '_them', { value: true });
    return q;
  }

  /** Dấu ngắn của nội dung, để biết bản gốc trong kho đã đổi từ sau lần sửa */
  function dauCua(q) {
    const s = [q.q, q.sa || '', q.sol || ''].concat((q.ch || []).map(function (c) { return (c.ok ? '1' : '0') + c.text; })).join('\u0001');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  // ---------- Kiểm tra và so với bản gốc ----------

  function hinhTrong(nd) {
    const ds = new Set();
    [nd.q, nd.sol].concat((nd.ch || []).map(function (c) { return c.text; })).forEach(function (s) {
      String(s || '').replace(HINH_TRONG_BAI, function (_, a, b) { ds.add(a || b); return ''; });
    });
    return ds;
  }

  /** Ô nhập tự đổi kiểu xuống dòng, chỗ khác nhau đó không tính là sửa */
  function chuan(s) { return String(s == null ? '' : s).replace(/\r\n?/g, '\n'); }

  function giongPA(a, b) {
    a = a || []; b = b || [];
    return a.length === b.length && a.every(function (c, i) { return chuan(c.text) === chuan(b[i].text) && Boolean(c.ok) === Boolean(b[i].ok); });
  }

  /** Bốn ô luôn hiện, nên phương án trống ở cuối mà bản gốc cũng không có thì bỏ */
  function boPATrong(ch, goc) {
    const giu = goc ? (goc.ch || []).length : 0;
    const r = ch.slice();
    if (goc) while (r.length > giu && !r[r.length - 1].text.trim()) r.pop();
    return r;
  }

  /**
   * Lỗi theo từng ô: {q, ch0…ch5, dapAn, sa, hinh, noi}. Không lỗi thì trả {}.
   * goc: bản gốc; chỗ nào bản gốc vốn đã thiếu mà giáo viên không đụng tới thì không bắt sửa.
   */
  function kiemTra(nd, goc) {
    const loi = {};
    if (!String(nd.q || '').trim()) loi.q = 'Chưa có đề bài.';
    if (nd.t === 'TN' || nd.t === 'DS') {
      const ch = boPATrong(nd.ch || [], goc);
      if (!goc || !giongPA(ch, goc.ch)) {
        const day = ch.concat([0, 1, 2, 3].slice(ch.length).map(function () { return { text: '', ok: null }; }));
        day.forEach(function (c, i) {
          if (!String(c.text || '').trim()) loi['ch' + i] = nd.t === 'TN' ? 'Chưa có phương án ' + CHU_CAI[i] + '.' : 'Chưa có ý ' + CHU_CAI[i].toLowerCase() + '.';
          else if (nd.t === 'DS' && typeof c.ok !== 'boolean') loi['ch' + i] = 'Chọn Đúng hoặc Sai cho ý này.';
        });
        const dung = day.filter(function (c) { return c.ok; }).length;
        if (nd.t === 'TN' && dung !== 1) loi.dapAn = dung ? 'Chỉ chọn một đáp án đúng.' : 'Chưa chọn đáp án đúng.';
      }
    }
    if (nd.t === 'TLN' && !(goc && String(nd.sa || '').trim() === String(goc.sa || '').trim())) {
      if (!String(nd.sa || '').trim()) loi.sa = 'Chưa có đáp án.';
      else if (!LA_SO.test(gonDapSo(nd.sa))) loi.sa = 'Đáp án phải là một số, ví dụ 12 hoặc -2,5.';
    }
    const cu = goc ? hinhTrong(goc) : new Set();
    const lac = Array.from(hinhTrong(nd)).filter(function (k) { return !(nd.figs && nd.figs[k]) && !(goc && goc.figs && goc.figs[k]) && !cu.has(k); });
    if (lac.length) loi.hinh = 'Không có hình mang mã ' + lac.join(', ') + '. Chèn lại hình hoặc xoá \\cbfig{...} trong bài.';
    if (nd.noi === null) loi.noi = 'Chưa chọn nơi đặt câu.';
    return loi;
  }

  function hinhDung(nd, goc) {
    const co = hinhTrong(nd), r = {};
    Object.keys(nd.figs || {}).forEach(function (k) { if (co.has(k) && !(goc && goc.figs && goc.figs[k])) r[k] = nd.figs[k]; });
    return Object.keys(r).length ? r : undefined;
  }

  /** Chỉ giữ phần khác bản gốc; giống hệt thì trả null */
  function soSanh(goc, nd) {
    const b = {};
    if (chuan(nd.q) !== chuan(goc.q)) b.q = nd.q;
    if (goc.t === 'TN' || goc.t === 'DS') {
      const ch = boPATrong(nd.ch || [], goc).map(function (c) { return { text: c.text, ok: Boolean(c.ok) }; });
      if (!giongPA(ch, goc.ch)) b.ch = ch;
    } else if (String(nd.sa || '').trim() !== String(goc.sa || '').trim()) b.sa = String(nd.sa || '').trim();
    if (chuan(nd.sol) !== chuan(goc.sol)) b.sol = nd.sol || '';
    if (nd.lv && nd.lv !== goc.lv) b.lv = nd.lv;
    if (!Object.keys(b).length) return null;
    const figs = hinhDung(nd, goc);
    if (figs) b.figs = figs;
    b.dau = dauCua(goc);
    b.luc = Date.now();
    return b;
  }

  function maMoi() {
    return 'gv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  // ---------- Hình ----------

  function moAnh(url) {
    return new Promise(function (ok, hong) {
      const img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = function () { hong(new Error('Không mở được hình này.')); };
      img.src = url;
    });
  }

  /** Thu nhỏ hình từ máy cho vừa 60 KB */
  async function nenHinh(file) {
    if (!/^image\/(?:png|jpeg|webp)$/.test(file.type)) throw new Error('Chỉ nhận hình PNG, JPG hoặc WEBP.');
    const tam = URL.createObjectURL(file);
    try {
      const img = await moAnh(tam);
      let ti = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
      for (let lan = 0; lan < 8; lan++, ti *= 0.75) {
        const cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.naturalWidth * ti));
        cv.height = Math.max(1, Math.round(img.naturalHeight * ti));
        const nen = cv.getContext('2d');
        nen.fillStyle = '#ffffff';
        nen.fillRect(0, 0, cv.width, cv.height);
        nen.drawImage(img, 0, 0, cv.width, cv.height);
        for (let c = 0.86; c > 0.4; c -= 0.15) {
          let u = cv.toDataURL('image/webp', c);
          if (u.slice(0, 15) !== 'data:image/webp') u = cv.toDataURL('image/jpeg', c); // Safari cũ không ghi được webp
          if (u.length <= HINH_TOI_DA) return { url: u, w: cv.width, h: cv.height };
        }
      }
      throw new Error('Hình quá nặng, hãy cắt bớt rồi thử lại.');
    } finally { URL.revokeObjectURL(tam); }
  }

  // ---------- Hộp sửa câu ----------

  let _hop = null;
  function dangMo() { return Boolean(_hop); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function luaChon(ds, chon) {
    return ds.map(function (x) { return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(chon) ? ' selected' : '') + '>' + esc(x[1]) + '</option>'; }).join('');
  }

  /**
   * h.cau: câu đang sửa (đã có nội dung), để trống khi thêm. h.goc: bản gốc trong kho, null nếu là câu của giáo viên.
   * h.hinhMoi: hình giáo viên đã chèn. h.mon: các môn kèm mục lục, h.xep: hàm xếp mục, h.noi: {mon, g, key, ls, tp} (khi thêm).
   * h.luu(kq) → {ok, error}; h.hoi(chữ) → true/false; h.dong(daLuu).
   */
  function moHop(h) {
    if (_hop || typeof document === 'undefined') return _hop;
    const MR = root.MathRenderer;
    const goc = h.goc || null;
    const them = !h.cau;
    const cau = h.cau || { t: 'TN', lv: 'N', q: '', ch: [], sa: '', sol: '' };
    const noi = Object.assign({}, h.noi);
    const figs = Object.assign({}, h.hinhMoi);
    let t = cau.t, ch = [], dangLuu = false, dangHoi = false, hen = 0, htmlCu = '';

    function datPA(ds) {
      ch = (ds || []).slice(0, 6).map(function (c) { return { text: c.text, ok: Boolean(c.ok) }; });
      while (ch.length < 4) ch.push({ text: '', ok: t === 'DS' ? null : false });
    }
    datPA(cau.ch);

    const nen = document.createElement('div');
    nen.className = 'sc-nen';
    nen.id = 'suaCauHop';
    const o = function (ten, nhan, html, ghi) {
      return '<div class="sc-o" data-sc-o="' + ten + '"><label for="sc_' + ten + '">' + nhan + (ghi ? ' <small>' + ghi + '</small>' : '') + '</label>' + html + '<p class="sc-loi-o" id="scLoi_' + ten + '" hidden></p></div>';
    };
    const namNay = new Date().getFullYear() - 2000;
    const nam = [['0', 'Không ghi']];
    for (let y = namNay + 1; y >= namNay - 10; y--) nam.push([y, '20' + y + '–20' + (y + 1)]);
    nen.innerHTML =
      '<div class="sc-hop" role="dialog" aria-modal="true" aria-labelledby="scTieuDe" tabindex="-1">' +
        '<div class="sc-dau"><div><h3 id="scTieuDe">' + (them ? 'Thêm câu' : 'Sửa câu') + '</h3>' + (h.duong ? '<p>' + esc(h.duong) + '</p>' : '') + '</div>' +
          '<button type="button" class="sc-nut" data-sc="dong" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button></div>' +
        '<div class="sc-chuyen" role="group" aria-label="Phần đang xem"><button type="button" class="sc-nut is-active" data-sc="soan" aria-pressed="true">Soạn</button><button type="button" class="sc-nut" data-sc="xem" aria-pressed="false">Xem trước</button></div>' +
        '<div class="sc-than"><form class="sc-form" novalidate>' +
          (them ? '<fieldset class="sc-hang" data-sc-o="noi"><legend>Nơi đặt</legend>' +
            [['mon', 'Môn'], ['g', 'Lớp'], ['key', 'Chương'], ['ls', 'Bài'], ['tp', 'Dạng']].map(function (x) { return '<label>' + x[1] + '<select data-sc-noi="' + x[0] + '"></select></label>'; }).join('') +
            '<p class="sc-loi-o" id="scLoi_noi" hidden></p></fieldset>' : '') +
          '<div class="sc-hang">' +
            (them ? '<label>Dạng câu<select data-sc-dang>' + luaChon(DANG, t) + '</select></label>' : '') +
            '<label>Mức độ<select data-sc-muc>' + luaChon(MUC, cau.lv) + '</select></label>' +
            (them ? '<label>Năm học<select data-sc-nam>' + luaChon(nam, 0) + '</select></label>' : '') +
          '</div>' +
          (cau.p ? '<p class="sc-ghi">Câu này có bài đọc chung. Bài đọc được giữ nguyên, xem ở phần xem trước.</p>' : '') +
          o('q', 'Đề bài', '<textarea id="sc_q" rows="5" data-sc-chu></textarea>') +
          '<p class="sc-ghi">Công thức đặt giữa hai dấu $, ví dụ <code>$x^2+1$</code>, <code>$\\dfrac{a}{b}$</code>, <code>$\\sqrt{3}$</code>. Xuống dòng: <code>\\\\</code></p>' +
          '<div data-sc-dapan></div>' +
          o('sol', 'Lời giải', '<textarea id="sc_sol" rows="5" data-sc-chu></textarea>') +
          '<div class="sc-o" data-sc-o="hinh"><span class="sc-ten">Hình</span><div class="sc-ds-hinh" data-sc-hinh></div>' +
            '<div class="sc-them-hinh"><button type="button" class="sc-nut" data-sc="chon-tep"><i class="fa-solid fa-image"></i> Chọn từ máy</button>' +
              '<input type="file" accept="image/png,image/jpeg,image/webp" data-sc-tep hidden />' +
              '<input type="url" data-sc-link aria-label="Link hình" placeholder="Hoặc dán link https://..." /><button type="button" class="sc-nut" data-sc="chen-link">Chèn</button></div>' +
            '<p class="sc-ghi">Hình được đặt vào chỗ con trỏ đang đứng trong đề bài, phương án hoặc lời giải.</p>' +
            '<p class="sc-loi-o" id="scLoi_hinh" role="alert" hidden></p></div>' +
        '</form><section class="sc-xem" aria-label="Xem trước"><h4>Xem trước</h4><div data-sc-xem></div><p class="sc-loi-o" data-sc-loi-ct hidden></p></section></div>' +
        '<div class="sc-chan"><p class="sc-loi" role="alert" data-sc-loi></p>' +
          '<button type="button" class="sc-nut" data-sc="dong">Huỷ</button>' +
          (them ? '<button type="button" class="sc-nut" data-sc="luu-tiep">Lưu, thêm câu nữa</button>' : '') +
          '<button type="button" class="sc-nut is-chinh" data-sc="luu">Lưu</button></div>' +
      '</div>';
    const $ = function (s) { return nen.querySelector(s); };
    const hop = $('.sc-hop'), form = $('.sc-form');
    $('#sc_q').value = cau.q || '';
    $('#sc_sol').value = cau.sol || '';
    let oCuoi = $('#sc_q'), saGiu = cau.sa || '';

    // Nơi đặt: đổi mục trên thì mục dưới về lựa chọn đầu
    function veNoi() {
      if (!them) return;
      const giu = function (ten, ds) {
        if (!ds.some(function (x) { return String(x[0]) === String(noi[ten]); })) noi[ten] = ds.length ? ds[0][0] : '';
        const el = $('[data-sc-noi="' + ten + '"]');
        el.innerHTML = luaChon(ds, noi[ten]);
        el.disabled = !ds.length;
      };
      const con = function (nut) { return nut ? h.xep(nut).map(function (k) { return [k, nut[k].label || k]; }) : []; };
      giu('mon', h.mon.map(function (m) { return [m.key, m.label]; }));
      const cay = (h.mon.find(function (m) { return m.key === noi.mon; }) || { tree: {} }).tree;
      giu('g', LOP.filter(function (l) { return cay[l[0]]; }).map(function (l) { return [l[0], 'Lớp ' + l[1]]; }));
      const cacChuong = {};
      let ds = [];
      const phan = (cay[noi.g] || {}).subjects || {};
      h.xep(phan).forEach(function (s) { Object.assign(cacChuong, phan[s].chapters); ds = ds.concat(con(phan[s].chapters)); });
      giu('key', ds);
      const bai = (cacChuong[noi.key] || {}).lessons;
      giu('ls', con(bai));
      const dang = con(((bai || {})[noi.ls] || {}).topics);
      giu('tp', dang.some(function (x) { return x[0] === '_'; }) ? dang : dang.concat([['_', 'Chưa xếp dạng']]));
    }

    function veDapAn() {
      const box = $('[data-sc-dapan]');
      if (t === 'TLN' || t === 'TL') {
        box.innerHTML = t === 'TLN' ? o('sa', 'Đáp án', '<input id="sc_sa" type="text" autocomplete="off" />', 'một số, ví dụ 12 hoặc -2,5')
          : o('sa', 'Đáp số', '<input id="sc_sa" type="text" autocomplete="off" />', 'không bắt buộc');
        $('#sc_sa').value = saGiu;
        return;
      }
      box.innerHTML = '<fieldset class="sc-cac-pa" data-sc-o="dapAn"><legend>' + (t === 'TN' ? 'Phương án <small>bấm vào chữ cái của đáp án đúng</small>' : 'Các ý <small>chọn Đúng hoặc Sai cho từng ý</small>') + '</legend>' +
        ch.map(function (c, i) {
          const ten = t === 'TN' ? CHU_CAI[i] : CHU_CAI[i].toLowerCase();
          const nut = t === 'TN'
            ? '<button type="button" class="sc-nut sc-chu" aria-pressed="' + Boolean(c.ok) + '" aria-label="' + ten + ' là đáp án đúng" data-sc-dung="' + i + '">' + ten + '</button>'
            : '<span class="sc-chu-y">' + ten + ')</span>';
          const ds = t !== 'DS' ? '' : '<span class="sc-ds" role="group" aria-label="Ý ' + ten + '">' + [[true, 'Đúng'], [false, 'Sai']].map(function (x) {
            return '<button type="button" class="sc-nut" aria-pressed="' + (c.ok === x[0]) + '" data-sc-y="' + i + '" data-v="' + x[0] + '">' + x[1] + '</button>';
          }).join('') + '</span>';
          return '<div class="sc-pa" data-sc-o="ch' + i + '">' + nut + '<textarea rows="1" data-sc-chu data-sc-ch="' + i + '" aria-label="' + (t === 'TN' ? 'Phương án ' : 'Ý ') + ten + '"></textarea>' + ds + '<p class="sc-loi-o" id="scLoi_ch' + i + '" hidden></p></div>';
        }).join('') + '<p class="sc-loi-o" id="scLoi_dapAn" hidden></p></fieldset>';
      box.querySelectorAll('[data-sc-ch]').forEach(function (el, i) { el.value = ch[i].text; });
    }

    /** Nội dung đang có trên màn hình */
    function doc() {
      const nd = { t: t, lv: $('[data-sc-muc]').value, q: $('#sc_q').value, sol: $('#sc_sol').value, figs: figs };
      if (t === 'TN' || t === 'DS') nd.ch = ch.map(function (c) { return { text: c.text, ok: c.ok }; });
      else nd.sa = $('#sc_sa').value;
      if (them) {
        nd.noi = noi.key && noi.ls ? { g: noi.key[0], s: noi.key[1], c: noi.key[2], ls: noi.ls, tp: noi.tp || '_' } : null;
        nd.nam = Number($('[data-sc-nam]').value) || 0;
      }
      return nd;
    }

    function moiHinh() { return Object.assign({}, goc ? goc.figs : null, figs); }

    function veHinh() {
      const co = hinhTrong(doc()), ds = moiHinh();
      $('[data-sc-hinh]').innerHTML = Object.keys(ds).map(function (k) {
        const f = ds[k], url = typeof f === 'string' ? f : f.url;
        return '<div class="sc-hinh"><img src="' + esc(url) + '" alt="Hình ' + esc(k) + '" /><button type="button" class="sc-nut" data-sc-' + (co.has(k) ? 'bo' : 'chen') + '="' + esc(k) + '">' + (co.has(k) ? 'Bỏ hình' : 'Chèn') + '</button></div>';
      }).join('');
    }

    function xemTruoc() {
      const nd = doc();
      const html = MR.renderQuestionCardHtml({
        id: 'xem-truoc', id6: '', t: t, lv: nd.lv, q: nd.q || ' ', p: cau.p, sa: nd.sa, sol: nd.sol, figs: moiHinh(),
        ch: (nd.ch || []).map(function (c) { return { text: c.text, ok: Boolean(c.ok) }; })
      }, { index: h.so || 1, showSolution: true, footHtml: '', topicLabel: ' ', figBaseUrl: h.figBaseUrl, hasPdf: false });
      if (html === htmlCu) return;
      htmlCu = html;
      const box = $('[data-sc-xem]');
      box.innerHTML = html;
      MR.renderMathInElementSafe(box);
      const sai = box.querySelectorAll('.mst-math[data-ok="0"]').length;
      const bao = $('[data-sc-loi-ct]');
      bao.hidden = !sai;
      bao.textContent = sai ? 'Có ' + sai + ' công thức viết chưa đúng nên chưa hiện được.' : '';
    }

    function doi() {
      clearTimeout(hen);
      hen = setTimeout(function () { if (_hop === ban) { xemTruoc(); veHinh(); } }, 140);
    }

    function baoLoi(ten, noiDung) {
      const box = $('[data-sc-o="' + ten + '"]'), p = $('#scLoi_' + ten);
      if (!box || !p) return;
      p.textContent = noiDung || '';
      p.hidden = !noiDung;
      box.classList.toggle('is-loi', Boolean(noiDung));
      const inp = ten === 'dapAn' || ten === 'hinh' ? null : box.querySelector('textarea, input, select');
      if (!inp) return;
      if (noiDung) { inp.setAttribute('aria-invalid', 'true'); inp.setAttribute('aria-describedby', p.id); } else { inp.removeAttribute('aria-invalid'); inp.removeAttribute('aria-describedby'); }
    }

    function hienLoi(loi) {
      nen.querySelectorAll('[data-sc-o]').forEach(function (b) { const k = b.getAttribute('data-sc-o'); baoLoi(k, loi[k]); });
      const dau = Object.keys(loi)[0];
      $('[data-sc-loi]').textContent = dau ? 'Chưa lưu được: ' + loi[dau] : '';
      if (!dau) return true;
      phan('soan');
      const box = $('[data-sc-o="' + dau + '"]');
      const el = box && box.querySelector('textarea, input:not([hidden]), select, button');
      if (el) el.focus();
      return false;
    }

    function phan(ten) {
      hop.classList.toggle('is-xem', ten === 'xem');
      nen.querySelectorAll('.sc-chuyen [data-sc]').forEach(function (b) {
        const on = b.getAttribute('data-sc') === ten;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on);
      });
    }

    function chenChu(chuoi) {
      const el = nen.contains(oCuoi) ? oCuoi : $('#sc_q');
      const a = el.selectionStart == null ? el.value.length : el.selectionStart, b = el.selectionEnd == null ? a : el.selectionEnd;
      el.value = el.value.slice(0, a) + chuoi + el.value.slice(b);
      el.selectionStart = el.selectionEnd = a + chuoi.length;
      if (el.hasAttribute('data-sc-ch')) ch[el.getAttribute('data-sc-ch')].text = el.value;
    }

    function themHinh(f) {
      const k = 'gv' + Math.random().toString(36).slice(2, 10);
      figs[k] = f;
      chenChu('\n\\cbfig{' + k + '}\n');
      baoLoi('hinh', '');
      xemTruoc();
      veHinh();
    }

    function boHinh(k) {
      const bo = function (s) { return s.replace(HINH_TRONG_BAI, function (m, a, b) { return (a || b) === k ? '' : m; }); };
      $('#sc_q').value = bo($('#sc_q').value);
      $('#sc_sol').value = bo($('#sc_sol').value);
      ch.forEach(function (c, i) {
        c.text = bo(c.text);
        const el = $('[data-sc-ch="' + i + '"]');
        if (el) el.value = c.text;
      });
      baoLoi('hinh', '');
      xemTruoc();
      veHinh();
    }

    function chup() { const nd = doc(); delete nd.figs; return JSON.stringify(nd); }
    let luocDau = '';
    function dangDo() { return chup() !== luocDau; }

    async function thoat() {
      if (dangLuu || dangHoi) return;
      if (dangDo()) {
        dangHoi = true;
        let ok = false;
        try { ok = await h.hoi('Những gì đang gõ chưa được lưu. Đóng và bỏ đi?'); } catch (_) { /* coi như chưa đồng ý */ }
        dangHoi = false;
        if (!ok) { if (_hop === ban) hop.focus(); return; }
      }
      goBo(false);
    }

    function goBo(daLuu) {
      if (_hop !== ban) return;
      _hop = null;
      clearTimeout(hen);
      document.removeEventListener('keydown', phim, true);
      root.removeEventListener('beforeunload', roiTrang);
      document.documentElement.classList.remove('sc-khoa');
      nen.remove();
      if (h.dong) h.dong(daLuu);
    }

    async function luu(tiep) {
      if (dangLuu) return;
      const nd = doc();
      if (!hienLoi(kiemTra(nd, goc))) return;
      let kq;
      if (goc) kq = soSanh(goc, nd);
      else {
        kq = { lv: nd.lv, t: t, q: nd.q, sol: nd.sol, figs: hinhDung(nd, null) };
        if (nd.ch) kq.ch = nd.ch.map(function (c) { return { text: c.text, ok: Boolean(c.ok) }; });
        else kq.sa = nd.sa.trim();
        if (them) Object.assign(kq, nd.noi, nd.nam ? { nam: nd.nam } : null);
      }
      const nut = $('[data-sc="luu"]');
      dangLuu = true;
      hop.setAttribute('aria-busy', 'true');
      form.inert = true;
      nut.textContent = 'Đang lưu...';
      nen.querySelectorAll('.sc-chan button, .sc-dau button').forEach(function (b) { b.disabled = true; });
      let r = null;
      try { r = await h.luu(kq); } catch (e) { r = { ok: false, error: e && e.message }; }
      dangLuu = false;
      if (_hop !== ban) return;
      hop.removeAttribute('aria-busy');
      form.inert = false;
      nut.textContent = 'Lưu';
      nen.querySelectorAll('.sc-chan button, .sc-dau button').forEach(function (b) { b.disabled = false; });
      if (!r || !r.ok) {
        $('[data-sc-loi]').textContent = ((r && typeof r.error === 'string' && r.error) || 'Chưa lưu được. Kiểm tra mạng rồi thử lại.') + ' Nội dung đang gõ vẫn còn nguyên.';
        nut.focus();
        return;
      }
      if (!tiep) { goBo(true); return; }
      $('#sc_q').value = '';
      $('#sc_sol').value = '';
      saGiu = '';
      Object.keys(figs).forEach(function (k) { delete figs[k]; });
      datPA([]);
      veDapAn();
      veHinh();
      xemTruoc();
      luocDau = chup();
      $('[data-sc-loi]').textContent = '';
      phan('soan');
      $('#sc_q').focus();
    }

    const viec = {
      dong: thoat,
      luu: function () { luu(false); },
      'luu-tiep': function () { luu(true); },
      soan: function () { phan('soan'); },
      xem: function () { xemTruoc(); phan('xem'); },
      'chon-tep': function () { $('[data-sc-tep]').click(); },
      'chen-link': async function () {
        const inp = $('[data-sc-link]'), url = inp.value.trim();
        if (!/^https:\/\//i.test(url) || !linkHinh(url)) { baoLoi('hinh', 'Link hình phải bắt đầu bằng https://'); return; }
        try {
          const img = await moAnh(url);
          if (_hop !== ban) return;
          inp.value = '';
          themHinh({ url: url, w: img.naturalWidth, h: img.naturalHeight });
        } catch (_) { baoLoi('hinh', 'Không mở được hình từ link này.'); }
      }
    };

    nen.addEventListener('click', function (ev) {
      const at = function (ten) { return ev.target.closest('[' + ten + ']'); };
      let el;
      if ((el = at('data-sc'))) { viec[el.getAttribute('data-sc')](); return; }
      if ((el = at('data-sc-dung'))) {
        const i = Number(el.getAttribute('data-sc-dung'));
        ch.forEach(function (c, j) { c.ok = j === i; });
        nen.querySelectorAll('[data-sc-dung]').forEach(function (b, j) { b.setAttribute('aria-pressed', j === i); });
        baoLoi('dapAn', '');
        doi();
        return;
      }
      if ((el = at('data-sc-y'))) {
        const i = Number(el.getAttribute('data-sc-y'));
        ch[i].ok = el.getAttribute('data-v') === 'true';
        el.parentNode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b === el); });
        baoLoi('ch' + i, '');
        doi();
        return;
      }
      if ((el = at('data-sc-bo'))) { boHinh(el.getAttribute('data-sc-bo')); return; }
      if ((el = at('data-sc-chen'))) { chenChu('\n\\cbfig{' + el.getAttribute('data-sc-chen') + '}\n'); xemTruoc(); veHinh(); }
    });
    nen.addEventListener('focusin', function (ev) { if (ev.target.hasAttribute('data-sc-chu')) oCuoi = ev.target; });
    nen.addEventListener('input', function (ev) {
      const el = ev.target;
      if (el.hasAttribute('data-sc-link') || el.hasAttribute('data-sc-tep')) return;
      if (el.hasAttribute('data-sc-ch')) ch[el.getAttribute('data-sc-ch')].text = el.value;
      if (el.id === 'sc_sa') saGiu = el.value;
      const box = el.closest('[data-sc-o]');
      if (box) baoLoi(box.getAttribute('data-sc-o'), '');
      doi();
    });
    // Trang chính thay hộp chọn của trình duyệt bằng menu riêng, chỉ báo bằng sự kiện change
    nen.addEventListener('change', async function (ev) {
      const el = ev.target;
      if (el.hasAttribute('data-sc-noi')) { noi[el.getAttribute('data-sc-noi')] = el.value; veNoi(); baoLoi('noi', ''); return; }
      if (el.hasAttribute('data-sc-dang')) {
        const cu = t;
        t = el.value;
        if (t === 'DS' && cu !== 'DS') ch.forEach(function (c) { if (!c.ok) c.ok = null; });
        if (t === 'TN') { let co = false; ch.forEach(function (c) { c.ok = !co && c.ok === true; co = co || c.ok; }); }
        veDapAn();
        doi();
        return;
      }
      if (el.hasAttribute('data-sc-tep')) {
        const f = el.files && el.files[0];
        el.value = '';
        if (!f) return;
        baoLoi('hinh', '');
        try { const r = await nenHinh(f); if (_hop === ban) themHinh(r); } catch (e) { if (_hop === ban) baoLoi('hinh', e.message); }
        return;
      }
      doi();
    });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); });

    function phim(ev) {
      // Hộp hỏi, menu chọn hay hình phóng to của trang đang nằm trên thì để chúng tự xử lí
      if (dangHoi || document.querySelector('#appSystemDialog, #appCustomSelectMenu, .mst-lightbox.is-open')) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); thoat(); return; }
      if (ev.key !== 'Tab') return;
      const ds = Array.prototype.filter.call(hop.querySelectorAll('button, input, textarea, select, summary, a[href]'), function (x) { return !x.disabled && x.getClientRects().length; });
      if (!ds.length) return;
      const dau = ds[0], cuoi = ds[ds.length - 1], dang = document.activeElement;
      if (!hop.contains(dang) || dang === hop) { ev.preventDefault(); (ev.shiftKey ? cuoi : dau).focus(); }
      else if (ev.shiftKey && dang === dau) { ev.preventDefault(); cuoi.focus(); }
      else if (!ev.shiftKey && dang === cuoi) { ev.preventDefault(); dau.focus(); }
    }
    function roiTrang(ev) { if (dangDo()) { ev.preventDefault(); ev.returnValue = ''; } }

    const ban = { dangDo: dangDo, dongNgay: function () { if (!dangLuu) goBo(false); } };
    _hop = ban;
    veNoi();
    veDapAn();
    document.body.appendChild(nen);
    document.documentElement.classList.add('sc-khoa');
    document.addEventListener('keydown', phim, true);
    root.addEventListener('beforeunload', roiTrang);
    veHinh();
    xemTruoc();
    luocDau = chup();
    hop.focus();
    return ban;
  }

  return {
    TOI_DA: TOI_DA, gop: gop, dat: dat, lay: lay, dungLuong: dungLuong,
    xem: xem, phien: phien, rong: rong,
    apMuc: apMuc, apDung: apDung, dungCau: dungCau, dauCua: dauCua, chamDuoc: chamDuoc,
    linkHinh: linkHinh, kiemTra: kiemTra, soSanh: soSanh, maMoi: maMoi, moHop: moHop, dangMo: dangMo,
    dongNeuChuaGo: function () { if (_hop && !_hop.dangDo()) _hop.dongNgay(); }
  };
}));
