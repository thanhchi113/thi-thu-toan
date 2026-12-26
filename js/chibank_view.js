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

  async function fetchManifest(manifestUrl) {
    if (_manifestCache.has(manifestUrl)) return _manifestCache.get(manifestUrl);
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Không tải được manifest Chi-Bank (' + res.status + ')');
    const data = await res.json();
    _manifestCache.set(manifestUrl, data);
    return data;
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

  /** Danh sách câu của một chương, chưa có nội dung. Cùng một chương luôn trả cùng một mảng. */
  function loadChapter(baseDir, manifest, key) {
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

  /** Câu hỏi của một đề, đã có đủ nội dung. Mã câu giống mã ở phần luyện theo bài nên dùng chung kết quả đã làm. */
  async function loadPaper(baseDir, paper) {
    return (await fetchJson(baseDir + '/d/' + paper.id + '.json?v=' + paper.v)).map(function (b) {
      const m = /^(.)(.)(.)\.(.+)$/.exec(b.b || '') || [];
      return fillBody({
        id: 'cb_' + b.id, id6: '', g: m[1] || '', s: m[2] || '', c: m[3] || '', ls: m[4] || '', tp: b.tp || '_',
        lv: b.lv, t: b.t, hasTikz: Boolean(b.figs)
      }, b, baseDir);
    });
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
   */
  function mount(container, opts) {
    if (!container) return null;
    const o = opts || {};
    const manifestUrl = o.manifestUrl || 'bank/manifest.json';
    const baseDir = resolveBaseDir(manifestUrl);
    const figBaseUrl = o.figBaseUrl || (baseDir + '/figs');
    const allowBasket = o.allowBasket !== false;

    const state = {
      loading: true,
      loadingShard: false,
      error: '',
      manifest: null,
      mon: 'toan',
      band: 'THPT',
      gradeCode: '2',
      selectedChapterKey: 'ALL', // e.g. '2D1' or 'ALL'
      selectedLessonKey: '',     // e.g. '2D1-2' or ''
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
    };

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
    async function loadCurrentSelectionQuestions() {
      if (!state.manifest) return;
      const id = ++loadId;
      state.loadingShard = true;
      state.bodyError = false;
      render();
      try {
        const keys = state.selectedChapterKey === 'ALL'
          ? buildChaptersForGrade(state.gradeCode).map(function (ch) { return ch.key; })
          : [state.selectedChapterKey];
        const results = await Promise.all(keys.map(function (k) { return loadChapter(baseDir, state.manifest, k); }));
        if (id !== loadId) return;
        state.loadedQuestions = [].concat.apply([], results);
        state.page = 1;
      } catch (_) {
        if (id !== loadId) return;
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
        if (id === bodyJob && !state.destroyed) renderKeepFocus();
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

    /** skipText: bỏ qua ô tìm kiếm, để biết cần tải nội dung của những câu nào */
    function getFilteredQuestions(skipText) {
      const src = getActiveSourceQuestions();
      const query = state.search.trim().toLowerCase();
      const activeLevels = Object.keys(state.levelFilter).filter(function (k) { return state.levelFilter[k]; });

      return src.filter(function (q) {
        if (!state.texPreviewMode && state.selectedLessonKey) {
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
        '<aside class="mst-sidebar' + (state.mobileSidebarOpen ? ' is-open' : '') + '">' +
          '<div class="mst-sidebar-head">' +
            '<div class="mst-sidebar-brand">' +
              '<i class="fa-solid fa-database"></i>' +
              '<div>' +
                '<div class="mst-sidebar-title">Chi-Bank</div>' +
                '<div class="mst-sidebar-sub">' + totalPublished.toLocaleString('vi-VN') + ' câu</div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="mst-icon-btn mst-mobile-only" data-cb-toggle-sidebar="1" title="Đóng mục lục">' +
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
            '<button type="button" class="mst-tree-node' + (state.selectedChapterKey === 'ALL' && !state.texPreviewMode ? ' is-active' : '') + '" data-cb-chapter="ALL">' +
              '<span class="mst-tree-label"><i class="fa-solid fa-layer-group"></i> Tất cả ' + esc(subject().label) + ' ' + GRADE_META[state.gradeCode].num + '</span>' +
              '<span class="mst-tree-count">' + getGradeCount(state.gradeCode) + '</span>' +
            '</button>' +
            visibleChapters.map(function (ch) {
              const isSelected = !state.texPreviewMode && state.selectedChapterKey === ch.key && !state.selectedLessonKey;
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
                        const lsActive = state.selectedChapterKey === ch.key && state.selectedLessonKey === lsFull;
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
              '<label class="mst-util-btn mst-tex-upload-btn" title="Tải file .tex từ máy tính để xem thử ngay dạng thẻ MST">' +
                '<i class="fa-solid fa-file-code"></i> Tải file .tex xem thử' +
                '<input type="file" accept=".tex,.txt" data-cb-tex-upload="1" style="display:none" />' +
              '</label>' +
            '</div>' +
          '</div>' +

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
      const filtered = getFilteredQuestions();
      const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
      if (state.page > totalPages) state.page = totalPages;
      const startIdx = (state.page - 1) * PAGE_SIZE;
      const pageItems = filtered.slice(startIdx, startIdx + PAGE_SIZE);

      // Nội dung chỉ tải khi cần: cả mục nếu đang tìm chữ, còn lại là trang đang xem và trang kế
      let needBodies = [];
      let searchNote = '';
      if (!state.texPreviewMode && !state.loadingShard && !state.bodyError) {
        if (state.search.trim()) {
          const scope = getFilteredQuestions(true);
          if (scope.length <= SEARCH_MAX) needBodies = scope.filter(function (q) { return !isLoaded(q); });
          else searchNote = '<p class="mst-muted">Mục này có ' + scope.length.toLocaleString('vi-VN') + ' câu nên chỉ tìm theo ID. Chọn một bài để tìm cả trong nội dung.</p>';
        }
        if (!needBodies.length) needBodies = pageItems.filter(function (q) { return !isLoaded(q); });
      }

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
        gridHtml = '<div class="mst-empty-state"><i class="fa-regular fa-folder-open"></i><p>Không tìm thấy câu hỏi nào phù hợp bộ lọc hiện tại.</p></div>';
      } else {
        gridHtml =
          '<div class="mst-grid cols-' + state.cols + '">' +
            pageItems.map(function (q, idx) {
              return root.MathRenderer.renderQuestionCardHtml(q, {
                index: startIdx + idx + 1,
                showSolution: state.showAllSol,
                selectable: allowBasket,
                selected: state.basket.has(String(q.id)),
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

      container.innerHTML =
        '<div class="mst-workspace">' +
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
        state.texPreviewMode = false;
        loadCurrentSelectionQuestions();
        return;
      }
      const gradeBtn = t.closest('[data-cb-grade]');
      if (gradeBtn) {
        state.gradeCode = gradeBtn.getAttribute('data-cb-grade');
        state.selectedChapterKey = 'ALL';
        state.selectedLessonKey = '';
        state.texPreviewMode = false;
        state.mobileSidebarOpen = false;
        loadCurrentSelectionQuestions();
        return;
      }
      const lessonBtn = t.closest('[data-cb-lesson]');
      if (lessonBtn) {
        const chKey = lessonBtn.getAttribute('data-cb-chapter');
        const lsKey = lessonBtn.getAttribute('data-cb-lesson');
        const needReload = state.selectedChapterKey !== chKey || state.texPreviewMode;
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
        if (!state.texPreviewMode && state.selectedChapterKey === chKey && !state.selectedLessonKey && chKey !== 'ALL') {
          render();
          return;
        }
        state.texPreviewMode = false;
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
          root.MathRenderer.setCardSolutionVisible(card, !card.classList.contains('is-sol-open'));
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

    render();

    // Load manifest & initial grade
    fetchManifest(manifestUrl)
      .then(function (manifest) {
        state.manifest = manifest;
        state.loading = false;
        return loadCurrentSelectionQuestions();
      })
      .catch(function (err) {
        state.loading = false;
        state.error = err.message || 'Không tải được Ngân hàng Chi-Bank.';
        render();
      });

    return {
      refresh: render,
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
        state.destroyed = true;
        if (container._cbCleanup) container._cbCleanup();
      }
    };
  }

  return {
    mount: mount,
    fetchManifest: fetchManifest,
    loadChapter: loadChapter,
    loadBodies: loadBodies, loadPapers: loadPapers, loadPaper: loadPaper,
    isLoaded: isLoaded,
    subjectsOf: subjectsOf,
    inOrder: inOrder,
    exportQuestionsToTex: exportQuestionsToTex,
    assembleExamPayload: assembleExamPayload
  };
}));
