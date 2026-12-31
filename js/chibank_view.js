/**
 * ChiBankView — bank.mst.edu.vn-inspired Interactive Question Bank Browser,
 * Exam Builder Basket & Quick Local .tex Previewer.
 * Exposes window.ChiBankView (and module.exports in Node).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.ChiBankView = factory(root);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const PAGE_SIZE = 24;

  const GRADE_META = {
    '2': { code: '2', num: 12, label: 'Lớp 12', band: 'THPT' },
    '1': { code: '1', num: 11, label: 'Lớp 11', band: 'THPT' },
    '0': { code: '0', num: 10, label: 'Lớp 10', band: 'THPT' },
    '9': { code: '9', num: 9, label: 'Lớp 9', band: 'THCS' },
    '8': { code: '8', num: 8, label: 'Lớp 8', band: 'THCS' },
    '7': { code: '7', num: 7, label: 'Lớp 7', band: 'THCS' },
    '6': { code: '6', num: 6, label: 'Lớp 6', band: 'THCS' }
  };

  const NUM_TO_GRADE_CODE = { 12: '2', 11: '1', 10: '0', 9: '9', 8: '8', 7: '7', 6: '6' };

  const TYPE_TABS = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'TN', label: 'Trắc nghiệm' },
    { key: 'DS', label: 'Đúng sai' },
    { key: 'TLN', label: 'Trả lời ngắn' },
    { key: 'TL', label: 'Tự luận' }
  ];

  const LEVEL_CHIPS = [
    { key: 'N', short: 'NB', label: 'Nhận biết' },
    { key: 'H', short: 'TH', label: 'Thông hiểu' },
    { key: 'V', short: 'VD', label: 'Vận dụng' },
    { key: 'C', short: 'VDC', label: 'Vận dụng cao' }
  ];

  const _manifestCache = new Map();
  const _fileCache = new Map();
  const _nho = new Map(); // trạng thái màn hình giáo viên giữa các lần vẽ lại trang
  let _song = null;       // màn hình đang hiện, để hộp sửa câu báo về sau khi lưu
  let _dangGhi = false;
  const NGUON = [['', 'Tất cả'], ['sua', 'Đã sửa'], ['an', 'Đã ẩn'], ['them', 'Câu của tôi']];
  const SEARCH_MAX = 3000; // tìm theo nội dung phải tải hết câu trong mục, nên giới hạn

  function esc(str) {
    if (root.MathRenderer && root.MathRenderer.escapeHtml) {
      return root.MathRenderer.escapeHtml(str);
    }
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeGradeCode(raw) {
    const s = String(raw == null ? '' : raw).trim();
    if (GRADE_META[s]) return s;
    const n = parseInt(s, 10);
    if (NUM_TO_GRADE_CODE[n]) return NUM_TO_GRADE_CODE[n];
    return '2';
  }

  function resolveBaseDir(manifestUrl) {
    const idx = manifestUrl.lastIndexOf('/');
    return idx >= 0 ? manifestUrl.slice(0, idx) : '.';
  }

  async function manifestGoc(manifestUrl) {
    if (_manifestCache.has(manifestUrl)) return _manifestCache.get(manifestUrl);
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Không tải được manifest Chi-Bank (' + res.status + ')');
    const data = await res.json();
    _manifestCache.set(manifestUrl, data);
    return data;
  }

  // ---------- Phần giáo viên sửa, ẩn, thêm (js/sua_cau.js) ----------
  // Luôn phủ lên bản chép, dữ liệu gốc trong bộ nhớ đệm giữ nguyên nên bỏ sửa là về như cũ.

  function sua() { return root.SuaCau && typeof root.SuaCau.phien === 'function' ? root.SuaCau : null; }

  let _phu = null;
  /** Bản phủ của dữ liệu sửa hiện tại, null khi chưa sửa gì */
  function phu() {
    const S = sua();
    if (!S || S.rong()) return null;
    if (!_phu || _phu.phien !== S.phien()) _phu = { phien: S.phien(), S: S, dl: S.xem(), an: new Set(S.xem().an), nho: new Map() };
    return _phu;
  }

  function nhoLai(p, khoa, lam) {
    if (!p.nho.has(khoa)) {
      const v = lam();
      p.nho.set(khoa, v);
      if (v && v.catch) v.catch(function () { p.nho.delete(khoa); });
    }
    return p.nho.get(khoa);
  }

  /** Mục lục kho, số đếm đã trừ câu ẩn và cộng câu giáo viên thêm */
  async function fetchManifest(manifestUrl) {
    const goc = await manifestGoc(manifestUrl);
    const p = phu();
    return p ? nhoLai(p, 'm:' + manifestUrl, function () { return demLai(p, goc, resolveBaseDir(manifestUrl)); }) : goc;
  }

  async function demLai(p, goc, baseDir) {
    if (!p.an.size && !p.dl.them.length) return goc;
    const m = JSON.parse(JSON.stringify(goc));
    const cong = function (cho, n) {
      const v = cho.split('-');
      if (!m.chapters || m.chapters[v[0]] == null) return;
      const mon = subjectsOf(m).find(function (x) { const g = x.tree[v[0][0]]; return g && g.subjects[v[0][1]] && g.subjects[v[0][1]].chapters[v[0]]; });
      if (!mon) return;
      const g = mon.tree[v[0][0]], ph = g.subjects[v[0][1]], ch = ph.chapters[v[0]], ls = (ch.lessons || {})[v[1]], tp = ls && (ls.topics || {})[v[2]];
      const dongMon = (m.mon || []).find(function (x) { return x.key === mon.key; });
      [g, ph, ch, ls, tp, dongMon].forEach(function (x) { if (x) x.count = Math.max(0, (x.count || 0) + n); });
      m.chapters[v[0]] = Math.max(0, m.chapters[v[0]] + n);
      m.publishedQuestions = Math.max(0, (m.publishedQuestions || 0) + n);
    };
    const cho = await choCua(p, baseDir, goc, p.dl.an.filter(function (id) { return id.slice(0, 3) === 'cb_'; }));
    cho.forEach(function (c) { cong(c, -1); });
    p.dl.them.forEach(function (t) { if (!p.an.has(t.id)) cong(t.g + t.s + t.c + '-' + t.ls + '-' + t.tp, 1); });
    return m;
  }

  const _cho = new Map();
  /** Chỗ của từng câu trong mục lục. Dữ liệu sửa thường ghi sẵn (vt); thiếu thì mới dò các chương. */
  async function choCua(p, baseDir, manifest, ids) {
    const r = new Map(), thieu = [];
    ids.forEach(function (id) {
      const c = p.dl.vt[id] || _cho.get(baseDir + manifest.iv + id);
      if (c) r.set(id, c);
      else if (c !== '') thieu.push(id);
    });
    if (thieu.length) {
      try { (await doChuong(baseDir, manifest, thieu)).forEach(function (c, id) { r.set(id, c); }); } catch (_) { /* mất mạng: số đếm chưa trừ được, danh sách vẫn đúng */ }
    }
    return r;
  }

  async function doChuong(baseDir, manifest, ids) {
    const can = new Set(ids), r = new Map(), keys = Object.keys(manifest.chapters || {});
    let i = 0;
    const tho = async function () {
      while (i < keys.length && can.size) {
        (await loadChapterGoc(baseDir, manifest, keys[i++])).forEach(function (q) { if (can.delete(q.id)) r.set(q.id, q.g + q.s + q.c + '-' + q.ls + '-' + q.tp); });
      }
    };
    await Promise.all([1, 2, 3, 4, 5, 6].map(tho));
    ids.forEach(function (id) { _cho.set(baseDir + manifest.iv + id, r.get(id) || ''); });
    return r;
  }

  /** Bản chép của một câu trong mục lục, mang theo bản sửa để áp khi nội dung về */
  function banPhu(p, q) {
    const b = p.dl.sua[q.id];
    return b ? nhoLai(p, 'b:' + q.id, function () {
      const c = Object.assign({}, q);
      Object.defineProperty(c, '_at', { value: q._at });
      Object.defineProperty(c, '_sua', { value: b });
      Object.defineProperty(c, '_goc', { value: q });
      return isLoaded(c) ? apBanSua(p.S, c) : p.S.apMuc(c, b);
    }) : q;
  }

  function apBanSua(S, q) {
    if (q._sua.dau && q._sua.dau !== S.dauCua(q)) Object.defineProperty(q, '_gocDoi', { value: true });
    return S.apDung(q, q._sua);
  }

  function cauThem(p, t) { return nhoLai(p, 'b:' + t.id, function () { return p.S.dungCau(t); }); }

  /** Câu của giáo viên đứng đầu dạng của nó; dạng chưa có câu nào thì đứng cuối bài, cuối chương */
  function phuChuong(p, key, list) {
    const them = p.dl.them.filter(function (t) { return t.g + t.s + t.c === key && !p.an.has(t.id); });
    if (!them.length && !list.some(function (q) { return p.an.has(q.id) || p.dl.sua[q.id]; })) return list;
    const r = list.filter(function (q) { return !p.an.has(q.id); }).map(function (q) { return banPhu(p, q); });
    them.forEach(function (t) {
      let at = r.findIndex(function (q) { return q.ls === t.ls && q.tp === t.tp; });
      if (at < 0) { for (let i = r.length - 1; i >= 0 && at < 0; i--) if (r[i].ls === t.ls) at = i + 1; }
      r.splice(at < 0 ? r.length : at, 0, cauThem(p, t));
    });
    return r;
  }

  /** Tìm câu theo mã ở mọi môn, kể cả câu đang ẩn. Trả đúng thứ tự mã đưa vào, câu không còn trong kho thì bỏ qua. */
  async function timCau(baseDir, manifest, ids) {
    const p = phu(), r = new Map();
    const kho = ids.filter(function (id) { return id.slice(0, 3) === 'cb_'; });
    if (p) p.dl.them.forEach(function (t) { if (ids.indexOf(t.id) >= 0) r.set(t.id, cauThem(p, t)); });
    const lay = async function (cho) {
      const theo = new Map();
      cho.forEach(function (c, id) { const k = c.split('-')[0]; if (!theo.has(k)) theo.set(k, new Set()); theo.get(k).add(id); });
      const keys = Array.from(theo.keys()).filter(function (k) { return manifest.chapters[k] != null; });
      let i = 0;
      await Promise.all([1, 2, 3, 4, 5, 6].map(async function () {
        while (i < keys.length) {
          const k = keys[i++];
          (await loadChapterGoc(baseDir, manifest, k)).forEach(function (q) { if (theo.get(k).has(q.id)) r.set(q.id, p ? banPhu(p, q) : q); });
        }
      }));
    };
    const biet = new Map();
    kho.forEach(function (id) { const c = p && p.dl.vt[id]; if (c) biet.set(id, c); });
    await lay(biet);
    // Chưa ghi chỗ, hoặc câu đã được dời sang chương khác ở bản kho mới
    const thieu = kho.filter(function (id) { return !r.has(id); });
    if (thieu.length) await lay(await doChuong(baseDir, manifest, thieu));
    return ids.map(function (id) { return r.get(id); }).filter(Boolean);
  }

  // ---------- Kho câu hỏi (bank/v2, do cloud/xuat_luyen_tap.mjs tạo) ----------
  // i/<chương>.json: mục lục nhẹ của chương. q/<chương>/<n>.json: nội dung, mỗi gói manifest.block câu.
  // Mở chương nào chỉ tải mục lục chương đó, xem trang nào mới tải nội dung trang đó.

  function fetchJson(url) {
    if (!_fileCache.has(url)) {
      const job = fetch(url).then(function (res) {
        if (!res.ok) throw new Error('Không tải được ' + url + ' (' + res.status + ')');
        return res.json();
      });
      job.catch(function () { _fileCache.delete(url); });
      _fileCache.set(url, job);
    }
    return _fileCache.get(url);
  }

  /** Danh sách câu của một chương, chưa có nội dung. Cùng một chương (và cùng dữ liệu sửa) luôn trả cùng một mảng. */
  function loadChapter(baseDir, manifest, key) {
    const goc = loadChapterGoc(baseDir, manifest, key);
    const p = phu();
    return p ? nhoLai(p, 'c:' + baseDir + (manifest.iv || manifest.ver) + key, function () { return goc.then(function (l) { return phuChuong(p, key, l); }); }) : goc;
  }

  function loadChapterGoc(baseDir, manifest, key) {
    const url = baseDir + '/i/' + key + '.json?v=' + (manifest.iv || manifest.ver);
    const memo = 'stubs:' + url;
    if (!_fileCache.has(memo)) {
      const job = fetchJson(url).then(function (rows) {
        return rows.map(function (r, n) {
          const q = {
            id: 'cb_' + r[0], id6: key + r[3] + r[1] + (r[2] === '_' ? '' : '-' + r[2]),
            g: key[0], s: key[1], c: key[2], ls: r[1], tp: r[2], lv: r[3], t: r[4], gr: r[5], hasTikz: Boolean(r[6]), y: r[7] || 0
          };
          Object.defineProperty(q, '_at', { value: { base: baseDir, ver: manifest.ver, file: 'q/' + key + '/' + Math.floor(n / manifest.block) + '.json' } });
          return q;
        });
      });
      job.catch(function () { _fileCache.delete(memo); });
      _fileCache.set(memo, job);
    }
    return _fileCache.get(memo);
  }

  /** Các môn có trong kho: [{key, label, count, tree}]. Toán đứng đầu và dùng manifest.tree. */
  function subjectsOf(manifest) {
    const tree = (manifest && manifest.tree) || {};
    const list = manifest && Array.isArray(manifest.mon) && manifest.mon.length ? manifest.mon : [{ key: 'toan', label: 'Toán', count: (manifest && manifest.publishedQuestions) || 0 }];
    return list.map(function (m) { return { key: m.key, label: m.label, count: m.count, tree: m.tree || tree }; });
  }

  /** Xếp theo số thứ tự o trong bảng ID của ngân hàng */
  function inOrder(nodes) {
    return Object.keys(nodes || {}).sort(function (a, b) { return (nodes[a].o || 0) - (nodes[b].o || 0) || (a < b ? -1 : 1); });
  }

  function isLoaded(q) { return typeof q.q === 'string'; }

  function fillBody(q, b, base) {
    const figs = {};
    Object.keys(b.figs || {}).forEach(function (h) {
      figs[h] = { url: base + '/f/' + h.slice(0, 2) + '/' + h + '.webp', w: b.figs[h][0], h: b.figs[h][1] };
    });
    q.ch = (b.ch || []).map(function (text, i) { return { text: text, ok: b.ok[i] === '1' }; });
    q.sa = b.sa || '';
    q.sol = b.sol || '';
    if (b.p) q.p = b.p;
    q.figs = figs;
    q.q = b.q;
    return q;
  }

  // ---------- Đề giữa kì, cuối kì (bank/v2/de.json và d/<mã đề>.json, do cloud/xuat_de_thi.mjs tạo) ----------

  /** Danh sách đề: [{id, ten, ki, lop, mon, nam, n: [TN, DS, TLN, TL], cham, phut, v, thieu}] */
  function loadPapers(baseDir) {
    const memo = 'de:' + baseDir;
    if (!_fileCache.has(memo)) {
      const job = fetch(baseDir + '/de.json', { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error('Không tải được danh sách đề (' + res.status + ')');
        return res.json();
      }).then(function (d) { d.de.mon = d.mon; return d.de; }); // mon: các môn có đề, đúng thứ tự hiện
      job.catch(function () { _fileCache.delete(memo); });
      _fileCache.set(memo, job);
    }
    return _fileCache.get(memo);
  }

  /** Đề luyện thi đánh giá năng lực (bank/v2/dg.json, do cloud/xuat_dgnl.mjs tạo): {ky: [kì thi và các phần], de: [{id, ky, ten, phan: [{k, n}], v}]} */
  function loadDgnl(baseDir) {
    const memo = 'dg:' + baseDir;
    if (!_fileCache.has(memo)) {
      const job = fetch(baseDir + '/dg.json', { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error('Không tải được danh sách đề (' + res.status + ')');
        return res.json();
      });
      job.catch(function () { _fileCache.delete(memo); });
      _fileCache.set(memo, job);
    }
    return _fileCache.get(memo);
  }

  /** Câu hỏi của một đề, đã có đủ nội dung, bỏ câu bị ẩn. Mã câu giống mã ở phần luyện theo bài nên dùng chung kết quả đã làm. */
  async function loadPaper(baseDir, paper) {
    const cac = (await fetchJson(baseDir + '/d/' + paper.id + '.json?v=' + paper.v)).map(function (b) {
      const m = /^(.)(.)(.)\.(.+)$/.exec(b.b || '') || [];
      return fillBody({
        ph: b.ph || '', // phần thi, chỉ đề đánh giá năng lực có
        id: 'cb_' + b.id, id6: '', g: m[1] || '', s: m[2] || '', c: m[3] || '', ls: m[4] || '', tp: b.tp || '_',
        lv: b.lv, t: b.t, hasTikz: Boolean(b.figs)
      }, b, baseDir);
    });
    const p = phu();
    return p ? cac.filter(function (q) { return !p.an.has(q.id); }).map(function (q) { return p.dl.sua[q.id] ? p.S.apDung(q, p.dl.sua[q.id]) : q; }) : cac;
  }

  /** Tải nội dung cho các câu còn thiếu, ghi thẳng vào từng câu */
  async function loadBodies(list) {
    const groups = new Map();
    list.forEach(function (q) {
      if (isLoaded(q) || !q._at) return;
      const url = q._at.base + '/' + q._at.file + '?v=' + q._at.ver;
      if (!groups.has(url)) groups.set(url, []);
      groups.get(url).push(q);
    });
    const urls = Array.from(groups.keys());
    let next = 0;
    async function worker() {
      while (next < urls.length) {
        const url = urls[next++];
        const byId = new Map((await fetchJson(url)).map(function (b) { return ['cb_' + b.id, b]; }));
        // Đã chép sang từng câu thì không cần giữ cả gói trong bộ nhớ
        if (groups.size > 20) _fileCache.delete(url);
        groups.get(url).forEach(function (q) {
          const b = byId.get(q.id);
          if (!b) throw new Error('Thiếu nội dung câu ' + q.id);
          q.id6 = b.id6;
          fillBody(q, b, q._at.base);
          if (q._sua && sua()) apBanSua(sua(), q);
        });
      }
    }
    await Promise.all([0, 1, 2, 3, 4, 5].map(worker));
  }

  /** Hình trong kho là ảnh, tệp .tex chỉ ghi được địa chỉ của ảnh */
  function figToLink(tex, figs) {
    return String(tex || '').replace(/\\cbfig\{([^{}]+)\}|\[\[FIG:([^\]]+)\]\]/g, function (_, a, b) {
      const h = a || b;
      const f = figs && figs[h];
      const url = (f && (f.url || (typeof f === 'string' && f))) || ('bank/figs/' + h + '.svg');
      if (/^data:/.test(url)) return '\\texttt{[Hình chèn trên web]}';
      return '\\texttt{[Hình: ' + (typeof location !== 'undefined' ? new URL(url, location.href).href : url).replace(/_/g, '\\_') + ']}';
    });
  }

  /**
   * Convert an array of unified question objects into a clean compilable ex_test.sty `.tex` file.
   */
  function exportQuestionsToTex(questions, meta) {
    const m = meta || {};
    const title = m.title || 'Đề luyện tập Chi-Bank';
    const groups = { TN: [], DS: [], TLN: [], TL: [] };
    (questions || []).forEach(function (q) {
      const t = String(q.t || 'TL').toUpperCase();
      if (groups[t]) groups[t].push(q);
      else groups.TL.push(q);
    });

    const lines = [
      '% ' + title,
      '% Xuất từ Ngân hàng Chi-Bank (thi-thu-toan)',
      ''
    ];

    function pushQuestion(q0) {
      const link = function (t) { return figToLink(t, q0.figs); };
      const q = Object.assign({}, q0, { q: link(q0.q), sol: link(q0.sol), ch: (q0.ch || []).map(function (c) { return Object.assign({}, c, { text: link(c.text) }); }) });
      const idTag = q.id6 ? '%[' + q.id6 + ']' : '';
      lines.push('\\begin{ex}' + idTag);
      if (q.p) lines.push('\\textit{' + (/[\u00c0-\u1ef9]/.test(q.p) ? 'Đọc đoạn sau và trả lời:' : 'Read the following text:') + '}\\\\', link(q.p).trim(), '');
      lines.push((q.q || '').trim());
      if (q.t === 'TN' && Array.isArray(q.ch) && q.ch.length > 0) {
        lines.push('\\choice');
        q.ch.slice(0, 4).forEach(function (c) {
          const prefix = (c.ok || c.isTrue) ? '\\True ' : '';
          lines.push('{' + prefix + (c.text || '').trim() + '}');
        });
      } else if (q.t === 'DS' && Array.isArray(q.ch) && q.ch.length > 0) {
        lines.push('\\choiceTF');
        q.ch.slice(0, 4).forEach(function (c) {
          const prefix = (c.ok || c.isTrue) ? '\\True ' : '';
          lines.push('{' + prefix + (c.text || '').trim() + '}');
        });
      } else if (q.t === 'TLN' && q.sa) {
        lines.push('\\shortans{' + q.sa + '}');
      }
      if (q.sol && String(q.sol).trim()) {
        lines.push('\\loigiai{');
        lines.push(String(q.sol).trim());
        lines.push('}');
      }
      lines.push('\\end{ex}');
      lines.push('');
    }

    if (groups.TN.length) {
      lines.push('% PHẦN I. Trắc nghiệm nhiều phương án lựa chọn');
      groups.TN.forEach(pushQuestion);
    }
    if (groups.DS.length) {
      lines.push('% PHẦN II. Trắc nghiệm đúng sai');
      groups.DS.forEach(pushQuestion);
    }
    if (groups.TLN.length) {
      lines.push('% PHẦN III. Trắc nghiệm trả lời ngắn');
      groups.TLN.forEach(pushQuestion);
    }
    if (groups.TL.length) {
      lines.push('% PHẦN IV. Tự luận');
      groups.TL.forEach(pushQuestion);
    }

    return lines.join('\n');
  }

  /**
   * Build an assembled exam payload ready for `opts.onPublishExam(assembledExam)`.
   */
  function assembleExamPayload(questions, meta) {
    const m = meta || {};
    const ordered = [];
    const order = ['TN', 'DS', 'TLN', 'TL'];
    const letters = ['A', 'B', 'C', 'D'];
    const subKeys = ['a', 'b', 'c', 'd'];
    const answerKey = { p1: [], p2: [], p3: [], p4: [] };
    const counts = { TN: 0, DS: 0, TLN: 0, TL: 0, total: 0 };

    order.forEach(function (t, partIdx) {
      let localNum = 0;
      (questions || []).forEach(function (q) {
        if (String(q.t || 'TL').toUpperCase() !== t) return;
        localNum++;
        counts[t]++;
        counts.total++;
        ordered.push(Object.assign({}, q, { part: partIdx + 1, num: localNum }));

        if (t === 'TN') {
          let ans = '';
          (q.ch || []).forEach(function (c, i) { if ((c.ok || c.isTrue) && !ans) ans = letters[i] || ''; });
          answerKey.p1.push(ans);
        } else if (t === 'DS') {
          const obj = { a: false, b: false, c: false, d: false };
          (q.ch || []).slice(0, 4).forEach(function (c, i) { obj[subKeys[i]] = Boolean(c.ok || c.isTrue); });
          answerKey.p2.push(obj);
        } else if (t === 'TLN') {
          answerKey.p3.push(q.sa || '');
        } else {
          answerKey.p4.push(q.sa || '');
        }
      });
    });

    const texContent = exportQuestionsToTex(ordered, m);
    return {
      title: m.title || ('Đề từ Chi-Bank (' + counts.total + ' câu)'),
      grade: m.grade || 12,
      questions: ordered,
      answerKey: answerKey,
      counts: counts,
      texContent: texContent,
      createdAt: new Date().toISOString()
    };
  }

  function triggerDownloadText(filename, content) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /**
   * Mount the interactive Chi-Bank workspace into `container`.
   *
   * @param {HTMLElement} container
   * @param {object} [opts]
   * @param {string} [opts.manifestUrl='bank/manifest.json']
   * @param {string} [opts.figBaseUrl='bank/figs']
   * @param {boolean} [opts.allowBasket=true]
   * @param {boolean} [opts.showSolutionsDefault=false]
   * @param {function} [opts.onPublishExam]  Called with assembledExam when user clicks "Đẩy lên Đề thi"
   * @param {function} [opts.onOpenPdf]
   * @param {{luu: function, baoTin: function, hoi: function}} [opts.suaCau]  Có thì hiện công cụ sửa, ẩn, thêm câu
   */
  function mount(container, opts) {
    if (!container) return null;
    const o = opts || {};
    const manifestUrl = o.manifestUrl || 'bank/manifest.json';
    const baseDir = resolveBaseDir(manifestUrl);
    const figBaseUrl = o.figBaseUrl || (baseDir + '/figs');
    const allowBasket = o.allowBasket !== false;
    const coSua = Boolean(o.suaCau && typeof o.suaCau.luu === 'function' && sua());

    // Trang chính vẽ lại toàn bộ khi có dữ liệu mới, nên bộ lọc và trang đang xem phải sống ngoài mỗi lần mount
    const khoaNho = manifestUrl + '|' + coSua;
    let alive = true;
    if (!_nho.has(khoaNho)) _nho.set(khoaNho, {
      loading: true,
      loadingShard: false,
      error: '',
      manifest: null,
      mon: 'toan',
      band: 'THPT',
      gradeCode: '2',
      selectedChapterKey: 'ALL', // e.g. '2D1' or 'ALL'
      selectedLessonKey: '',     // e.g. '2D1-2' or ''
      nguon: '',                 // '' theo mục lục | 'sua' | 'an' | 'them': xem riêng các câu đó ở mọi môn
      phien: -1,                 // dữ liệu sửa mà danh sách đang dựa vào
      moGiai: {},                // câu nào đang mở (true) hay đóng (false) lời giải, khác với nút chung
      expandedChapters: {},
      treeSearch: '',
      typeFilter: 'ALL',
      levelFilter: {},           // { N: true, ... } empty = all
      tikzFilter: 'ALL',         // 'ALL' | 'YES' | 'NO'
      search: '',
      cols: 2,
      page: 1,
      showAllSol: Boolean(o.showSolutionsDefault),
      mobileSidebarOpen: false,
      loadedQuestions: [],       // questions for current grade/chapter selection
      bodyError: false,
      basket: new Map(),         // id -> question object
      previewModalOpen: false,
      texPreviewMode: false,
      texPreviewFilename: '',
      texPreviewQuestions: []
    });
    const state = _nho.get(khoaNho);
    state.mobileSidebarOpen = false;

    function subject() {
      const l = subjectsOf(state.manifest);
      return l.find(function (m) { return m.key === state.mon; }) || l[0];
    }

    function getGradeCount(gradeCode) {
      const g = subject().tree[gradeCode];
      return g ? g.count : 0;
    }

    function buildChaptersForGrade(gradeCode) {
      const g = subject().tree[gradeCode];
      const out = [];
      inOrder(g && g.subjects).forEach(function (s) {
        const chapters = g.subjects[s].chapters;
        inOrder(chapters).forEach(function (key) {
          const ch = chapters[key];
          out.push({
            key: key, label: ch.label, count: ch.count,
            lessons: inOrder(ch.lessons).map(function (lk) { return { key: lk, label: ch.lessons[lk].label, count: ch.lessons[lk].count }; })
          });
        });
      });
      return out;
    }

    let loadId = 0;

    /** Câu của mục đang mở, hoặc các câu đã sửa, đã ẩn, tự thêm ở mọi môn */
    async function layDanhSach() {
      if (state.nguon) {
        const d = sua().xem();
        const moiTruoc = function (a, b) { return b.luc - a.luc; };
        const ids = state.nguon === 'an' ? d.an.slice().reverse()
          : state.nguon === 'them' ? d.them.slice().sort(moiTruoc).map(function (t) { return t.id; })
          : Object.keys(d.sua).sort(function (a, b) { return moiTruoc(d.sua[a], d.sua[b]); });
        return timCau(baseDir, state.manifest, ids);
      }
      const keys = state.selectedChapterKey === 'ALL'
        ? buildChaptersForGrade(state.gradeCode).map(function (ch) { return ch.key; })
        : [state.selectedChapterKey];
      const results = await Promise.all(keys.map(function (k) { return loadChapter(baseDir, state.manifest, k); }));
      return [].concat.apply([], results);
    }

    function phienNay() { return sua() ? sua().phien() : 0; }

    async function loadCurrentSelectionQuestions(giuTrang) {
      if (!state.manifest) return;
      const id = ++loadId;
      state.loadingShard = true;
      state.bodyError = false;
      render();
      try {
        const phien = phienNay();
        const list = await layDanhSach();
        if (id !== loadId || !alive) return;
        state.loadedQuestions = list;
        state.phien = phien;
        if (!giuTrang) state.page = 1;
      } catch (_) {
        if (id !== loadId || !alive) return;
        state.loadedQuestions = [];
        state.bodyError = true;
      }
      state.loadingShard = false;
      render();
    }

    let bodyJob = 0;
    function fetchBodies(list) {
      const id = ++bodyJob;
      loadBodies(list).then(function () { state.bodyError = false; }, function () { state.bodyError = true; }).then(function () {
        if (id === bodyJob && alive) renderKeepFocus();
      });
    }

    /** Đang gõ ô tìm kiếm thì vẽ lại không được làm mất con trỏ */
    function renderKeepFocus() {
      const el = document.activeElement;
      const name = el && container.contains(el) && ['data-cb-search', 'data-cb-tree-search'].find(function (n) { return el.hasAttribute(n); });
      const caret = name ? el.selectionStart : 0;
      render();
      const next = name && container.querySelector('[' + name + ']');
      if (next) { next.focus(); next.setSelectionRange(caret, caret); }
    }

    function getActiveSourceQuestions() {
      return state.texPreviewMode ? state.texPreviewQuestions : state.loadedQuestions;
    }

    /** Sau khi lưu: tính lại số đếm và danh sách mà không đổi bộ lọc, trang, chỗ đang cuộn. ma: câu vừa đổi. */
    async function capNhatTaiCho(ma) {
      const id = ++loadId, phien = phienNay();
      try {
        const manifest = await fetchManifest(manifestUrl);
        if (id !== loadId || !alive) return;
        state.manifest = manifest;
        const list = await layDanhSach();
        if (ma && state.basket.has(ma)) {
          const q = (await timCau(baseDir, manifest, [ma]))[0];
          if (q && sua().xem().an.indexOf(ma) < 0) { await loadBodies([q]); state.basket.set(ma, q); } else state.basket.delete(ma);
        }
        if (id !== loadId || !alive) return;
        state.loadedQuestions = list;
        state.phien = phien;
        state.loadingShard = false;
        state.bodyError = false;
        // Có sẵn nội dung rồi mới vẽ, để danh sách không chớp
        await loadBodies(trangDangXem().can).catch(function () { /* render() sẽ thử lại và báo */ });
      } catch (_) {
        if (id !== loadId || !alive) return;
        state.loadedQuestions = [];
        state.loadingShard = false;
        state.bodyError = true;
      }
      if (id === loadId && alive) giuCho(renderKeepFocus);
    }

    /** Vẽ lại mà mọi khung cuộn chứa màn hình đứng yên */
    function giuCho(ve) {
      const khung = [];
      for (let el = container; el && el.nodeType === 1; el = el.parentElement) if (el.scrollTop) khung.push([el, el.scrollTop]);
      const cua = typeof root.scrollY === 'number' ? root.scrollY : 0;
      ve();
      khung.forEach(function (k) { k[0].scrollTop = k[1]; });
      if (cua && root.scrollTo && root.scrollY !== cua) root.scrollTo({ top: cua, behavior: 'instant' });
    }

    /** Các câu của trang đang xem và những câu còn thiếu nội dung */
    function trangDangXem() {
      const filtered = getFilteredQuestions();
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (state.page > totalPages) state.page = totalPages;
      const startIdx = (state.page - 1) * PAGE_SIZE;
      const items = filtered.slice(startIdx, startIdx + PAGE_SIZE);
      const chua = function (q) { return !isLoaded(q); };
      let can = [], note = '';
      if (!state.texPreviewMode) {
        // Nội dung chỉ tải khi cần: cả mục nếu đang tìm chữ, còn lại là trang đang xem
        if (state.search.trim()) {
          const scope = getFilteredQuestions(true);
          if (scope.length <= SEARCH_MAX) can = scope.filter(chua);
          else note = '<p class="mst-muted">Mục này có ' + scope.length.toLocaleString('vi-VN') + ' câu nên chỉ tìm theo ID. Chọn một bài để tìm cả trong nội dung.</p>';
        }
        if (!can.length) can = items.filter(chua);
      }
      return { filtered: filtered, totalPages: totalPages, startIdx: startIdx, items: items, can: can, note: note };
    }

    // ---------- Sửa, ẩn, thêm câu ----------

    function baoTin(chu, kieu) { if (typeof o.suaCau.baoTin === 'function') o.suaCau.baoTin(chu, kieu); }
    async function hoi(chu) {
      if (typeof o.suaCau.hoi === 'function') return Boolean(await o.suaCau.hoi(chu));
      return typeof root.confirm === 'function' ? root.confirm(chu) : false;
    }

    /** doi(d): đổi dữ liệu sửa. Chỉ khi máy chủ nhận rồi thì màn hình mới đổi theo. */
    async function ghi(doi, ma) {
      const S = sua();
      if (_dangGhi) return { ok: false, error: 'Đang lưu thay đổi trước, chờ một chút rồi bấm lại.' };
      let d = S.lay();
      doi(d);
      d.capNhat = Date.now();
      d = S.gop(d);
      const nang = S.dungLuong(d);
      if (nang > S.TOI_DA) {
        return { ok: false, error: 'Phần sửa và thêm câu đã đầy (' + Math.ceil(nang / 1000) + '/' + S.TOI_DA / 1000 + ' KB). Hãy bớt hình chèn từ máy, dùng link hình, hoặc xoá câu không cần.' };
      }
      _dangGhi = true;
      const truoc = S.phien();
      let r = null;
      try { r = await o.suaCau.luu(d); } catch (e) { r = { ok: false, error: e && e.message }; }
      _dangGhi = false;
      if (!r || !r.ok) {
        // Trang chính có thể đã giữ bản này trên máy và chờ gửi sau: màn hình phải theo đúng dữ liệu đang có
        if (_song && S.phien() !== truoc) await _song.capNhat(ma);
        return { ok: false, error: (r && typeof r.error === 'string' && r.error) || 'Chưa lưu được. Kiểm tra mạng rồi thử lại.' };
      }
      S.dat(d);
      if (_song) await _song.capNhat(ma);
      return { ok: true };
    }

    function choCuaCau(q) { return q.g + q.s + q.c + '-' + q.ls + '-' + q.tp; }

    /** Thao tác một chạm trên thẻ câu */
    async function lamNhanh(nut, q, doi, xong) {
      nut.disabled = true;
      const r = await ghi(doi, q.id);
      if (!r.ok) { if (nut.isConnected !== false) nut.disabled = false; baoTin(r.error, 'error'); return; }
      toiCau(q.id);
      baoTin(xong, 'success');
    }

    /** Trả tiêu điểm về thẻ câu; câu không còn trong danh sách thì về bộ lọc nhanh */
    function toiCau(id) {
      if (!alive) return;
      const the = Array.prototype.find.call(container.querySelectorAll('.mst-qcard'), function (c) { return c.getAttribute('data-qid') === id; });
      const el = (the && the.querySelector('[data-cb-sua], [data-cb-an]')) || container.querySelector(id ? '[data-cb-nguon="' + state.nguon + '"]' : '[data-cb-them]');
      if (el) el.focus({ preventScroll: true });
    }

    function duongCua(q) {
      const m = subjectsOf(state.manifest).find(function (x) { const g = x.tree[q.g]; return g && g.subjects[q.s]; });
      if (!m) return '';
      const ch = m.tree[q.g].subjects[q.s].chapters[q.c ? q.g + q.s + q.c : ''] || {}, ls = (ch.lessons || {})[q.ls] || {}, tp = (ls.topics || {})[q.tp] || {};
      return [m.label, GRADE_META[q.g] && GRADE_META[q.g].label, ch.label, ls.label, tp.label].filter(Boolean).join(' › ');
    }

    async function moSua(q, nut) {
      const S = sua();
      let goc = null;
      nut.disabled = true;
      try {
        if (!q._them) { goc = q._goc || q; await loadBodies([goc, q]); }
      } catch (_) { baoTin('Không tải được nội dung câu. Kiểm tra mạng rồi thử lại.', 'error'); return; } finally { nut.disabled = false; }
      if (!alive) return;
      const cu = q._them ? S.xem().them.find(function (t) { return t.id === q.id; }) : q._sua;
      S.moHop({
        cau: q, goc: goc, hinhMoi: (cu && cu.figs) || {}, duong: duongCua(q), figBaseUrl: figBaseUrl, hoi: hoi,
        luu: function (kq) {
          return ghi(function (d) {
            if (q._them) {
              d.them = d.them.map(function (t) { return t.id !== q.id ? t : Object.assign({}, t, { figs: undefined }, kq, { luc: Date.now() }); });
            } else if (kq) {
              d.sua[q.id] = kq;
              d.vt[q.id] = choCuaCau(q);
            } else delete d.sua[q.id];
          }, q.id);
        },
        dong: function (daLuu) { if (_song) _song.toiCau(q.id); if (daLuu) baoTin('Đã lưu câu hỏi.', 'success'); }
      });
    }

    function moThem() {
      const l = state.selectedChapterKey !== 'ALL' ? state.selectedChapterKey : '';
      let so = 0, ma = sua().maMoi(); // mỗi câu một mã: lưu hỏng rồi bấm lại không thành hai câu
      sua().moHop({
        mon: subjectsOf(state.manifest), xep: inOrder, figBaseUrl: figBaseUrl, hoi: hoi,
        noi: { mon: subject().key, g: state.gradeCode, key: l, ls: state.selectedLessonKey.split('-')[1] || '', tp: '' },
        luu: async function (kq) {
          const r = await ghi(function (d) {
            d.them = d.them.filter(function (t) { return t.id !== ma; }).concat(Object.assign({}, kq, { id: ma, luc: Date.now() }));
          });
          if (r.ok) { so++; ma = sua().maMoi(); }
          return r;
        },
        dong: function () {
          if (_song) _song.toiCau('');
          if (so) baoTin('Đã thêm ' + so + ' câu. Xem lại ở bộ lọc “Câu của tôi”.', 'success');
        }
      });
    }

    function handleSua(t) {
      const nguonBtn = t.closest('[data-cb-nguon]');
      if (nguonBtn) {
        state.nguon = nguonBtn.getAttribute('data-cb-nguon');
        state.texPreviewMode = false;
        loadCurrentSelectionQuestions().then(function () {
          const el = alive && container.querySelector('[data-cb-nguon="' + state.nguon + '"]');
          if (el) el.focus({ preventScroll: true });
        });
        return true;
      }
      if (t.closest('[data-cb-them]')) { moThem(); return true; }
      const nut = t.closest('[data-cb-sua], [data-cb-an], [data-cb-hien], [data-cb-goc], [data-cb-xoa]');
      if (!nut || nut.disabled) return Boolean(nut);
      const the = nut.closest('.mst-qcard');
      const q = state.loadedQuestions.find(function (x) { return String(x.id) === the.getAttribute('data-qid'); });
      if (!q) return true;
      if (nut.hasAttribute('data-cb-sua')) moSua(q, nut);
      else if (nut.hasAttribute('data-cb-an')) {
        lamNhanh(nut, q, function (d) { d.an.push(q.id); d.vt[q.id] = choCuaCau(q); }, 'Đã ẩn câu. Mở bộ lọc “Đã ẩn” để hiện lại.');
      } else if (nut.hasAttribute('data-cb-hien')) {
        lamNhanh(nut, q, function (d) { d.an = d.an.filter(function (x) { return x !== q.id; }); }, 'Câu đã hiện lại.');
      } else if (nut.hasAttribute('data-cb-goc')) {
        hoi('Bỏ phần đã sửa và trả câu này về bản gốc?').then(function (ok) {
          if (ok) lamNhanh(nut, q, function (d) { delete d.sua[q.id]; }, 'Đã trả câu về bản gốc.');
        });
      } else {
        hoi('Xoá hẳn câu này? Không lấy lại được.').then(function (ok) {
          if (ok) lamNhanh(nut, q, function (d) { d.them = d.them.filter(function (x) { return x.id !== q.id; }); d.an = d.an.filter(function (x) { return x !== q.id; }); }, 'Đã xoá câu.');
        });
      }
      return true;
    }

    /** Chân thẻ câu: mã câu và nhãn, công cụ sửa bên trái, việc với đề thi bên phải */
    function chanThe(q, hien) {
      const id = String(q.id), trongKho = coSua && !state.texPreviewMode;
      const biAn = trongKho && sua().xem().an.indexOf(id) >= 0;
      const nhan = function (chu, kieu) { return '<span class="cb-nhan is-' + kieu + '">' + chu + '</span>'; };
      const nut = function (viec, icon, chu) { return '<button type="button" class="mst-util-btn" data-cb-' + viec + '="1"><i class="fa-solid ' + icon + '"></i> ' + chu + '</button>'; };
      const daChon = state.basket.has(id);
      return '<div class="cb-ma"><span class="mst-qcard-code">' + esc([q.id6, q.id].filter(Boolean).join(' · ')) + '</span>' +
          (biAn ? nhan('Đã ẩn', 'an') : '') + (trongKho && q._sua ? nhan('Đã sửa', 'sua') : '') + (trongKho && q._them ? nhan('Câu của tôi', 'them') : '') +
          (trongKho && q._gocDoi ? nhan('Bản gốc trong kho đã đổi', 'an') : '') + '</div>' +
        (trongKho ? '<div class="cb-viec">' + nut('sua', 'fa-pen', 'Sửa') +
          (biAn ? nut('hien', 'fa-eye', 'Hiện lại') : '') +
          (q._them ? nut('xoa', 'fa-trash-can', 'Xoá') : biAn ? '' : nut('an', 'fa-ban', 'Ẩn')) +
          (q._sua ? nut('goc', 'fa-rotate-left', 'Trả về bản gốc') : '') + '</div>' : '') +
        '<div class="mst-qcard-foot-actions">' +
          (allowBasket && !biAn ? '<button type="button" class="mst-util-btn' + (daChon ? ' is-primary' : '') + '" data-mst-toggle-select="' + esc(id) + '"><i class="fa-solid ' + (daChon ? 'fa-check' : 'fa-plus') + '"></i> ' + (daChon ? 'Đã chọn' : 'Thêm vào đề') + '</button>' : '') +
          '<button type="button" class="mst-util-btn' + (hien ? ' is-active' : '') + '" data-mst-toggle-sol="' + esc(id) + '"><i class="fa-regular ' + (hien ? 'fa-eye-slash' : 'fa-eye') + '"></i> <span data-mst-sol-label="1">' + (hien ? 'Ẩn lời giải' : 'Đáp án & Lời giải') + '</span></button>' +
        '</div>';
    }

    function nguonHtml() {
      if (!coSua) return '';
      const S = sua(), d = S.xem(), dem = { sua: Object.keys(d.sua).length, an: d.an.length, them: d.them.length };
      const phanTram = Math.round(S.dungLuong(d) / S.TOI_DA * 100);
      const thieu = state.nguon && !state.loadingShard && !state.bodyError ? dem[state.nguon] - state.loadedQuestions.length : 0;
      return '<div class="mst-ribbon-row cb-nguon"><div class="mst-tikz-filter" role="group" aria-label="Câu đã sửa, đã ẩn, tự thêm">' + NGUON.map(function (n) {
        const on = state.nguon === n[0] && !state.texPreviewMode;
        return '<button type="button" class="mst-chip-btn' + (on ? ' is-active' : '') + '" aria-pressed="' + on + '" data-cb-nguon="' + n[0] + '">' + n[1] + (n[0] ? ' (' + dem[n[0]] + ')' : '') + '</button>';
      }).join('') + '</div><span class="mst-muted">' + (state.nguon ? 'Đang xem ở mọi môn, mọi lớp.' : '') +
        (thieu > 0 ? ' Có ' + thieu + ' câu không còn trong kho.' : '') + (phanTram >= 50 ? ' Đã dùng ' + phanTram + '% dung lượng.' : '') + '</span></div>';
    }

    /** skipText: bỏ qua ô tìm kiếm, để biết cần tải nội dung của những câu nào */
    function getFilteredQuestions(skipText) {
      const src = getActiveSourceQuestions();
      const query = state.search.trim().toLowerCase();
      const activeLevels = Object.keys(state.levelFilter).filter(function (k) { return state.levelFilter[k]; });

      return src.filter(function (q) {
        if (!state.texPreviewMode && !state.nguon && state.selectedLessonKey) {
          const ls = String(q.ls || '');
          const chKey = normalizeGradeCode(q.g) + String(q.s || '') + String(q.c || '');
          if (chKey + '-' + ls !== state.selectedLessonKey && ls !== state.selectedLessonKey) {
            return false;
          }
        }
        if (state.typeFilter !== 'ALL' && String(q.t || '').toUpperCase() !== state.typeFilter) {
          return false;
        }
        if (activeLevels.length > 0 && activeLevels.indexOf(String(q.lv || '').toUpperCase()) === -1) {
          return false;
        }
        if (state.tikzFilter === 'YES' && !q.hasTikz) return false;
        if (state.tikzFilter === 'NO' && q.hasTikz) return false;
        if (query && !skipText) {
          const hay = ((q.q || '') + ' ' + (q.id6 || '') + ' ' + (q.id || '') + ' ' + (q.p || '') + ' ' + (q.sol || '')).toLowerCase();
          if (hay.indexOf(query) === -1) return false;
        }
        return true;
      });
    }

    function getTypeCounts(baseQuestions) {
      const counts = { ALL: baseQuestions.length, TN: 0, DS: 0, TLN: 0, TL: 0 };
      for (let i = 0; i < baseQuestions.length; i++) {
        const t = String(baseQuestions[i].t || 'TL').toUpperCase();
        if (counts[t] != null) counts[t]++;
      }
      return counts;
    }

    function renderSidebarHtml() {
      const has = function (gc) { return getGradeCount(gc) > 0; };
      const bandGrades = (state.band === 'THPT' ? ['2', '1', '0'] : ['9', '8', '7', '6']).filter(has);
      const hasThcs = ['9', '8', '7', '6'].some(has);
      const chapters = buildChaptersForGrade(state.gradeCode);
      const tq = state.treeSearch.trim().toLowerCase();
      const visibleChapters = tq
        ? chapters.filter(function (ch) {
            if (ch.label.toLowerCase().indexOf(tq) !== -1 || ch.key.toLowerCase().indexOf(tq) !== -1) return true;
            return ch.lessons.some(function (ls) { return ls.label.toLowerCase().indexOf(tq) !== -1; });
          })
        : chapters;

      const totalPublished = (state.manifest && state.manifest.publishedQuestions) || 0;

      return (
        (state.mobileSidebarOpen ? '<div class="mst-sidebar-backdrop is-open" data-cb-toggle-sidebar="1"></div>' : '') +
        '<aside class="mst-sidebar' + (state.mobileSidebarOpen ? ' is-open' : '') + '">' +
          '<div class="mst-sidebar-head">' +
            '<div class="mst-sidebar-brand">' +
              '<i class="fa-solid fa-database"></i>' +
              '<div>' +
                '<div class="mst-sidebar-title">Chi-Bank</div>' +
                '<div class="mst-sidebar-sub">' + totalPublished.toLocaleString('vi-VN') + ' câu</div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="mst-icon-btn mst-mobile-only" data-cb-toggle-sidebar="1" title="Đóng mục lục" aria-label="Đóng mục lục">' +
              '<i class="fa-solid fa-xmark"></i>' +
            '</button>' +
          '</div>' +

          '<label class="mst-subject-pick"><span>Môn học</span><select data-cb-mon="1">' + subjectsOf(state.manifest).map(function (m) {
            return '<option value="' + esc(m.key) + '"' + (m.key === state.mon ? ' selected' : '') + '>' + esc(m.label) + ' (' + m.count.toLocaleString('vi-VN') + ')</option>';
          }).join('') + '</select></label>' +

          '<div class="mst-band-tabs' + (hasThcs ? '' : ' mst-hidden') + '" role="tablist">' +
            '<button type="button" class="mst-band-btn' + (state.band === 'THPT' ? ' is-active' : '') + '" data-cb-band="THPT">THPT 10–12</button>' +
            '<button type="button" class="mst-band-btn' + (state.band === 'THCS' ? ' is-active' : '') + '" data-cb-band="THCS">THCS 6–9</button>' +
          '</div>' +

          '<div class="mst-grade-pills">' +
            bandGrades.map(function (gc) {
              const gm = GRADE_META[gc];
              const cnt = getGradeCount(gc);
              return (
                '<button type="button" class="mst-grade-pill' + (state.gradeCode === gc ? ' is-active' : '') + '" data-cb-grade="' + gc + '">' +
                  '<span>' + gm.label + '</span>' +
                  '<span class="mst-tree-count">' + cnt + '</span>' +
                '</button>'
              );
            }).join('') +
          '</div>' +

          '<div class="mst-tree-search">' +
            '<i class="fa-solid fa-magnifying-glass"></i>' +
            '<input type="search" data-cb-tree-search="1" value="' + esc(state.treeSearch) + '" placeholder="Tìm chương, bài, dạng..." />' +
          '</div>' +

          '<nav class="mst-tree-list" aria-label="Mục lục chương trình">' +
            '<button type="button" class="mst-tree-node' + (state.selectedChapterKey === 'ALL' && !state.texPreviewMode && !state.nguon ? ' is-active' : '') + '" data-cb-chapter="ALL">' +
              '<span class="mst-tree-label"><i class="fa-solid fa-layer-group"></i> Tất cả ' + esc(subject().label) + ' ' + GRADE_META[state.gradeCode].num + '</span>' +
              '<span class="mst-tree-count">' + getGradeCount(state.gradeCode) + '</span>' +
            '</button>' +
            visibleChapters.map(function (ch) {
              const isSelected = !state.texPreviewMode && !state.nguon && state.selectedChapterKey === ch.key && !state.selectedLessonKey;
              const isExpanded = Boolean(state.expandedChapters[ch.key]);
              const hasLessons = ch.lessons.length > 0;
              return (
                '<div class="mst-tree-group">' +
                  '<button type="button" class="mst-tree-node' + (isSelected ? ' is-active' : '') + '" data-cb-chapter="' + esc(ch.key) + '">' +
                    '<span class="mst-tree-label">' +
                      (hasLessons ? '<i class="fa-solid fa-chevron-' + (isExpanded ? 'down' : 'right') + ' mst-tree-caret"></i> ' : '') +
                      esc(ch.label) +
                    '</span>' +
                    '<span class="mst-tree-count">' + ch.count + '</span>' +
                  '</button>' +
                  (hasLessons && isExpanded
                    ? '<div class="mst-tree-children">' + ch.lessons.map(function (ls) {
                        const lsFull = ch.key + '-' + ls.key;
                        const lsActive = !state.nguon && state.selectedChapterKey === ch.key && state.selectedLessonKey === lsFull;
                        return (
                          '<button type="button" class="mst-tree-node mst-tree-leaf' + (lsActive ? ' is-active' : '') + '" data-cb-chapter="' + esc(ch.key) + '" data-cb-lesson="' + esc(lsFull) + '">' +
                            '<span class="mst-tree-label">' + esc(ls.label) + '</span>' +
                            (ls.count ? '<span class="mst-tree-count">' + ls.count + '</span>' : '') +
                          '</button>'
                        );
                      }).join('') + '</div>'
                    : '') +
                '</div>'
              );
            }).join('') +
          '</nav>' +
        '</aside>'
      );
    }

    function renderRibbonHtml(allSourceCount, typeCounts) {
      return (
        '<div class="mst-ribbon">' +
          '<div class="mst-ribbon-row mst-ribbon-top">' +
            '<button type="button" class="mst-util-btn mst-mobile-only" data-cb-toggle-sidebar="1">' +
              '<i class="fa-solid fa-bars"></i> Mục lục' +
            '</button>' +
            '<div class="mst-ribbon-tabs" role="tablist">' +
              TYPE_TABS.map(function (tab) {
                return (
                  '<button type="button" class="mst-tab-btn' + (state.typeFilter === tab.key ? ' is-active' : '') + '" data-cb-type="' + tab.key + '">' +
                    tab.label + ' <span class="mst-tab-count">' + (typeCounts[tab.key] || 0) + '</span>' +
                  '</button>'
                );
              }).join('') +
            '</div>' +
            '<div class="mst-ribbon-actions">' +
              (coSua ? '<button type="button" class="mst-util-btn is-primary" data-cb-them="1"><i class="fa-solid fa-plus"></i> Thêm câu</button>' : '') +
              '<label class="mst-util-btn mst-tex-upload-btn" title="Tải file .tex từ máy tính để xem thử ngay dạng thẻ MST">' +
                '<i class="fa-solid fa-file-code"></i> Tải file .tex xem thử' +
                '<input type="file" accept=".tex,.txt" data-cb-tex-upload="1" style="display:none" />' +
              '</label>' +
            '</div>' +
          '</div>' +

          nguonHtml() +
          '<div class="mst-ribbon-row mst-ribbon-filters">' +
            '<div class="mst-level-chips">' +
              LEVEL_CHIPS.map(function (lv) {
                const active = Boolean(state.levelFilter[lv.key]);
                return (
                  '<button type="button" class="mst-level-chip' + (active ? ' is-active' : '') + '" data-cb-level="' + lv.key + '" title="' + lv.label + '">' +
                    '<span class="mst-dot mst-dot-' + lv.key + '"></span>' + lv.short +
                  '</button>'
                );
              }).join('') +
            '</div>' +

            '<div class="mst-tikz-filter">' +
              '<button type="button" class="mst-chip-btn' + (state.tikzFilter === 'YES' ? ' is-active' : '') + '" data-cb-tikz="YES"><i class="fa-solid fa-draw-polygon"></i> Có hình</button>' +
              '<button type="button" class="mst-chip-btn' + (state.tikzFilter === 'NO' ? ' is-active' : '') + '" data-cb-tikz="NO">Không hình</button>' +
            '</div>' +

            '<div class="mst-search-box">' +
              '<i class="fa-solid fa-magnifying-glass"></i>' +
              '<input type="search" class="mst-search-input" data-cb-search="1" value="' + esc(state.search) + '" placeholder="Tìm câu hỏi, ID6... (nhấn /)" />' +
            '</div>' +

            '<div class="mst-col-switcher" role="group" aria-label="Số cột">' +
              [1, 2, 3].map(function (n) {
                return '<button type="button" class="mst-col-btn' + (state.cols === n ? ' is-active' : '') + '" data-cb-cols="' + n + '">' + n + ' cột</button>';
              }).join('') +
            '</div>' +

            '<button type="button" class="mst-util-btn' + (state.showAllSol ? ' is-active' : '') + '" data-cb-toggle-all-sol="1">' +
              '<i class="fa-regular ' + (state.showAllSol ? 'fa-eye-slash' : 'fa-eye') + '"></i> ' +
              (state.showAllSol ? 'Ẩn lời giải' : 'Hiện lời giải') +
            '</button>' +
          '</div>' +
        '</div>'
      );
    }

    function renderBasketBarHtml() {
      if (!allowBasket || state.basket.size === 0) return '';
      const arr = Array.from(state.basket.values());
      const counts = { TN: 0, DS: 0, TLN: 0, TL: 0 };
      arr.forEach(function (q) {
        const t = String(q.t || 'TL').toUpperCase();
        if (counts[t] != null) counts[t]++;
      });
      return (
        '<div class="mst-basket-bar">' +
          '<div class="mst-basket-info">' +
            '<span class="mst-basket-count"><i class="fa-solid fa-basket-shopping"></i> Đã chọn <strong>' + arr.length + '</strong> câu</span>' +
            '<span class="mst-basket-breakdown">TN: ' + counts.TN + ' · ĐS: ' + counts.DS + ' · TLN: ' + counts.TLN + ' · TL: ' + counts.TL + '</span>' +
          '</div>' +
          '<div class="mst-basket-actions">' +
            '<button type="button" class="mst-util-btn" data-cb-basket-clear="1">Xóa chọn</button>' +
            '<button type="button" class="mst-util-btn" data-cb-basket-preview="1"><i class="fa-regular fa-eye"></i> Xem trước đề</button>' +
            '<button type="button" class="mst-util-btn" data-cb-basket-export-tex="1"><i class="fa-solid fa-download"></i> Xuất .tex</button>' +
            (typeof o.onPublishExam === 'function'
              ? '<button type="button" class="mst-util-btn is-primary" data-cb-basket-publish="1"><i class="fa-solid fa-cloud-arrow-up"></i> Đẩy lên Đề thi</button>'
              : '') +
          '</div>' +
        '</div>'
      );
    }

    function renderPreviewModalHtml() {
      if (!state.previewModalOpen) return '';
      return (
        '<div class="mst-modal-overlay is-open" data-cb-modal-backdrop="1">' +
          '<div class="mst-modal-dialog" role="dialog" aria-modal="true" aria-label="Xem trước đề thi">' +
            '<div class="mst-modal-head">' +
              '<h3><i class="fa-solid fa-file-lines"></i> Xem trước đề đã chọn (' + state.basket.size + ' câu)</h3>' +
              '<div class="mst-modal-head-actions">' +
                '<button type="button" class="mst-util-btn" data-cb-basket-export-tex="1"><i class="fa-solid fa-download"></i> Xuất .tex</button>' +
                (typeof o.onPublishExam === 'function'
                  ? '<button type="button" class="mst-util-btn is-primary" data-cb-basket-publish="1"><i class="fa-solid fa-cloud-arrow-up"></i> Đẩy lên Đề thi</button>'
                  : '') +
                '<button type="button" class="mst-icon-btn" data-cb-modal-close="1" title="Đóng"><i class="fa-solid fa-xmark"></i></button>' +
              '</div>' +
            '</div>' +
            '<div class="mst-modal-body" id="mstBasketPreviewBody"></div>' +
          '</div>' +
        '</div>'
      );
    }

    function render() {
      if (state.loading) {
        container.innerHTML =
          '<div class="mst-loading-state">' +
            '<i class="fa-solid fa-spinner fa-spin"></i> Đang tải Ngân hàng Chi-Bank...' +
          '</div>';
        return;
      }
      if (state.error && !state.texPreviewMode) {
        container.innerHTML =
          '<div class="mst-empty-state">' +
            '<i class="fa-solid fa-triangle-exclamation"></i>' +
            '<p>' + esc(state.error) + '</p>' +
            '<label class="mst-util-btn is-primary" style="margin-top:8px;cursor:pointer;">' +
              '<i class="fa-solid fa-file-code"></i> Tải file .tex xem thử' +
              '<input type="file" accept=".tex,.txt" data-cb-tex-upload="1" style="display:none" />' +
            '</label>' +
          '</div>';
        return;
      }

      const srcQuestions = getActiveSourceQuestions();
      const typeCounts = getTypeCounts(srcQuestions);
      const tr = trangDangXem();
      const filtered = tr.filtered, totalPages = tr.totalPages, startIdx = tr.startIdx, pageItems = tr.items;
      const needBodies = state.loadingShard || state.bodyError ? [] : tr.can;
      const searchNote = state.loadingShard || state.bodyError ? '' : tr.note;

      const texBannerHtml = state.texPreviewMode
        ? '<div class="mst-tex-banner">' +
            '<div><i class="fa-solid fa-file-code"></i> Đang xem thử file <strong>' + esc(state.texPreviewFilename) + '</strong> (' + state.texPreviewQuestions.length + ' câu)</div>' +
            '<div class="mst-tex-banner-actions">' +
              (typeof o.onPublishExam === 'function'
                ? '<button type="button" class="mst-util-btn is-primary" data-cb-publish-tex="1"><i class="fa-solid fa-cloud-arrow-up"></i> Đẩy đề này lên Đề thi</button>'
                : '') +
              '<button type="button" class="mst-util-btn" data-cb-exit-tex="1"><i class="fa-solid fa-arrow-left"></i> Quay lại Chi-Bank</button>' +
            '</div>' +
          '</div>'
        : '';

      let gridHtml = '';
      if (state.bodyError && !state.texPreviewMode) {
        gridHtml = '<div class="mst-empty-state"><i class="fa-solid fa-triangle-exclamation"></i><p>Không tải được câu hỏi. Kiểm tra mạng rồi thử lại.</p>' +
          '<button type="button" class="mst-util-btn is-primary" data-cb-retry="1">Thử lại</button></div>';
      } else if (state.loadingShard || needBodies.length) {
        gridHtml = '<div class="mst-loading-state"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải câu hỏi...</div>';
      } else if (pageItems.length === 0) {
        gridHtml = '<div class="mst-empty-state"><i class="fa-regular fa-folder-open"></i><p>' + (state.nguon && !srcQuestions.length
          ? { sua: 'Chưa sửa câu nào. Bấm “Sửa” ở chân một câu để bắt đầu.', an: 'Chưa ẩn câu nào.', them: 'Chưa có câu nào của bạn. Bấm “Thêm câu” để soạn.' }[state.nguon]
          : 'Không tìm thấy câu hỏi nào phù hợp bộ lọc hiện tại.') + '</p></div>';
      } else {
        gridHtml =
          '<div class="mst-grid cols-' + state.cols + '">' +
            pageItems.map(function (q, idx) {
              const hien = state.moGiai[q.id] == null ? state.showAllSol : state.moGiai[q.id];
              return root.MathRenderer.renderQuestionCardHtml(q, {
                index: startIdx + idx + 1,
                showSolution: hien,
                selected: state.basket.has(String(q.id)),
                topicLabel: state.nguon && !state.texPreviewMode ? duongCua(q) : '',
                footHtml: chanThe(q, hien),
                figBaseUrl: figBaseUrl,
                hasPdf: Boolean(o.onOpenPdf)
              });
            }).join('') +
          '</div>';
      }

      const paginationHtml = totalPages > 1
        ? '<div class="mst-pagination">' +
            '<button type="button" class="mst-util-btn" data-cb-page="' + (state.page - 1) + '"' + (state.page <= 1 ? ' disabled' : '') + '><i class="fa-solid fa-chevron-left"></i> Trước</button>' +
            '<span class="mst-page-info">Trang <strong>' + state.page + '</strong> / ' + totalPages + ' (' + filtered.length.toLocaleString('vi-VN') + ' câu)</span>' +
            '<button type="button" class="mst-util-btn" data-cb-page="' + (state.page + 1) + '"' + (state.page >= totalPages ? ' disabled' : '') + '>Sau <i class="fa-solid fa-chevron-right"></i></button>' +
          '</div>'
        : (filtered.length > 0
          ? '<div class="mst-pagination"><span class="mst-page-info">Hiển thị ' + filtered.length.toLocaleString('vi-VN') + ' câu hỏi</span></div>'
          : '');

      const cotCu = container.querySelector('.mst-sidebar');
      const cuonCot = cotCu ? cotCu.scrollTop : 0;
      container.innerHTML =
        '<div class="mst-workspace cb-root">' +
          renderSidebarHtml() +
          '<div class="mst-main">' +
            texBannerHtml +
            renderRibbonHtml(srcQuestions.length, typeCounts) +
            searchNote + gridHtml +
            paginationHtml +
          '</div>' +
        '</div>' +
        renderBasketBarHtml() +
        renderPreviewModalHtml();
      if (cuonCot) container.querySelector('.mst-sidebar').scrollTop = cuonCot;

      if (root.MathRenderer && root.MathRenderer.renderMathInElementSafe) {
        root.MathRenderer.renderMathInElementSafe(container);
      }

      if (needBodies.length) fetchBodies(needBodies);
      else if (!state.texPreviewMode && !state.bodyError) loadBodies(filtered.slice(startIdx + PAGE_SIZE, startIdx + 2 * PAGE_SIZE)).catch(function () { /* trang kế, tải lại khi mở */ });

      if (state.previewModalOpen) {
        const bodyEl = container.querySelector('#mstBasketPreviewBody');
        if (bodyEl && root.MathRenderer) {
          const assembled = assembleExamPayload(Array.from(state.basket.values()), {
            grade: GRADE_META[state.gradeCode] ? GRADE_META[state.gradeCode].num : 12
          });
          root.MathRenderer.renderExamQuestionView(bodyEl, assembled.questions, {
            cols: 1,
            showSolution: true,
            figBaseUrl: figBaseUrl,
            hasPdf: false
          });
        }
      }
    }

    function findQuestionById(qid) {
      const idStr = String(qid);
      if (state.basket.has(idStr)) return state.basket.get(idStr);
      const src = getActiveSourceQuestions();
      for (let i = 0; i < src.length; i++) {
        if (String(src[i].id) === idStr) return src[i];
      }
      return null;
    }

    function handleClick(ev) {
      const t = ev.target;

      if (coSua && handleSua(t)) return;
      if (t.closest('[data-cb-toggle-sidebar]')) {
        state.mobileSidebarOpen = !state.mobileSidebarOpen;
        render();
        return;
      }
      const bandBtn = t.closest('[data-cb-band]');
      if (bandBtn) {
        state.band = bandBtn.getAttribute('data-cb-band');
        state.gradeCode = state.band === 'THPT' ? '2' : '9';
        state.selectedChapterKey = 'ALL';
        state.selectedLessonKey = '';
        state.nguon = '';
        state.texPreviewMode = false;
        loadCurrentSelectionQuestions();
        return;
      }
      const gradeBtn = t.closest('[data-cb-grade]');
      if (gradeBtn) {
        state.gradeCode = gradeBtn.getAttribute('data-cb-grade');
        state.selectedChapterKey = 'ALL';
        state.selectedLessonKey = '';
        state.nguon = '';
        state.texPreviewMode = false;
        state.mobileSidebarOpen = false;
        loadCurrentSelectionQuestions();
        return;
      }
      const lessonBtn = t.closest('[data-cb-lesson]');
      if (lessonBtn) {
        const chKey = lessonBtn.getAttribute('data-cb-chapter');
        const lsKey = lessonBtn.getAttribute('data-cb-lesson');
        const needReload = state.selectedChapterKey !== chKey || state.texPreviewMode || state.nguon;
        state.nguon = '';
        state.texPreviewMode = false;
        state.selectedChapterKey = chKey;
        state.selectedLessonKey = lsKey;
        state.page = 1;
        state.mobileSidebarOpen = false;
        if (needReload) loadCurrentSelectionQuestions();
        else render();
        return;
      }
      const chapBtn = t.closest('[data-cb-chapter]');
      if (chapBtn) {
        const chKey = chapBtn.getAttribute('data-cb-chapter');
        const wasOpen = Boolean(state.expandedChapters[chKey]);
        state.expandedChapters[chKey] = !wasOpen;
        // Bấm lại chương đang xem chỉ để mở / thu gọn, không tải lại câu hỏi
        if (!state.texPreviewMode && !state.nguon && state.selectedChapterKey === chKey && !state.selectedLessonKey && chKey !== 'ALL') {
          render();
          return;
        }
        state.texPreviewMode = false;
        state.nguon = '';
        state.selectedChapterKey = chKey;
        state.selectedLessonKey = '';
        state.mobileSidebarOpen = false;
        loadCurrentSelectionQuestions();
        return;
      }
      const typeBtn = t.closest('[data-cb-type]');
      if (typeBtn) {
        state.typeFilter = typeBtn.getAttribute('data-cb-type');
        state.page = 1;
        render();
        return;
      }
      const lvBtn = t.closest('[data-cb-level]');
      if (lvBtn) {
        const k = lvBtn.getAttribute('data-cb-level');
        state.levelFilter[k] = !state.levelFilter[k];
        state.page = 1;
        render();
        return;
      }
      const tikzBtn = t.closest('[data-cb-tikz]');
      if (tikzBtn) {
        const val = tikzBtn.getAttribute('data-cb-tikz');
        state.tikzFilter = state.tikzFilter === val ? 'ALL' : val;
        state.page = 1;
        render();
        return;
      }
      const colBtn = t.closest('[data-cb-cols]');
      if (colBtn) {
        state.cols = parseInt(colBtn.getAttribute('data-cb-cols'), 10) || 2;
        render();
        return;
      }
      if (t.closest('[data-cb-toggle-all-sol]')) {
        state.showAllSol = !state.showAllSol;
        state.moGiai = {};
        render();
        return;
      }
      if (t.closest('[data-cb-retry]')) { loadCurrentSelectionQuestions(); return; }
      const pageBtn = t.closest('[data-cb-page]');
      if (pageBtn && !pageBtn.disabled) {
        state.page = Math.max(1, parseInt(pageBtn.getAttribute('data-cb-page'), 10) || 1);
        render();
        container.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const solToggle = t.closest('[data-mst-toggle-sol]');
      if (solToggle && root.MathRenderer) {
        const card = solToggle.closest('.mst-qcard');
        if (card) {
          const mo = !card.classList.contains('is-sol-open');
          state.moGiai[card.getAttribute('data-qid')] = mo;
          root.MathRenderer.setCardSolutionVisible(card, mo);
        }
        return;
      }
      const selToggle = t.closest('[data-mst-toggle-select]');
      if (selToggle) {
        const qid = selToggle.getAttribute('data-mst-toggle-select');
        if (state.basket.has(qid)) {
          state.basket.delete(qid);
        } else {
          const q = findQuestionById(qid);
          if (q) state.basket.set(qid, q);
        }
        render();
        return;
      }
      if (t.closest('[data-cb-basket-clear]')) {
        state.basket.clear();
        state.previewModalOpen = false;
        render();
        return;
      }
      if (t.closest('[data-cb-basket-preview]')) {
        state.previewModalOpen = true;
        render();
        return;
      }
      if (t.closest('[data-cb-modal-close]') || (t.hasAttribute && t.hasAttribute('data-cb-modal-backdrop'))) {
        state.previewModalOpen = false;
        render();
        return;
      }
      if (t.closest('[data-cb-basket-export-tex]')) {
        const gradeNum = GRADE_META[state.gradeCode] ? GRADE_META[state.gradeCode].num : 12;
        const tex = exportQuestionsToTex(Array.from(state.basket.values()), {
          title: 'Đề ' + subject().label + ' ' + gradeNum + ' từ Chi-Bank (' + state.basket.size + ' câu)'
        });
        triggerDownloadText('chibank_' + subject().key + gradeNum + '_' + state.basket.size + 'cau.tex', tex);
        return;
      }
      if (t.closest('[data-cb-basket-publish]') && typeof o.onPublishExam === 'function') {
        const gradeNum = GRADE_META[state.gradeCode] ? GRADE_META[state.gradeCode].num : 12;
        const assembled = assembleExamPayload(Array.from(state.basket.values()), {
          title: 'Đề ' + subject().label + ' ' + gradeNum + ' (Chi-Bank · ' + state.basket.size + ' câu)',
          grade: gradeNum
        });
        o.onPublishExam(assembled);
        return;
      }
      if (t.closest('[data-cb-exit-tex]')) {
        state.texPreviewMode = false;
        state.page = 1;
        render();
        return;
      }
      if (t.closest('[data-cb-publish-tex]') && typeof o.onPublishExam === 'function') {
        const assembled = assembleExamPayload(state.texPreviewQuestions, {
          title: state.texPreviewFilename.replace(/\.tex$/i, ''),
          grade: GRADE_META[state.gradeCode] ? GRADE_META[state.gradeCode].num : 12
        });
        o.onPublishExam(assembled);
        return;
      }
      const pdfBtn = t.closest('[data-mst-action="open-pdf"]');
      if (pdfBtn && typeof o.onOpenPdf === 'function') {
        const card = pdfBtn.closest('.mst-qcard');
        const q = card ? findQuestionById(card.getAttribute('data-qid')) : null;
        o.onOpenPdf(q);
      }
    }

    function handleInput(ev) {
      const searchEl = ev.target.closest('[data-cb-search]');
      if (searchEl) {
        state.search = searchEl.value;
        state.page = 1;
        const caret = searchEl.selectionStart;
        render();
        const next = container.querySelector('[data-cb-search]');
        if (next) {
          next.focus();
          if (typeof caret === 'number') next.setSelectionRange(caret, caret);
        }
        return;
      }
      const treeEl = ev.target.closest('[data-cb-tree-search]');
      if (treeEl) {
        state.treeSearch = treeEl.value;
        const caret = treeEl.selectionStart;
        render();
        const next = container.querySelector('[data-cb-tree-search]');
        if (next) {
          next.focus();
          if (typeof caret === 'number') next.setSelectionRange(caret, caret);
        }
      }
    }

    function handleChange(ev) {
      const monSel = ev.target.closest('[data-cb-mon]');
      if (monSel) {
        state.mon = monSel.value;
        const has = ['2', '1', '0', '9', '8', '7', '6'].filter(function (g) { return getGradeCount(g) > 0; });
        if (has.indexOf(state.gradeCode) < 0) state.gradeCode = has[0] || '2';
        state.band = GRADE_META[state.gradeCode].band;
        state.selectedChapterKey = 'ALL';
        state.selectedLessonKey = '';
        state.nguon = '';
        state.texPreviewMode = false;
        loadCurrentSelectionQuestions();
        return;
      }
      const fileInp = ev.target.closest('[data-cb-tex-upload]');
      if (!fileInp || !fileInp.files || !fileInp.files[0]) return;
      const file = fileInp.files[0];
      const reader = new FileReader();
      reader.onload = function () {
        const raw = String(reader.result || '');
        if (!root.TexQuestionParser) {
          state.error = 'Chưa nạp TexQuestionParser.';
          render();
          return;
        }
        const parsed = root.TexQuestionParser.parseTexQuestions(raw, { idPrefix: 'upload' });
        state.texPreviewMode = true;
        state.texPreviewFilename = file.name;
        state.texPreviewQuestions = parsed;
        state.typeFilter = 'ALL';
        state.levelFilter = {};
        state.tikzFilter = 'ALL';
        state.search = '';
        state.page = 1;
        render();
      };
      reader.readAsText(file, 'utf-8');
    }

    function handleKeydown(ev) {
      if (sua() && sua().dangMo && sua().dangMo()) return;
      if (ev.key === '/' && document.activeElement && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
        const searchEl = container.querySelector('[data-cb-search]');
        if (searchEl && container.offsetParent !== null) {
          ev.preventDefault();
          searchEl.focus();
        }
      } else if (ev.key === 'Escape' && state.previewModalOpen) {
        state.previewModalOpen = false;
        render();
      }
    }

    // Clean up prior handlers if remounted
    if (container._cbCleanup) container._cbCleanup();
    container.addEventListener('click', handleClick);
    container.addEventListener('input', handleInput);
    container.addEventListener('change', handleChange);
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', handleKeydown);
    }
    container._cbCleanup = function () {
      container.removeEventListener('click', handleClick);
      container.removeEventListener('input', handleInput);
      container.removeEventListener('change', handleChange);
      if (typeof document !== 'undefined') {
        document.removeEventListener('keydown', handleKeydown);
      }
    };

    const ban = { capNhat: capNhatTaiCho, toiCau: toiCau };
    _song = ban;
    render();

    // Load manifest & initial grade
    if (state.manifest && !state.loadingShard && !state.bodyError) {
      if (state.phien !== phienNay()) capNhatTaiCho();
    } else fetchManifest(manifestUrl)
      .then(function (manifest) {
        if (!alive) return null;
        state.manifest = manifest;
        state.loading = false;
        state.error = '';
        return loadCurrentSelectionQuestions(true);
      })
      .catch(function (err) {
        if (!alive) return;
        state.loading = false;
        state.error = err.message || 'Không tải được Ngân hàng Chi-Bank.';
        render();
      });

    return {
      refresh: render,
      /** Đang mở hộp sửa câu thì trang chính đừng tự vẽ lại */
      isBusy: function () { return Boolean(coSua && sua().dangMo()); },
      getBasket: function () { return Array.from(state.basket.values()); },
      clearBasket: function () { state.basket.clear(); render(); },
      previewLocalTex: function (rawTex, filename) {
        if (!root.TexQuestionParser) return [];
        const parsed = root.TexQuestionParser.parseTexQuestions(rawTex, { idPrefix: 'preview' });
        state.texPreviewMode = true;
        state.texPreviewFilename = filename || 'de_xem_thu.tex';
        state.texPreviewQuestions = parsed;
        state.page = 1;
        render();
        return parsed;
      },
      destroy: function () {
        alive = false;
        if (_song === ban) _song = null;
        if (container._cbCleanup) container._cbCleanup();
        // Còn đang gõ dở thì giữ hộp sửa câu lại, trang chính có vẽ lại cũng không mất chữ
        setTimeout(function () { if (!_song && sua() && sua().dongNeuChuaGo) sua().dongNeuChuaGo(); }, 0);
      }
    };
  }

  return {
    mount: mount,
    fetchManifest: fetchManifest,
    loadChapter: loadChapter,
    loadBodies: loadBodies, loadPapers: loadPapers, loadPaper: loadPaper, loadDgnl: loadDgnl, timCau: timCau,
    isLoaded: isLoaded,
    subjectsOf: subjectsOf,
    inOrder: inOrder,
    exportQuestionsToTex: exportQuestionsToTex,
    assembleExamPayload: assembleExamPayload,
    forget: function () { _nho.clear(); }
  };
}));
