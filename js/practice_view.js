/**
 * PracticeView: mục "Luyện tập" của học sinh.
 * Mục lục Lớp → Chương → Bài → Dạng mở/gọn được, làm từng câu và chấm ngay, thi thử có đồng hồ.
 * Có thêm mục đề giữa kì, cuối kì: chọn nguyên một đề để thi có giờ hoặc làm từng câu.
 * Dùng chung kho câu hỏi với ChiBankView. Kết quả chỉ lưu trên máy của học sinh, không gửi lên máy chủ.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.PracticeView = factory(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const GRADES = [['2', 12], ['1', 11], ['0', 10], ['9', 9], ['8', 8], ['7', 7], ['6', 6]];
  const TYPES = [['ALL', 'Tất cả'], ['TN', 'Trắc nghiệm'], ['DS', 'Đúng sai'], ['TLN', 'Trả lời ngắn'], ['TL', 'Tự luận']];
  const LEVELS = [['N', 'NB', 'Nhận biết'], ['H', 'TH', 'Thông hiểu'], ['V', 'VD', 'Vận dụng'], ['C', 'VDC', 'Vận dụng cao']];
  const STATUSES = [['ALL', 'Tất cả câu'], ['NEW', 'Chưa làm'], ['BAD', 'Làm sai']];
  const PARTS = [['TN', 'Phần I. Trắc nghiệm nhiều lựa chọn'], ['DS', 'Phần II. Trắc nghiệm đúng sai'], ['TLN', 'Phần III. Trả lời ngắn']];
  const EXAM_PARTS = PARTS.concat([['TL', 'Tự luận (làm ra giấy, xem lời giải sau khi nộp)']]);
  const TERMS = [['GK1', 'Giữa kì 1'], ['CK1', 'Cuối kì 1'], ['GK2', 'Giữa kì 2'], ['CK2', 'Cuối kì 2']];
  const PAPER_STEP = 24;
  const PAPER_SORTS = [['moi', 'Năm mới nhất'], ['cu', 'Năm cũ nhất'], ['chua', 'Chưa làm trước'], ['nhieu', 'Nhiều câu nhất'], ['ten', 'Tên A → Z']];
  const SORTS = [['bai', 'Theo bài học'], ['moi', 'Năm mới nhất'], ['cu', 'Năm cũ nhất'], ['de', 'Dễ đến khó'], ['kho', 'Khó đến dễ']];
  const SIZES = [10, 20, 50];
  const PRESETS = [
    { ten: 'Đề nhanh', n: { TN: 6, DS: 1, TLN: 3 }, phut: 15 },
    { ten: 'Đề vừa', n: { TN: 8, DS: 2, TLN: 4 }, phut: 45 },
    { ten: 'Cấu trúc thi THPT', n: { TN: 12, DS: 4, TLN: 6 }, phut: 90 }
  ];
  const LETTERS = ['A', 'B', 'C', 'D'];
  const SUBS = ['a', 'b', 'c', 'd'];
  const HISTORY_MAX = 20;

  // Trang chính vẽ lại toàn bộ khi có dữ liệu mới, nên trạng thái phải sống ngoài mỗi lần mount
  const _memory = new Map();

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  }

  // ---------- Mục lục ----------

  function bank() { return root.ChiBankView || require('./chibank_view.js'); }

  /**
   * Ẩn, đổi tên, đổi thứ tự môn theo cài đặt của giáo viên: {an: [mã môn], ten: {mã: tên}, thuTu: [mã]}.
   * Ẩn hết thì vẫn giữ lại môn đầu, trừ khi duocHet (danh sách đề có thể trống).
   */
  function chonMon(list, mon, duocHet) {
    const m = mon && typeof mon === 'object' ? mon : {};
    const thuTu = Array.isArray(m.thuTu) ? m.thuTu : [], an = Array.isArray(m.an) ? m.an : [];
    const cho = function (x) { const i = thuTu.indexOf(x.key); return i < 0 ? thuTu.length : i; };
    const xep = list.map(function (x) {
      const ten = m.ten && Object.prototype.hasOwnProperty.call(m.ten, x.key) && typeof m.ten[x.key] === 'string' ? m.ten[x.key].trim() : '';
      return ten ? Object.assign({}, x, { label: ten, doiTen: true }) : x;
    }).sort(function (a, b) { return cho(a) - cho(b); });
    const hien = xep.filter(function (x) { return an.indexOf(x.key) < 0; });
    return hien.length || duocHet ? hien : xep.slice(0, 1);
  }

  /** Mục lục của một môn → [{key, label, count, groups: [{label, chapters: [{key, label, count, lessons: [{key, label, count, topics}]}]}]}] */
  function buildMenu(manifest, monKey) {
    const kids = bank().inOrder;
    const list = bank().subjectsOf(manifest);
    const mon = list.find(function (m) { return m.key === monKey; }) || list[0];
    return GRADES.filter(function (g) { return mon.tree[g[0]]; }).map(function (g) {
      const node = mon.tree[g[0]];
      return {
        // Toán: "2". Môn khác kèm chữ cái của môn: "2L"
        key: mon.key === 'toan' ? g[0] : g[0] + kids(node.subjects)[0], num: g[1], label: 'Lớp ' + g[1], count: node.count || 0,
        groups: kids(node.subjects).map(function (s) {
          const sub = node.subjects[s];
          return {
            label: sub.label || '',
            chapters: kids(sub.chapters).map(function (ck) {
              const ch = sub.chapters[ck];
              return {
                key: ck, label: ch.label || ck, count: ch.count || 0,
                lessons: kids(ch.lessons).map(function (lk) {
                  const ls = ch.lessons[lk];
                  return {
                    key: ck + '-' + lk, label: ls.label || ('Bài ' + lk), count: ls.count || 0,
                    topics: kids(ls.topics).map(function (tk) {
                      const t = ls.topics[tk];
                      return { key: ck + '-' + lk + '-' + tk, label: t.label || ('Dạng ' + tk), count: t.count || 0 };
                    })
                  };
                })
              };
            })
          };
        })
      };
    });
  }

  /** Đường đi tới một mục: [lớp, chương, bài, dạng] (phần nào không có thì dừng) */
  function findPath(menu, key) {
    const part = String(key || '').split('-');
    const g = menu.find(function (x) { return part[0] !== '' && part[0].slice(0, x.key.length) === x.key; });
    if (!g) return [];
    const path = [g];
    if (part[0].length < 3) return path;
    let ch = null;
    g.groups.forEach(function (gr) { gr.chapters.forEach(function (c) { if (c.key === part[0]) ch = c; }); });
    if (!ch) return path;
    path.push(ch);
    const ls = part[1] != null && ch.lessons.find(function (l) { return l.key === part[0] + '-' + part[1]; });
    if (!ls) return path;
    path.push(ls);
    const tp = part[2] != null && ls.topics.find(function (t) { return t.key === key; });
    if (tp) path.push(tp);
    return path;
  }

  function matchesKey(q, key) {
    const part = String(key).split('-');
    const ck = String(q.g) + String(q.s || '') + String(q.c || '');
    if (part[0].length === 1) return ck[0] === part[0] && /[DHCGKTX]/.test(ck[1]); // cả lớp của môn Toán
    if (part[0].length < 3) return ck.slice(0, part[0].length) === part[0];
    return ck === part[0] && (part[1] == null || String(q.ls) === part[1]) && (part[2] == null || String(q.tp) === part[2]);
  }

  // ---------- Chấm ----------

  // grading.js khai báo bằng const nên trong trình duyệt nó không nằm trên window
  function grading() { return typeof GradingSystem !== 'undefined' ? GradingSystem : root.GradingSystem; }
  function typeOf(q) { return String((q && q.t) || 'TL').toUpperCase(); }
  function isTrue(c) { return Boolean(c && (c.ok || c.isTrue)); }
  function cleanShort(sa) {
    return String(sa == null ? '' : sa).replace(/\$/g, '').replace(/\{,\}/g, ',').replace(/\\,/g, '').trim();
  }

  /** Câu máy chấm được. Tự luận và câu thiếu đáp án rõ ràng thì chỉ xem lời giải. */
  function canGrade(q) {
    const t = typeOf(q);
    if (typeof q.q !== 'string' && q.gr != null) return q.gr === 1; // chưa tải nội dung: theo mục lục
    const ch = Array.isArray(q.ch) ? q.ch : [];
    if (t === 'TN') return ch.length === 4 && ch.filter(isTrue).length === 1;
    if (t === 'DS') return ch.length === 4;
    if (t === 'TLN') return /^[-\u2212]?\d+([.,]\d+)?(\/\d+)?$/.test(cleanShort(q.sa));
    return false;
  }

  function hasAnswer(q, a) {
    const t = typeOf(q);
    if (t === 'DS') return Boolean(a) && SUBS.some(function (s) { return typeof a[s] === 'boolean'; });
    return typeof a === 'string' && a.trim() !== '';
  }

  /** {ok, ratio, right}: ratio là phần điểm được hưởng (câu đúng sai tính 0 / 0,1 / 0,25 / 0,5 / 1) */
  function gradeOne(q, a) {
    const t = typeOf(q);
    if (!canGrade(q)) return { ok: false, ratio: 0, right: 0 };
    if (t === 'TN') {
      const ok = LETTERS[q.ch.findIndex(isTrue)] === a;
      return { ok: ok, ratio: ok ? 1 : 0, right: ok ? 1 : 0 };
    }
    if (t === 'DS') {
      let n = 0;
      SUBS.forEach(function (s, i) { if (a && typeof a[s] === 'boolean' && a[s] === isTrue(q.ch[i])) n++; });
      return { ok: n === 4, ratio: grading().part2Scale[n], right: n };
    }
    const ok = hasAnswer(q, a) && grading().isShortAnsMatch(a, cleanShort(q.sa));
    return { ok: ok, ratio: ok ? 1 : 0, right: ok ? 1 : 0 };
  }

  function weightOf(q) {
    const w = grading().defaultPerQuestion;
    return { TN: w.part1, DS: w.part2, TLN: w.part3 }[typeOf(q)] || 0;
  }

  /** Điểm quy về thang 10 theo tỉ trọng của đề thi THPT */
  function gradeExam(questions, answers) {
    const parts = {};
    let got = 0, max = 0;
    questions.filter(canGrade).forEach(function (q) {
      const t = typeOf(q), w = weightOf(q), r = gradeOne(q, answers[q.id]);
      const p = parts[t] || (parts[t] = { n: 0, ok: 0, got: 0, max: 0 });
      p.n++; p.max += w; p.got += w * r.ratio; if (r.ok) p.ok++;
      got += w * r.ratio; max += w;
    });
    return { score: max ? Math.round(got / max * 1000) / 100 : 0, parts: parts };
  }

  // ---------- Đề đánh giá năng lực ----------

  /** Mỗi câu một điểm, câu đúng sai phải đúng cả 4 ý → {ok, n, phan: {mã phần: {ok, n}}} */
  function gradeParts(questions, answers) {
    const r = { ok: 0, n: 0, phan: {} };
    questions.filter(canGrade).forEach(function (q) {
      const p = r.phan[q.ph] || (r.phan[q.ph] = { ok: 0, n: 0 });
      const ok = gradeOne(q, answers[q.id]).ok ? 1 : 0;
      p.n++; r.n++; p.ok += ok; r.ok += ok;
    });
    return r;
  }

  /** Phần tự chọn: bấm thêm hoặc bớt một phần. Phần riêng (Tiếng Anh của HSA) thay cho cả nhóm. */
  function toggleElective(ky, chon, k) {
    const c = ky.chon;
    if (k === c.rieng) return [k];
    const con = chon.filter(function (x) { return x !== c.rieng && x !== k; });
    return chon.indexOf(k) >= 0 ? con : con.concat(k).slice(-c.so);
  }

  /** Các phần phải làm khi thi cả đề; null khi chưa chọn đủ phần tự chọn */
  function examParts(ky, chon) {
    if (ky.chon && !(chon.length === ky.chon.so || (chon.length === 1 && chon[0] === ky.chon.rieng))) return null;
    return ky.phan.filter(function (p) { return !p.nhom || chon.indexOf(p.k) >= 0; });
  }

  /** Lọc danh sách đề. f: {mon, lop, ki, nam, text}; nam là '2026-2027', hoặc '-' cho đề không gắn với năm nào; mục nào để trống thì không lọc. Tìm không cần dấu, đủ mọi từ. */
  function filterPapers(papers, f) {
    const words = fold(f.text).split(/\s+/).filter(Boolean);
    return papers.filter(function (p) {
      const name = words.length ? fold(p.ten + ' ' + p.nam) : '';
      return (!f.mon || p.mon === f.mon) && (!f.lop || p.lop === f.lop) && (!f.ki || p.ki === f.ki) && (!f.nam || (p.nam || '-') === f.nam) &&
        words.every(function (w) { return name.indexOf(w) >= 0; });
    });
  }

  /** Xếp đề. Cùng năm thì theo kì thi; đề không rõ năm luôn đứng sau. best: điểm đã làm theo mã đề */
  function sortPapers(papers, how, best) {
    const term = function (p) { return TERMS.findIndex(function (t) { return t[0] === p.ki; }); };
    const byYear = function (a, b, sign) {
      if (!a.nam || !b.nam) return a.nam ? -1 : b.nam ? 1 : (isComposed(a) - isComposed(b));
      return a.nam === b.nam ? 0 : (a.nam < b.nam ? 1 : -1) * sign;
    };
    const total = function (p) { return p.n.reduce(function (x, y) { return x + y; }, 0); };
    const names = new Intl.Collator('vi', { numeric: true });
    const done = best || {};
    return papers.slice().sort(function (a, b) {
      let d = 0;
      if (how === 'ten') return names.compare(a.ten, b.ten);
      if (how === 'nhieu') d = total(b) - total(a);
      if (how === 'chua') d = (done[a.id] != null) - (done[b.id] != null);
      return d || byYear(a, b, how === 'cu' ? -1 : 1) || term(a) - term(b);
    });
  }

  /** Đề luyện tập soạn từ ngân hàng, không phải đề của một năm học */
  function isComposed(p) { return String(p.id).slice(0, 2) === 's-'; }

  /** Xếp câu hỏi; câu ngang nhau giữ nguyên thứ tự bài học, câu không rõ năm đứng sau */
  function sortQuestions(list, how) {
    if (how === 'bai') return list;
    const level = function (q) { return 'NHVC'.indexOf(q.lv); };
    return list.slice().sort(function (a, b) {
      if (how === 'de') return level(a) - level(b);
      if (how === 'kho') return level(b) - level(a);
      if (!a.y || !b.y) return (b.y ? 1 : 0) - (a.y ? 1 : 0);
      return how === 'cu' ? a.y - b.y : b.y - a.y;
    });
  }

  /** 26 → '2026–2027' */
  function yearText(y) { return '20' + y + '–20' + (y + 1); }

  /** Khóa học sinh theo năm sinh: năm học 2026-2027, lớp 12 → 'khóa 2K9' */
  function cohort(nam, lop) {
    const birth = Number(String(nam).slice(0, 4)) - lop - 5;
    return birth >= 2000 ? 'khóa 2K' + (birth - 2000) : 'khóa ' + birth;
  }

  function shuffle(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor((rnd || Math.random)() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function pickExam(questions, want, rnd) {
    const out = [];
    PARTS.forEach(function (p) {
      const pool = questions.filter(function (q) { return typeOf(q) === p[0] && canGrade(q); });
      out.push.apply(out, shuffle(pool, rnd).slice(0, Math.max(0, want[p[0]] || 0)));
    });
    return out;
  }

  // ---------- Lưu trên máy ----------

  function makeStore(userKey) {
    const base = 'kt_luyentap:' + userKey + ':';
    return {
      get: function (k, def) {
        try { const v = JSON.parse(root.localStorage.getItem(base + k)); return v == null ? def : v; } catch (_) { return def; }
      },
      set: function (k, v) {
        try {
          if (v == null) root.localStorage.removeItem(base + k);
          else root.localStorage.setItem(base + k, JSON.stringify(v));
          return true;
        } catch (_) { return false; }
      }
    };
  }

  function clock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    const two = function (n) { return (n < 10 ? '0' : '') + n; };
    return (h ? h + ':' : '') + two(m) + ':' + two(s % 60);
  }

  function vnNum(n) { return String(n).replace('.', ','); }

  // ---------- Giao diện ----------

  /**
   * @param {HTMLElement} container
   * @param {{manifestUrl?: string, figBaseUrl?: string, userKey?: string, grade?: number, mon?: {an?: string[], ten?: object, thuTu?: string[]}, cheDo?: string}} [opts]
   *   cheDo 'dgnl': chỉ có đề luyện thi đánh giá năng lực, không có mục lục bài học
   */
  function mount(container, opts) {
    if (!container) return null;
    const o = opts || {};
    const manifestUrl = o.manifestUrl || 'bank/manifest.json';
    const baseDir = manifestUrl.replace(/\/[^/]*$/, '');
    const figBaseUrl = o.figBaseUrl || (baseDir + '/figs');
    const userKey = String(o.userKey || 'khach');
    const DG = o.cheDo === 'dgnl';
    const memKey = userKey + (DG ? ':dgnl' : '');
    const store = makeStore(memKey);
    const Bank = root.ChiBankView;
    const MR = root.MathRenderer;

    const first = !_memory.has(memKey);
    if (first) {
      _memory.set(memKey, {
        menu: null, manifest: null, bodyError: false, starting: false, error: '', loading: !DG,
        dg: null, dgError: false, dgKy: '', dgDe: '', dgChon: {},
        mon: 'toan', sel: '', open: {}, menuHidden: false, drawer: false, menuQuery: '',
        type: 'ALL', levels: {}, status: 'ALL', cols: 1, page: 1, year: '',
        view: 'practice', questions: [], answers: {}, checked: {}, shown: {},
        want: Object.assign({}, PRESETS[0].n), minutes: PRESETS[0].phut,
        exam: null, result: null, askSubmit: false,
        papers: null, papersError: false, paper: null, paperBusy: '', pf: { mon: 'toan', lop: Number(o.grade) || 12, ki: '', nam: '', text: '' }, paperMax: PAPER_STEP
      });
    }
    const st = _memory.get(memKey);
    // Giáo viên vừa sửa câu hoặc đổi cài đặt môn: dựng lại mục lục và tải lại, giữ nguyên chỗ đang đứng
    const dau = (root.SuaCau && root.SuaCau.phien ? root.SuaCau.phien() : 0) + '|' + JSON.stringify(o.mon || null);
    if (st.dau !== dau) { st.dau = dau; st.menu = null; st.manifest = null; }
    function cacMon() { return chonMon(Bank.subjectsOf(st.manifest), o.mon); }
    function cacMonDe() { return chonMon((st.papers && st.papers.mon) || [], o.mon, true); }
    const done = store.get('ketqua', {});
    // Cách sắp xếp, hiển thị: nhớ cho lần sau
    const look = Object.assign({ sort: 'bai', size: 10, psort: 'moi', pview: 'the' }, store.get('hienthi', {}));
    let alive = true, loadId = 0, bodyId = 0, timer = null;

    container.innerHTML =
      '<div class="mst-workspace lt-root">' +
        '<div class="mst-sidebar-backdrop" data-lt="drawer"></div>' +
        '<aside class="mst-sidebar" aria-label="Mục lục luyện tập">' +
          '<div class="mst-sidebar-head">' +
            '<span class="mst-sidebar-title"><i class="fa-solid fa-list-ul"></i> Chương, bài học</span>' +
            '<button type="button" class="mst-util-btn" data-lt="menu" title="Ẩn danh sách chương, bài"><i class="fa-solid fa-angles-left"></i> Ẩn</button>' +
          '</div>' +
          '<div class="lt-subjects" role="group" aria-label="Môn học" data-lt-subjects></div>' +
          '<div class="mst-tree-search"><i class="fa-solid fa-magnifying-glass"></i>' +
            '<input type="search" data-lt-menu-query aria-label="Tìm chương, bài, dạng" placeholder="Tìm chương, bài, dạng..." /></div>' +
          '<div class="lt-menu-tools">' +
            '<button type="button" class="mst-chip-btn" data-lt="open-all"><i class="fa-solid fa-angles-down"></i> Mở hết</button>' +
            '<button type="button" class="mst-chip-btn" data-lt="close-all"><i class="fa-solid fa-angles-up"></i> Thu gọn</button>' +
          '</div>' +
          '<nav class="mst-tree-list" data-lt-tree></nav>' +
        '</aside>' +
        '<div class="mst-main" data-lt-main></div>' +
      '</div>';
    const $ = function (s) { return container.querySelector(s); };
    const treeEl = $('[data-lt-tree]');
    const mainEl = $('[data-lt-main]');
    $('[data-lt-menu-query]').value = st.menuQuery;

    function isNarrow() { return Boolean(root.matchMedia && root.matchMedia('(max-width: 1023px)').matches); }

    function syncMenu() {
      const hideMenu = DG || st.view === 'exam' || st.view === 'result' || st.view === 'papers' || Boolean(st.paper);
      $('.lt-root').classList.toggle('is-menu-hidden', hideMenu || (st.menuHidden && !isNarrow()));
      $('.mst-sidebar').classList.toggle('is-open', st.drawer && !hideMenu);
      $('.mst-sidebar-backdrop').classList.toggle('is-open', st.drawer && !hideMenu && isNarrow());
    }

    function nodeHtml(node, level, kidsHtml, force) {
      const open = force || Boolean(st.open[node.key]);
      const active = st.sel === node.key;
      return '<div class="lt-node lt-l' + level + '">' +
        '<div class="lt-row' + (active ? ' is-active' : '') + '">' +
          (kidsHtml
            ? '<button type="button" class="lt-caret" data-lt-toggle="' + esc(node.key) + '" aria-expanded="' + open + '" aria-label="' + (open ? 'Thu gọn ' : 'Mở ') + esc(node.label) + '"><i class="fa-solid fa-chevron-right"></i></button>'
            : '<span class="lt-caret"></span>') +
          '<button type="button" class="lt-pick" data-lt-pick="' + esc(node.key) + '"' + (active ? ' aria-current="true"' : '') + '>' +
            '<span>' + esc(node.label) + '</span><span class="mst-tree-count">' + node.count + '</span></button>' +
        '</div>' +
        (kidsHtml && open ? '<div class="lt-kids">' + kidsHtml + '</div>' : '') +
      '</div>';
    }

    function renderMenu() {
      if (!st.menu) { treeEl.innerHTML = ''; return; }
      const mons = cacMon();
      $('[data-lt-subjects]').innerHTML = mons.length < 2 ? '' : mons.map(function (m) {
        return '<button type="button" class="mst-chip-btn' + (m.key === st.mon ? ' is-active' : '') + '" aria-pressed="' + (m.key === st.mon) + '" title="' + m.count + ' câu" data-lt-mon="' + esc(m.key) + '">' + esc(m.doiTen ? m.label : m.label.replace(/ – .*$| và phân tích số liệu$/, '')) + '</button>';
      }).join('');
      const phrase = fold(st.menuQuery).trim().replace(/\s+/g, ' ');
      const hit = function (n) { return fold(n.label).indexOf(phrase) >= 0; };
      const search = phrase !== '';
      // Đang tìm: giữ mục khớp cùng các mục cha, và mở sẵn đường tới nó
      const list = function (nodes, level, kidsOf, parentHit) {
        return nodes.map(function (n) {
          const own = parentHit || !search || hit(n);
          const inner = kidsOf(n, own);
          const deep = search && !own && inner !== '';
          if (!own && !deep) return '';
          return nodeHtml(n, level, inner, deep);
        }).join('');
      };
      const html = list(st.menu, 0, function (g, gHit) {
        return g.groups.map(function (gr) {
          const inner = list(gr.chapters, 1, function (ch, cHit) {
            return list(ch.lessons, 2, function (ls, lHit) {
              return list(ls.topics, 3, function () { return ''; }, search && lHit);
            }, search && cHit);
          }, search && gHit);
          return inner && (gr.label ? '<div class="lt-group">' + esc(gr.label) + '</div>' : '') + inner;
        }).join('');
      }, false);
      treeEl.innerHTML = html || '<p class="mst-muted">Không có mục nào khớp.</p>';
    }

    function scopeLabel() {
      if (st.paper) return st.paper.ten;
      const m = cacMon().find(function (x) { return x.key === st.mon; });
      return (m ? [m] : []).concat(findPath(st.menu || [], st.sel)).map(function (n) { return n.label; }).join(' › ') +
        (st.year ? ' · ' + (st.year === '-' ? 'chưa rõ năm' : 'năm học ' + yearText(Number(st.year))) : '');
    }

    function topicLabel(q) {
      const path = findPath(st.menu || [], [String(q.g) + q.s + q.c, q.ls, q.tp].join('-'));
      return path.slice(2).map(function (n) { return n.label; }).join(' › ') || (path[1] ? path[1].label : '');
    }

    /** Các câu trong mục đang mở, theo năm học đang chọn. Thi thử cũng lấy câu từ đây. */
    function inYear() {
      return st.paper || !st.year ? st.questions : st.questions.filter(function (q) { return String(q.y || '-') === st.year; });
    }

    function pickHtml(name, label, icon, value, options) {
      return '<label class="lt-select"><i class="fa-solid ' + icon + '"></i><span>' + label + '</span><select data-lt-set="' + name + '">' + options.map(function (x) {
        return '<option value="' + esc(x[0]) + '"' + (String(x[0]) === String(value) ? ' selected' : '') + '>' + esc(x[1]) + '</option>';
      }).join('') + '</select></label>';
    }

    function yearPickHtml() {
      const n = {};
      st.questions.forEach(function (q) { const k = q.y || '-'; n[k] = (n[k] || 0) + 1; });
      const ys = Object.keys(n).filter(function (k) { return k !== '-'; }).sort(function (a, b) { return b - a; });
      if (!ys.length) return '';
      return pickHtml('year', 'Năm học', 'fa-calendar', st.year, [['', 'Tất cả (' + st.questions.length + ')']].concat(
        ys.map(function (k) { return [k, yearText(Number(k)) + ' (' + n[k] + ')']; }), n['-'] ? [['-', 'Chưa rõ năm (' + n['-'] + ')']] : []));
    }

    function filtered() {
      const lv = Object.keys(st.levels).filter(function (k) { return st.levels[k]; });
      return sortQuestions(inYear().filter(function (q) {
        if (st.type !== 'ALL' && typeOf(q) !== st.type) return false;
        if (lv.length && lv.indexOf(String(q.lv || '').toUpperCase()) < 0) return false;
        // Câu vừa chấm xong vẫn đứng yên để học sinh kịp xem lời giải
        if (st.status === 'NEW' && done[q.id] != null && !st.checked[q.id]) return false;
        if (st.status === 'BAD' && done[q.id] !== 0 && !st.checked[q.id]) return false;
        return true;
      }), look.sort);
    }

    function progressHtml() {
      const all = inYear().filter(canGrade);
      const did = all.filter(function (q) { return done[q.id] != null; });
      const ok = did.filter(function (q) { return done[q.id] === 1; }).length;
      const pct = all.length ? Math.round(did.length / all.length * 100) : 0;
      return '<div class="lt-progress"><span>Đã làm <strong>' + did.length + '/' + all.length + '</strong> câu, đúng <strong>' + ok + '</strong></span>' +
        '<span class="lt-bar"><span style="width:' + pct + '%"></span></span></div>';
    }

    function cardHtml(q, num, mode) {
      const a = mode === 'practice' ? st.answers[q.id] : (mode === 'exam' ? st.exam : st.result).answers[q.id];
      const gradable = canGrade(q);
      const checked = mode === 'practice' && Boolean(st.checked[q.id]);
      const show = mode === 'practice' ? Boolean(st.shown[q.id]) : mode === 'result';
      let foot = '';
      if (mode === 'practice') {
        const r = checked ? gradeOne(q, a) : null;
        const past = done[q.id];
        const note = r
          ? (r.ok ? '<strong class="lt-ok"><i class="fa-solid fa-circle-check"></i> Đúng</strong>'
            : '<strong class="lt-bad"><i class="fa-solid fa-circle-xmark"></i> ' + (typeOf(q) === 'DS' ? 'Đúng ' + r.right + '/4 ý' : 'Chưa đúng') + '</strong>')
          : (past != null ? '<span class="mst-muted">Lần trước: ' + (past ? 'đúng' : 'chưa đúng') + '</span>' : '');
        foot = '<span class="lt-note" role="status">' + note + '</span><div class="mst-qcard-foot-actions">' +
          (checked ? '<button type="button" class="mst-util-btn" data-lt-redo>Làm lại</button>' : '') +
          '<button type="button" class="mst-util-btn" data-lt-sol>' + (show ? 'Ẩn lời giải' : 'Xem lời giải') + '</button>' +
          (gradable && !checked ? '<button type="button" class="mst-util-btn is-primary" data-lt-check><i class="fa-solid fa-check"></i> Kiểm tra</button>' : '') +
        '</div>';
      } else if (!gradable) {
        foot = '<span class="mst-muted">' + (mode === 'exam' ? 'Câu này máy không chấm. Làm ra giấy, nộp bài xong sẽ xem được lời giải.' : 'Câu này máy không chấm, hãy tự so với lời giải.') + '</span>';
      } else if (mode === 'result' && DG) {
        const r = gradeOne(q, a);
        foot = '<strong class="' + (r.ok ? 'lt-ok' : 'lt-bad') + '">' + (r.ok ? 'Đúng' : (hasAnswer(q, a) ? (typeOf(q) === 'DS' ? 'Đúng ' + r.right + '/4 ý' : 'Chưa đúng') : 'Bỏ trống')) + '</strong>';
      } else if (mode === 'result') {
        const r = gradeOne(q, a);
        const got = Math.round(weightOf(q) * r.ratio * 1000) / 1000;
        foot = '<strong class="' + (r.ok ? 'lt-ok' : 'lt-bad') + '">' + (r.ok ? 'Đúng' : (hasAnswer(q, a) ? (typeOf(q) === 'DS' ? 'Đúng ' + r.right + '/4 ý' : 'Chưa đúng') : 'Bỏ trống')) +
          '</strong><span class="mst-muted">' + vnNum(got) + '/' + vnNum(weightOf(q)) + ' điểm</span>';
      }
      return MR.renderQuestionCardHtml(q, {
        index: num, interactive: gradable, userAnswer: a, showSolution: show, hideAnswer: mode === 'exam',
        topicLabel: mode === 'exam' ? ' ' : DG ? tenPhan(q) : [q.y ? yearText(q.y) : '', topicLabel(q)].filter(Boolean).join(' · '), footHtml: foot, figBaseUrl: figBaseUrl, hasPdf: false
      });
    }

    // Sau khi chấm: khóa ô trả lời, tô ý đúng sai mà học sinh đã chọn
    function decorate(card, q, a, locked) {
      if (!locked) return;
      card.classList.add('is-locked');
      const inp = card.querySelector('[data-mst-sa-input]');
      if (inp) {
        inp.readOnly = true;
        inp.classList.add(gradeOne(q, a).ok ? 'lt-in-ok' : 'lt-in-bad');
      }
      card.querySelectorAll('[data-mst-tf-row]').forEach(function (row, i) {
        const v = a && a[row.getAttribute('data-mst-tf-row')];
        if (typeof v === 'boolean') row.classList.add(v === isTrue(q.ch[i]) ? 'lt-tf-ok' : 'lt-tf-bad');
      });
    }

    function questionOf(card) {
      const id = card && card.getAttribute('data-qid');
      const list = st.view === 'exam' ? st.exam.questions : (st.view === 'result' ? st.result.questions : st.questions);
      return list.find(function (q) { return String(q.id) === id; }) || null;
    }

    function refreshCard(card, q) {
      const box = document.createElement('div');
      box.innerHTML = cardHtml(q, card.getAttribute('data-lt-num'), 'practice');
      const next = box.firstElementChild;
      next.setAttribute('data-lt-num', card.getAttribute('data-lt-num'));
      card.replaceWith(next);
      decorate(next, q, st.answers[q.id], st.checked[q.id]);
      MR.renderMathInElementSafe(next);
      return next;
    }

    function finishCards(list, mode) {
      const cards = mainEl.querySelectorAll('.mst-qcard');
      list.forEach(function (it, i) {
        const card = cards[i];
        if (!card) return;
        card.setAttribute('data-lt-num', it.num);
        if (mode !== 'exam') {
          decorate(card, it.q, mode === 'result' ? st.result.answers[it.q.id] : st.answers[it.q.id], mode === 'result' || st.checked[it.q.id]);
        }
      });
      MR.renderMathInElementSafe(mainEl);
    }

    function modeTabsHtml() {
      if (DG) return '';
      const paper = st.view === 'papers' || Boolean(st.paper);
      return '<div class="mst-ribbon-row"><div class="mst-ribbon-tabs">' +
        '<button type="button" class="mst-tab-btn' + (paper ? '' : ' is-active') + '" aria-pressed="' + !paper + '" data-lt="by-topic"><i class="fa-solid fa-list-ul"></i> Luyện theo bài</button>' +
        '<button type="button" class="mst-tab-btn' + (paper ? ' is-active' : '') + '" aria-pressed="' + paper + '" data-lt="papers"><i class="fa-solid fa-file-lines"></i> Đề giữa kì, cuối kì</button>' +
      '</div></div>';
    }

    function resumeHtml() {
      return st.exam ? '<div class="mst-tex-banner"><div><i class="fa-solid fa-stopwatch"></i> Đang làm dở ' + (DG ? esc(st.exam.scope) : 'một đề thi thử') + ', đồng hồ vẫn chạy.</div>' +
        '<button type="button" class="mst-util-btn is-primary" data-lt="resume">Làm tiếp</button></div>' : '';
    }

    function menuBtnHtml() {
      if (st.paper) return '<button type="button" class="mst-util-btn" data-lt="papers"><i class="fa-solid fa-arrow-left"></i> ' + (DG ? 'Về đề' : 'Danh sách đề') + '</button>';
      return '<button type="button" class="mst-util-btn" data-lt="menu"><i class="fa-solid fa-list-ul"></i> Chọn bài học</button>';
    }

    function renderPractice() {
      const list = filtered();
      const PAGE_SIZE = look.size;
      const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
      st.page = Math.min(Math.max(1, st.page), pages);
      const start = (st.page - 1) * PAGE_SIZE;
      const items = list.slice(start, start + PAGE_SIZE).map(function (q, i) { return { q: q, num: start + i + 1 }; });
      const count = { ALL: inYear().length };
      inYear().forEach(function (q) { count[typeOf(q)] = (count[typeOf(q)] || 0) + 1; });

      const need = st.loading || st.error ? [] : items.map(function (it) { return it.q; }).filter(function (q) { return !Bank.isLoaded(q); });

      let body;
      if (st.error || (need.length && st.bodyError)) {
        body = '<div class="mst-empty-state"><i class="fa-solid fa-triangle-exclamation"></i><p>' + esc(st.error || 'Không tải được câu hỏi. Kiểm tra mạng rồi thử lại.') + '</p>' +
          '<button type="button" class="mst-util-btn is-primary" data-lt="retry">Thử lại</button></div>';
      } else if (st.loading || need.length) {
        body = '<div class="mst-loading-state"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải câu hỏi...</div>';
      } else if (!items.length) {
        body = '<div class="mst-empty-state"><i class="fa-regular fa-folder-open"></i><p>Không có câu nào phù hợp. Thử bỏ bớt bộ lọc hoặc chọn mục khác.</p></div>';
      } else {
        body = '<div class="mst-grid cols-' + st.cols + '">' + items.map(function (it) { return cardHtml(it.q, it.num, 'practice'); }).join('') + '</div>' +
          '<div class="mst-pagination">' +
            '<button type="button" class="mst-util-btn" data-lt-page="' + (st.page - 1) + '"' + (st.page <= 1 ? ' disabled' : '') + '><i class="fa-solid fa-chevron-left"></i> Trước</button>' +
            '<span class="mst-page-info">Trang <strong>' + st.page + '</strong> / ' + pages + ' (' + list.length + ' câu)</span>' +
            '<button type="button" class="mst-util-btn" data-lt-page="' + (st.page + 1) + '"' + (st.page >= pages ? ' disabled' : '') + '>Sau <i class="fa-solid fa-chevron-right"></i></button>' +
          '</div>';
      }

      mainEl.innerHTML =
        resumeHtml() +
        '<div class="mst-ribbon">' + modeTabsHtml() +
          '<div class="mst-ribbon-row">' + menuBtnHtml() +
            '<div class="lt-scope" title="' + esc(scopeLabel()) + '">' + esc(scopeLabel() || 'Luyện tập') + '</div>' +
            (st.paper
              ? (st.paper.cham ? '<button type="button" class="mst-util-btn is-primary" data-lt-exam="' + st.paper.id + '"><i class="fa-solid fa-stopwatch"></i> Thi thử đề này</button>' : '')
              : '<button type="button" class="mst-util-btn is-primary" data-lt="setup"' + (st.loading || st.error ? ' disabled' : '') + '><i class="fa-solid fa-stopwatch"></i> Thi thử mục này</button>') +
          '</div>' +
          '<div class="mst-ribbon-row"><div class="mst-ribbon-tabs">' +
            TYPES.map(function (t) {
              return '<button type="button" class="mst-tab-btn' + (st.type === t[0] ? ' is-active' : '') + '" aria-pressed="' + (st.type === t[0]) + '" data-lt-type="' + t[0] + '">' + t[1] + ' <span class="mst-tab-count">' + (count[t[0]] || 0) + '</span></button>';
            }).join('') + '</div><div data-lt-progress>' + progressHtml() + '</div></div>' +
          '<div class="mst-ribbon-row"><div class="mst-level-chips">' +
            LEVELS.map(function (l) {
              return '<button type="button" class="mst-level-chip' + (st.levels[l[0]] ? ' is-active' : '') + '" aria-pressed="' + Boolean(st.levels[l[0]]) + '" title="' + l[2] + '" data-lt-level="' + l[0] + '"><span class="mst-dot mst-dot-' + l[0] + '"></span>' + l[1] + '</button>';
            }).join('') + '</div><div class="mst-tikz-filter">' +
            STATUSES.map(function (s) {
              return '<button type="button" class="mst-chip-btn' + (st.status === s[0] ? ' is-active' : '') + '" aria-pressed="' + (st.status === s[0]) + '" data-lt-status="' + s[0] + '">' + s[1] + '</button>';
            }).join('') + '</div><div class="mst-col-switcher lt-cols" role="group" aria-label="Số cột">' +
            [1, 2].map(function (n) { return '<button type="button" class="mst-col-btn' + (st.cols === n ? ' is-active' : '') + '" data-lt-cols="' + n + '">' + n + ' cột</button>'; }).join('') +
          '</div></div>' +
          '<div class="mst-ribbon-row lt-selects">' + (st.paper ? '' : yearPickHtml()) +
            pickHtml('sort', 'Sắp xếp', 'fa-arrow-down-wide-short', look.sort, st.paper ? SORTS.filter(function (s) { return s[0] !== 'moi' && s[0] !== 'cu'; }).map(function (s) { return s[0] === 'bai' ? ['bai', 'Theo thứ tự đề'] : s; }) : SORTS) +
            pickHtml('size', 'Hiển thị', 'fa-list-ol', look.size, SIZES.map(function (n) { return [n, n + ' câu mỗi trang']; })) + '</div>' +
        '</div>' + body;
      if (st.loading || st.error) return;
      if (!need.length) {
        finishCards(items, 'practice');
        Bank.loadBodies(list.slice(start + PAGE_SIZE, start + 2 * PAGE_SIZE)).catch(function () { /* trang kế, tải lại khi mở tới */ });
      } else if (!st.bodyError) {
        const id = ++bodyId;
        Bank.loadBodies(need).catch(function () { st.bodyError = true; }).then(function () {
          if (alive && id === bodyId && st.view === 'practice') render();
        });
      }
    }

    // ---------- Đề giữa kì, cuối kì ----------

    function paperCardHtml(p) {
      const kinds = [['trắc nghiệm', 0], ['đúng sai', 1], ['trả lời ngắn', 2], ['tự luận', 3]].filter(function (k) { return p.n[k[1]]; })
        .map(function (k) { return p.n[k[1]] + ' ' + k[0]; }).join(', ');
      const best = store.get('dethi', {})[p.id];
      const busy = st.paperBusy === String(p.id);
      const total = p.n.reduce(function (a, b) { return a + b; }, 0);
      return '<article class="lt-paper" data-mon="' + esc(p.mon) + '"><h4>' + esc(p.ten) + '</h4>' +
        '<p class="mst-muted">' + (p.nam ? 'Năm học ' + esc(p.nam.replace('-', '–')) + ' (' + cohort(p.nam, p.lop) + ') · ' : '') + total + ' câu: ' + kinds + (p.thieu ? '. Đề gốc còn ' + p.thieu + ' câu chưa đăng được' : '') + (p.ghi ? '. ' + esc(p.ghi) : '') + '</p>' +
        '<div class="lt-paper-foot">' +
          (best != null ? '<span class="lt-ok">Điểm cao nhất: <strong>' + vnNum(best) + '</strong></span>' : '') +
          '<button type="button" class="mst-util-btn" data-lt-paper="' + p.id + '"' + (st.paperBusy ? ' disabled' : '') + '>' + (p.cham ? 'Làm từng câu' : 'Xem đề và lời giải') + '</button>' +
          (p.cham ? '<button type="button" class="mst-util-btn is-primary" data-lt-exam="' + p.id + '"' + (st.paperBusy || st.exam ? ' disabled' : '') + '>' + (busy ? '<i class="fa-solid fa-spinner fa-spin"></i> Đang mở...' : '<i class="fa-solid fa-stopwatch"></i> Thi ' + p.phut + ' phút') + '</button>' : '') +
        '</div></article>';
    }

    function paintPapers() {
      const box = $('[data-lt-papers]');
      if (!box) return;
      if (!st.papers) {
        box.innerHTML = st.papersError
          ? '<div class="mst-empty-state"><i class="fa-solid fa-triangle-exclamation"></i><p>Không tải được đề. Kiểm tra mạng rồi thử lại.</p><button type="button" class="mst-util-btn is-primary" data-lt="papers">Thử lại</button></div>'
          : '<div class="mst-loading-state"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải danh sách đề...</div>';
        return;
      }
      const f = st.pf;
      const mons = cacMonDe();
      if (!mons.some(function (m) { return m.key === f.mon; })) { f.mon = mons.length ? mons[0].key : '-'; f.ki = ''; }
      const lops = GRADES.map(function (g) { return g[1]; }).filter(function (g) { return st.papers.some(function (p) { return p.mon === f.mon && p.lop === g; }); });
      if (lops.length && lops.indexOf(f.lop) < 0) f.lop = lops[0];
      const chip = function (name, v, label) {
        const on = f[name] === v;
        return '<button type="button" class="mst-chip-btn' + (on ? ' is-active' : '') + '" aria-pressed="' + on + '" data-lt-pf="' + name + '" data-v="' + esc(v) + '">' + esc(label) + '</button>';
      };
      const years = Array.from(new Set(filterPapers(st.papers, { mon: f.mon, lop: f.lop }).map(function (p) { return p.nam || '-'; }))).sort().reverse();
      if (years[years.length - 1] !== '-' && years.indexOf('-') >= 0) years.push(years.splice(years.indexOf('-'), 1)[0]);
      if (f.nam && years.indexOf(f.nam) < 0) f.nam = '';
      const inTerm = function (ki) { return filterPapers(st.papers, Object.assign({}, f, { ki: ki })).length; };
      const inYears = function (nam) { return filterPapers(st.papers, Object.assign({}, f, { nam: nam })).length; };
      const list = sortPapers(filterPapers(st.papers, f), look.psort, store.get('dethi', {}));
      const shown = list.slice(0, st.paperMax);
      const wrap = function (ps) { return '<div class="lt-papers' + (look.pview === 'ds' ? ' is-list' : '') + '">' + ps.map(paperCardHtml).join('') + '</div>'; };
      // Xếp theo năm thì chia thành từng nhóm năm học có tiêu đề
      const groupOf = function (p) { return p.nam || (isComposed(p) ? 's' : '-'); };
      const cards = look.psort !== 'moi' && look.psort !== 'cu' ? wrap(shown) : Array.from(new Set(shown.map(groupOf))).map(function (g) {
        const name = g === 's' ? 'Đề luyện tập, dùng cho mọi năm học' : g === '-' ? 'Chưa ghi năm học' : 'Năm học ' + g.replace('-', '–') + ' <small>' + cohort(g, f.lop) + '</small>';
        return '<section class="lt-year"><h3>' + name + ' <span class="mst-tab-count">' + list.filter(function (p) { return groupOf(p) === g; }).length + ' đề</span></h3>' + wrap(shown.filter(function (p) { return groupOf(p) === g; })) + '</section>';
      }).join('');
      $('[data-lt-paper-filters]').innerHTML =
        (mons.length > 1 ? '<div class="lt-subjects" role="group" aria-label="Môn học">' + mons.map(function (m) { return chip('mon', m.key, m.label); }).join('') + '</div>' : '') +
        '<div class="lt-subjects" role="group" aria-label="Lớp">' + lops.map(function (g) { return chip('lop', g, 'Lớp ' + g); }).join('') + '</div>' +
        '<div class="lt-subjects" role="group" aria-label="Kì thi">' + chip('ki', '', 'Tất cả (' + inTerm('') + ')') +
          TERMS.filter(function (t) { return f.ki === t[0] || inTerm(t[0]); }).map(function (t) { return chip('ki', t[0], t[1] + ' (' + inTerm(t[0]) + ')'); }).join('') + '</div>' +
        (years.length > 1 ? '<div class="lt-subjects" role="group" aria-label="Năm học">' + chip('nam', '', 'Mọi năm (' + inYears('') + ')') +
          years.map(function (y) { return chip('nam', y, (y === '-' ? 'Không ghi năm' : y.replace('-', '–')) + ' (' + inYears(y) + ')'); }).join('') + '</div>' : '') +
        '<div class="lt-selects">' + pickHtml('psort', 'Sắp xếp', 'fa-arrow-down-wide-short', look.psort, PAPER_SORTS) +
          '<div class="mst-col-switcher" role="group" aria-label="Kiểu hiển thị">' + [['the', 'fa-table-cells-large', 'Thẻ'], ['ds', 'fa-list', 'Danh sách']].map(function (v) {
            return '<button type="button" class="mst-col-btn' + (look.pview === v[0] ? ' is-active' : '') + '" aria-pressed="' + (look.pview === v[0]) + '" data-lt-pview="' + v[0] + '"><i class="fa-solid ' + v[1] + '"></i> ' + v[2] + '</button>';
          }).join('') + '</div></div>';
      box.innerHTML = (st.papersError ? '<p class="lt-bad" role="alert">Không mở được đề. Kiểm tra mạng rồi thử lại.</p>' : '') +
        (list.length
          ? cards +
            (list.length > st.paperMax ? '<div class="mst-pagination"><button type="button" class="mst-util-btn" data-lt="more-papers">Xem thêm ' + Math.min(PAPER_STEP, list.length - st.paperMax) + ' đề</button></div>' : '')
          : '<div class="mst-empty-state"><i class="fa-regular fa-folder-open"></i><p>Không có đề nào khớp. Thử tên trường khác hoặc chọn lớp, kì, năm khác.</p></div>');
    }

    function renderPapers() {
      mainEl.innerHTML = resumeHtml() +
        '<div class="mst-ribbon">' + modeTabsHtml() + '<div data-lt-paper-filters class="lt-paper-filters"></div>' +
          '<div class="mst-tree-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-lt-paper-query aria-label="Tìm đề theo tên trường, tỉnh" placeholder="Tìm theo tên trường, tỉnh..." /></div>' +
        '</div><div data-lt-papers></div>';
      $('[data-lt-paper-query]').value = st.pf.text;
      paintPapers();
    }

    function openPapers() {
      if (DG) { st.paper = null; go('dg'); return; }
      st.papersError = false;
      go('papers');
      if (st.papers) return;
      Bank.loadPapers(baseDir).then(function (l) { st.papers = l; }, function () { st.papersError = true; }).then(function () {
        if (alive && st.view === 'papers') paintPapers();
      });
    }

    /** Tải một đề; đang chờ mà học sinh đã sang chỗ khác thì trả null */
    async function fetchPaper(id) {
      const p = (st.papers || []).concat(st.paper || []).find(function (x) { return String(x.id) === String(id); });
      if (!p || st.paperBusy) return null;
      const from = st.view;
      st.paperBusy = String(id);
      st.papersError = false;
      if (from === 'papers') paintPapers();
      let qs = null;
      try { qs = await Bank.loadPaper(baseDir, p); } catch (_) { st.papersError = true; }
      st.paperBusy = '';
      if (!alive || st.view !== from) return null;
      if (from === 'papers') paintPapers();
      return qs && { paper: demDe(p, qs), questions: qs };
    }

    /** Đề có câu bị ẩn hoặc sửa thì số câu ghi trên thẻ đề phải theo câu thật */
    function demDe(p, qs) {
      const n = ['TN', 'DS', 'TLN', 'TL'].map(function (t) { return qs.filter(function (q) { return typeOf(q) === t; }).length; });
      const cham = qs.filter(canGrade).length;
      if (n.join() === p.n.join() && cham === p.cham) return p;
      const moi = Object.assign({}, p, { n: n, cham: cham });
      const i = st.papers ? st.papers.indexOf(p) : -1;
      if (i >= 0) {
        const mon = st.papers.mon;
        st.papers = st.papers.slice(); // danh sách gốc dùng chung, không ghi vào
        st.papers.mon = mon;
        st.papers[i] = moi;
        if (st.view === 'papers') paintPapers();
      }
      return moi;
    }

    /** Lấy lại đề đang làm từng câu sau khi giáo viên sửa câu */
    async function napDe() {
      const id = ++loadId;
      st.loading = true;
      st.error = '';
      render();
      try {
        const qs = await Bank.loadPaper(baseDir, st.paper);
        if (!alive || id !== loadId) return;
        st.questions = qs;
        st.paper = demDe(st.paper, qs);
      } catch (_) {
        if (!alive || id !== loadId) return;
        st.error = 'Không tải được đề. Kiểm tra mạng rồi thử lại.';
      }
      st.loading = false;
      render();
    }

    async function practisePaper(id) {
      const got = await fetchPaper(id);
      if (!got) return;
      loadId++; // bỏ lượt tải theo bài còn dở
      st.paper = got.paper;
      st.questions = got.questions;
      st.loading = false;
      st.error = '';
      st.bodyError = false;
      st.type = 'ALL'; st.levels = {}; st.status = 'ALL'; st.page = 1;
      go('practice');
    }

    async function examPaper(id) {
      if (st.exam) { go('exam'); return; }
      const got = await fetchPaper(id);
      if (got && !st.exam && got.questions.length) beginExam(got.questions, got.paper.phut, got.paper.ten, got.paper.id);
    }

    // ---------- Luyện thi đánh giá năng lực ----------

    function kyThi() { return st.dg.ky.find(function (k) { return k.key === st.dgKy; }) || st.dg.ky[0]; }
    function deDangMo() { return st.dg.de.find(function (d) { return d.id === st.dgDe; }); }
    function chonCua(ky) {
      if (!ky.chon) return [];
      return st.dgChon[ky.key] || (st.dgChon[ky.key] = ky.phan.filter(function (p) { return p.nhom && p.k !== ky.chon.rieng; }).slice(0, ky.chon.so).map(function (p) { return p.k; }));
    }
    function soCau(de, k) { const p = de.phan.find(function (x) { return x.k === k; }); return p ? p.n : 0; }
    function diemHtml(khoa) {
      const b = store.get('dethi', {})[khoa];
      return b ? '<span class="lt-ok">Cao nhất: <strong>' + b[0] + '/' + b[1] + '</strong> câu đúng</span>' : '';
    }

    function dgKyHtml(ky) {
      return '<div class="dg-ky" role="group" aria-label="Kì thi">' + st.dg.ky.map(function (k) {
        const on = k.key === ky.key;
        const n = st.dg.de.filter(function (d) { return d.ky === k.key; }).length;
        return '<button type="button" class="dg-ky-nut' + (on ? ' is-active' : '') + '" aria-pressed="' + on + '" data-dg-ky="' + esc(k.key) + '"><strong>' + esc(k.ten) + '</strong><span>' + esc(k.don) + '</span><small>' + k.cau + ' câu · ' + k.phut + ' phút · ' + n + ' đề</small></button>';
      }).join('') + '</div>';
    }

    function dgDanhSachHtml(ky) {
      const des = st.dg.de.filter(function (d) { return d.ky === ky.key; });
      const lichSu = store.get('lichsu', []);
      return dgKyHtml(ky) +
        '<section class="lt-panel"><div><h3>Cấu trúc đề ' + esc(ky.ten) + '</h3><p class="mst-muted">' + esc(ky.mota) + '.' + (ky.ghi ? ' ' + esc(ky.ghi) + '.' : '') + '</p></div>' +
          '<ul class="dg-cau-truc">' + ky.phan.map(function (p) {
            return '<li><strong>' + esc(p.ten) + '</strong><span>' + (des[0] ? soCau(des[0], p.k) + ' câu · ' : '') + p.phut + ' phút' + (p.nhom ? ' · tự chọn' : '') + '</span></li>';
          }).join('') + '</ul></section>' +
        '<div class="lt-papers">' + des.map(function (d) {
          return '<article class="lt-paper"><h4>' + esc(d.ten) + '</h4><p class="mst-muted">' + ky.cau + ' câu, ' + ky.phut + ' phút. Thi cả đề hoặc từng phần.</p>' +
            '<div class="lt-paper-foot">' + diemHtml(d.id) + '<button type="button" class="mst-util-btn is-primary" data-dg-de="' + esc(d.id) + '">Mở đề</button></div></article>';
        }).join('') + '</div>' +
        (lichSu.length ? '<section class="lt-panel"><h3>Các lần làm gần đây</h3><ul class="lt-hist dg-hist">' + lichSu.slice(0, 8).map(function (h) {
          return '<li><strong>' + h.ok + '/' + h.n + '</strong><span>' + esc(h.scope) + '</span><small>' + new Date(h.at).toLocaleDateString('vi-VN') + '</small></li>';
        }).join('') + '</ul></section>' : '');
    }

    function dgDeHtml(ky, de) {
      const chon = chonCua(ky);
      const phan = examParts(ky, chon);
      const khoa = st.paperBusy || st.exam ? ' disabled' : '';
      const tong = (phan || []).reduce(function (t, p) { return { n: t.n + soCau(de, p.k), phut: t.phut + p.phut }; }, { n: 0, phut: 0 });
      return '<div class="mst-ribbon"><div class="mst-ribbon-row"><button type="button" class="mst-util-btn" data-lt="dg-list"><i class="fa-solid fa-arrow-left"></i> Danh sách đề</button><div class="lt-scope">' + esc(de.ten) + '</div></div></div>' +
        (st.papersError ? '<p class="lt-bad" role="alert">Không mở được đề. Kiểm tra mạng rồi thử lại.</p>' : '') +
        '<section class="lt-panel"><h3>Thi cả đề</h3>' +
          (ky.chon ? '<div><p class="mst-muted">Phần tự chọn: chọn ' + ky.chon.so + ' môn khoa học, hoặc chỉ Tiếng Anh.</p><div class="lt-subjects" role="group" aria-label="Phần tự chọn">' + ky.phan.filter(function (p) { return p.nhom; }).map(function (p) {
            const on = chon.indexOf(p.k) >= 0;
            return '<button type="button" class="mst-chip-btn' + (on ? ' is-active' : '') + '" aria-pressed="' + on + '" data-dg-chon="' + esc(p.k) + '">' + esc(p.ten) + '</button>';
          }).join('') + '</div></div>' : '') +
          '<div class="dg-hang"><button type="button" class="mst-util-btn is-primary lt-big" data-dg-thi="*"' + (phan ? khoa : ' disabled') + '>' +
            (st.paperBusy ? '<i class="fa-solid fa-spinner fa-spin"></i> Đang mở...' : phan ? '<i class="fa-solid fa-stopwatch"></i> Bắt đầu thi ' + tong.n + ' câu, ' + tong.phut + ' phút' : 'Chọn đủ ' + ky.chon.so + ' môn') + '</button>' + diemHtml(de.id) + '</div>' +
          '<p class="mst-muted">Đồng hồ tính chung cho cả bài, em chuyển qua lại giữa các phần được. Kết quả là số câu đúng, chỉ lưu trên máy này.</p></section>' +
        '<section class="lt-panel"><h3>Luyện từng phần</h3><ul class="dg-phan">' + ky.phan.map(function (p) {
          return '<li><div><strong>' + esc(p.ten) + '</strong><span>' + soCau(de, p.k) + ' câu · ' + p.phut + ' phút</span>' + diemHtml(de.id + ':' + p.k) + '</div>' +
            '<div class="dg-hang"><button type="button" class="mst-util-btn" data-dg-lam="' + esc(p.k) + '"' + (st.paperBusy ? ' disabled' : '') + '>Làm từng câu</button>' +
            '<button type="button" class="mst-util-btn is-primary" data-dg-thi="' + esc(p.k) + '"' + khoa + '><i class="fa-solid fa-stopwatch"></i> Thi ' + p.phut + ' phút</button></div></li>';
        }).join('') + '</ul></section>';
    }

    function renderDgnl() {
      if (!st.dg) {
        mainEl.innerHTML = st.dgError
          ? '<div class="mst-empty-state"><i class="fa-solid fa-triangle-exclamation"></i><p>Không tải được đề. Kiểm tra mạng rồi thử lại.</p><button type="button" class="mst-util-btn is-primary" data-lt="dg-tai">Thử lại</button></div>'
          : '<div class="mst-loading-state"><i class="fa-solid fa-spinner fa-spin"></i> Đang tải danh sách đề...</div>';
        return;
      }
      const ky = kyThi(), de = deDangMo();
      mainEl.innerHTML = resumeHtml() + (de ? dgDeHtml(ky, de) : dgDanhSachHtml(ky));
    }

    function taiDgnl() {
      st.dgError = false;
      render();
      Bank.loadDgnl(baseDir).then(function (d) { st.dg = d; }, function () { st.dgError = true; }).then(function () {
        if (alive && st.view === 'dg') render();
      });
    }

    /** Lấy câu của đề đang mở; đang chờ mà học sinh sang chỗ khác thì trả null */
    async function layCauDg() {
      const de = deDangMo();
      if (!de || st.paperBusy) return null;
      st.paperBusy = de.id;
      st.papersError = false;
      render();
      let qs = null;
      try { qs = await Bank.loadPaper(baseDir, de); } catch (_) { st.papersError = true; }
      st.paperBusy = '';
      if (!alive || st.view !== 'dg' || st.dgDe !== de.id) return null;
      if (!qs) render();
      return qs;
    }

    async function thiDg(k) {
      if (st.exam) { go('exam'); return; }
      const ky = kyThi(), de = deDangMo();
      const phan = k === '*' ? examParts(ky, chonCua(ky)) : ky.phan.filter(function (p) { return p.k === k; });
      const qs = phan && await layCauDg();
      if (!qs || st.exam) return;
      const ma = phan.map(function (p) { return p.k; });
      beginExam(qs.filter(function (q) { return ma.indexOf(q.ph) >= 0; }), phan.reduce(function (t, p) { return t + p.phut; }, 0),
        de.ten + (k === '*' ? '' : ' · ' + phan[0].ten), k === '*' ? de.id : de.id + ':' + k, phan.map(function (p) { return { k: p.k, ten: p.ten }; }));
    }

    async function lamDg(k) {
      const ky = kyThi(), de = deDangMo();
      const qs = await layCauDg();
      if (!qs) return;
      const p = ky.phan.find(function (x) { return x.k === k; });
      st.questions = qs.filter(function (q) { return q.ph === k; });
      st.paper = { id: de.id, ten: de.ten + ' · ' + p.ten, cham: 0 };
      st.type = 'ALL'; st.levels = {}; st.status = 'ALL'; st.page = 1;
      go('practice');
    }

    function tenPhan(q) {
      const p = st.dg && kyThi().phan.find(function (x) { return x.k === q.ph; });
      return p ? p.ten : ' ';
    }

    /** Bài thi chia phần: mỗi lúc hiện một phần, số câu đánh liên tục cả đề */
    function phanHtml(bai, mode) {
      const o = Math.min(bai.o || 0, bai.phan.length - 1);
      const items = [];
      bai.questions.forEach(function (q, i) { if (q.ph === bai.phan[o].k) items.push({ q: q, num: i + 1 }); });
      const once = motLan();
      const tabs = bai.phan.length < 2 ? '' : '<div class="lt-subjects dg-tab" role="group" aria-label="Các phần của đề">' + bai.phan.map(function (p, i) {
        return '<button type="button" class="mst-chip-btn' + (i === o ? ' is-active' : '') + '" aria-pressed="' + (i === o) + '" data-dg-phan="' + i + '">' + esc(p.ten) + ' <span class="mst-tab-count" data-dg-dem="' + esc(p.k) + '">' + demPhan(bai, p.k, mode) + '</span></button>';
      }).join('') + '</div>';
      const html = '<section class="mst-exam-section"><div class="mst-section-banner"><span>' + esc(bai.phan[o].ten) + '</span><span class="mst-section-count">' + items.length + ' câu</span></div>' +
        '<div class="mst-grid cols-1">' + items.map(function (it) { return cardHtml(once(it.q, it.num), it.num, mode); }).join('') + '</div></section>' +
        (o < bai.phan.length - 1 ? '<div class="mst-pagination"><button type="button" class="mst-util-btn is-primary" data-dg-phan="' + (o + 1) + '">Phần tiếp theo: ' + esc(bai.phan[o + 1].ten) + ' <i class="fa-solid fa-arrow-right"></i></button></div>' : '');
      return { html: html, items: items, tabs: tabs };
    }

    function demPhan(bai, k, mode) {
      const qs = bai.questions.filter(function (q) { return q.ph === k; });
      return qs.filter(function (q) { return mode === 'exam' ? hasAnswer(q, bai.answers[q.id]) : gradeOne(q, bai.answers[q.id]).ok; }).length + '/' + qs.length;
    }

    function availability() {
      const c = { TN: 0, DS: 0, TLN: 0 };
      inYear().forEach(function (q) { if (canGrade(q)) c[typeOf(q)]++; });
      return c;
    }

    function setupTotal() {
      const have = availability();
      return PARTS.reduce(function (s, p) { return s + Math.min(have[p[0]], st.want[p[0]] || 0); }, 0);
    }

    function renderSetup() {
      const have = availability();
      const hist = store.get('lichsu', []);
      mainEl.innerHTML =
        '<div class="mst-ribbon">' + modeTabsHtml() + '<div class="mst-ribbon-row">' + menuBtnHtml() +
          '<div class="lt-scope">Thi thử: ' + esc(scopeLabel()) + '</div>' +
          '<button type="button" class="mst-util-btn" data-lt="practice"><i class="fa-solid fa-arrow-left"></i> Về luyện tập</button></div></div>' +
        '<section class="lt-panel"><h3>Chọn đề</h3><div class="lt-presets">' +
          PRESETS.map(function (p, i) {
            const on = p.phut === st.minutes && PARTS.every(function (x) { return p.n[x[0]] === st.want[x[0]]; });
            return '<button type="button" class="lt-preset' + (on ? ' is-active' : '') + '" aria-pressed="' + on + '" data-lt-preset="' + i + '"><strong>' + p.ten + '</strong><span>' + (p.n.TN + p.n.DS + p.n.TLN) + ' câu · ' + p.phut + ' phút</span></button>';
          }).join('') + '</div>' +
          '<div class="lt-fields">' +
            PARTS.map(function (p) {
              const name = TYPES.find(function (t) { return t[0] === p[0]; })[1];
              return '<label>' + name + '<input type="number" inputmode="numeric" min="0" max="' + have[p[0]] + '" value="' + Math.min(have[p[0]], st.want[p[0]]) + '" data-lt-want="' + p[0] + '"><small>có ' + have[p[0]] + ' câu</small></label>';
            }).join('') +
            '<label>Thời gian<input type="number" inputmode="numeric" min="1" max="180" value="' + st.minutes + '" data-lt-minutes><small>phút</small></label>' +
          '</div>' +
          '<p class="mst-muted">Câu được chọn ngẫu nhiên trong mục đang mở. Muốn đề rộng hơn, chọn cả chương hoặc cả lớp trong mục lục. Điểm quy về thang 10; kết quả chỉ lưu trên máy này.</p>' +
          '<button type="button" class="mst-util-btn is-primary lt-big" data-lt="start"></button>' +
        '</section>' +
        (hist.length ? '<section class="lt-panel"><h3>Các lần thi thử gần đây</h3><ul class="lt-hist">' + hist.slice(0, 8).map(function (h) {
          return '<li><strong>' + vnNum(h.score) + '</strong><span>' + esc(h.scope) + '</span><small>' + h.n + ' câu · ' + new Date(h.at).toLocaleDateString('vi-VN') + '</small></li>';
        }).join('') + '</ul></section>' : '');
      syncStartBtn();
    }

    function syncStartBtn() {
      const b = $('[data-lt="start"]');
      if (!b) return;
      const n = setupTotal();
      b.disabled = n === 0;
      b.innerHTML = n ? '<i class="fa-solid fa-play"></i> Bắt đầu làm ' + n + ' câu' : 'Chưa có câu nào để thi';
    }

    // Các câu liền nhau chung một bài đọc: chỉ in bài đọc ở câu đầu
    function motLan() {
      let passage = '', passageAt = 0;
      return function (q, num) {
        if (!q.p) { passage = ''; return q; }
        if (q.p !== passage) { passage = q.p; passageAt = num; return q; }
        return Object.assign({}, q, { p: '', q: '\\textit{(Dùng bài đọc ở câu ' + passageAt + ')}\n\n' + q.q });
      };
    }

    function partsHtml(questions, mode) {
      let num = 0;
      const items = [];
      const once = motLan();
      const html = EXAM_PARTS.map(function (p) {
        const qs = questions.filter(function (q) { return typeOf(q) === p[0]; });
        if (!qs.length) return '';
        return '<section class="mst-exam-section"><div class="mst-section-banner"><span>' + p[1] + '</span><span class="mst-section-count">' + qs.length + ' câu</span></div>' +
          '<div class="mst-grid cols-1">' + qs.map(function (q) { num++; items.push({ q: q, num: num }); return cardHtml(once(q, num), num, mode); }).join('') + '</div></section>';
      }).join('');
      return { html: html, items: items };
    }

    function jumpHtml(items, cls) {
      return '<div class="lt-jump">' + items.map(function (it) {
        return '<button type="button" class="' + cls(it.q) + '" data-lt-jump="' + it.num + '" aria-label="Tới câu ' + it.num + '">' + it.num + '</button>';
      }).join('') + '</div>';
    }

    function renderExam() {
      const ex = st.exam;
      const p = ex.phan ? phanHtml(ex, 'exam') : partsHtml(ex.questions, 'exam');
      mainEl.innerHTML =
        '<div class="mst-ribbon lt-exam-bar"><div class="mst-ribbon-row">' +
          '<span class="lt-clock" data-lt-clock role="timer"></span>' +
          '<span class="lt-scope">' + esc(ex.scope) + '</span>' +
          '<span class="lt-submit" data-lt-submit-box></span></div>' +
          (p.tabs || '') + jumpHtml(p.items, function (q) { return hasAnswer(q, ex.answers[q.id]) ? 'is-done' : ''; }) +
        '</div>' + p.html;
      finishCards(p.items, 'exam');
      syncSubmit();
      tick();
      clearInterval(timer);
      timer = setInterval(tick, 1000);
    }

    function syncSubmit() {
      const box = $('[data-lt-submit-box]');
      if (!box) return;
      const left = st.exam.questions.filter(function (q) { return canGrade(q) && !hasAnswer(q, st.exam.answers[q.id]); }).length;
      box.innerHTML = st.askSubmit
        ? '<span>' + (left ? 'Còn ' + left + ' câu chưa làm. ' : '') + 'Nộp bài?</span>' +
          '<button type="button" class="mst-util-btn" data-lt="cancel-submit">Làm tiếp</button>' +
          '<button type="button" class="mst-util-btn is-primary" data-lt="submit">Nộp</button>'
        : '<button type="button" class="mst-util-btn is-primary" data-lt="ask-submit"><i class="fa-solid fa-paper-plane"></i> Nộp bài</button>';
    }

    function tick() {
      if (!alive || !st.exam) { clearInterval(timer); return; }
      const left = st.exam.endsAt - Date.now();
      if (left <= 0) { submit(true); return; }
      const el = $('[data-lt-clock]');
      if (el) {
        el.innerHTML = '<i class="fa-solid fa-stopwatch"></i> ' + clock(left);
        el.classList.toggle('is-late', left < 60000);
      }
    }

    async function startExam() {
      if (st.starting) return;
      const qs = pickExam(inYear(), st.want);
      if (!qs.length) return;
      st.starting = true;
      const b = $('[data-lt="start"]');
      if (b) { b.disabled = true; b.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang lấy đề...'; }
      try {
        await Bank.loadBodies(qs);
      } catch (_) {
        if (alive && b) { b.disabled = false; b.textContent = 'Không tải được đề, bấm để thử lại'; }
        return;
      } finally {
        st.starting = false;
      }
      // Trong lúc chờ, học sinh có thể đã rời mục này
      if (!alive || st.view !== 'setup' || st.exam) return;
      beginExam(qs, st.minutes, scopeLabel());
    }

    /** paperId: mã đề giữa kì, cuối kì; để trống khi là đề ra ngẫu nhiên */
    function beginExam(qs, minutes, scope, paperId, phan) {
      const now = Date.now();
      const saved = { scope: scope, questions: qs, startedAt: now, endsAt: now + minutes * 60000, paperId: paperId || 0, phan: phan };
      st.exam = Object.assign({}, saved, { answers: {} });
      st.askSubmit = false;
      store.set('lam', null);
      store.set('de', saved);
      go('exam');
    }

    function submit(late) {
      const ex = st.exam;
      if (!ex) return;
      clearInterval(timer);
      const g = gradeExam(ex.questions, ex.answers);
      ex.questions.forEach(function (q) { if (hasAnswer(q, ex.answers[q.id])) done[q.id] = gradeOne(q, ex.answers[q.id]).ok ? 1 : 0; });
      store.set('ketqua', done);
      const dem = DG ? gradeParts(ex.questions, ex.answers) : null;
      store.set('lichsu', [dem ? { at: Date.now(), scope: ex.scope, ok: dem.ok, n: dem.n } : { at: Date.now(), scope: ex.scope, score: g.score, n: ex.questions.length }].concat(store.get('lichsu', [])).slice(0, HISTORY_MAX));
      store.set('de', null);
      store.set('lam', null);
      if (ex.paperId) {
        const best = store.get('dethi', {});
        const cu = best[ex.paperId];
        // Đề có phần tự chọn nên tổng số câu có thể khác nhau: so theo tỉ lệ
        best[ex.paperId] = !dem ? Math.max(g.score, cu || 0) : cu && cu[0] * dem.n >= dem.ok * cu[1] ? cu : [dem.ok, dem.n];
        store.set('dethi', best);
      }
      st.result = {
        phan: ex.phan, dem: dem,
        paperId: ex.paperId || 0,
        scope: ex.scope, questions: ex.questions, answers: ex.answers, score: g.score, parts: g.parts, late: Boolean(late),
        minutes: Math.max(1, Math.round((Math.min(Date.now(), ex.endsAt) - ex.startedAt) / 60000))
      };
      st.exam = null;
      st.askSubmit = false;
      go('result');
    }

    function renderResult() {
      const r = st.result;
      const p = r.phan ? phanHtml(r, 'result') : partsHtml(r.questions, 'result');
      mainEl.innerHTML =
        '<section class="lt-panel lt-result"><div class="lt-score"><strong>' + (r.dem ? r.dem.ok : vnNum(r.score)) + '</strong><span>/ ' + (r.dem ? r.dem.n + ' câu đúng' : '10') + '</span></div>' +
          '<div><h3>' + (r.late ? 'Hết giờ, bài đã được nộp' : 'Đã nộp bài') + '</h3><p class="mst-muted">' + esc(r.scope) + ' · làm trong ' + r.minutes + ' phút</p><ul>' +
            (r.dem ? r.phan.map(function (x) {
              const v = r.dem.phan[x.k] || { ok: 0, n: 0 };
              return '<li>' + esc(x.ten) + ': đúng <strong>' + v.ok + '/' + v.n + '</strong> câu</li>';
            }) : PARTS.filter(function (x) { return r.parts[x[0]]; }).map(function (x) {
              const v = r.parts[x[0]];
              return '<li>' + x[1] + ': đúng trọn <strong>' + v.ok + '/' + v.n + '</strong> câu</li>';
            })).join('') + '</ul>' + (r.dem ? '<p class="mst-muted">Trường có cách quy đổi điểm riêng, nên số câu đúng chỉ để em theo dõi sức mình.</p>' : '') + (r.questions.every(canGrade) ? '' : '<p class="mst-muted">Điểm chỉ tính các câu máy chấm được.</p>') + '</div>' +
          '<div class="lt-result-actions"><button type="button" class="mst-util-btn is-primary" data-lt="' + (DG ? 'dg-list' : r.paperId ? 'papers' : 'setup') + '">Làm đề khác</button>' +
            (DG ? '<button type="button" class="mst-util-btn" data-lt="papers">Về đề này</button>' : '<button type="button" class="mst-util-btn" data-lt="practice">Về luyện tập</button>') + '</div>' +
          (p.tabs || '') + jumpHtml(p.items, function (q) { return !canGrade(q) ? '' : gradeOne(q, r.answers[q.id]).ok ? 'is-ok' : 'is-bad'; }) +
        '</section>' + p.html;
      finishCards(p.items, 'result');
    }

    function render() {
      if (!alive) return;
      if (st.view !== 'exam') clearInterval(timer);
      syncMenu();
      if (st.view === 'exam' && st.exam) renderExam();
      else if (st.view === 'result' && st.result) renderResult();
      else if (DG && !(st.view === 'practice' && st.paper)) { st.view = 'dg'; renderDgnl(); }
      else if (st.view === 'papers') renderPapers();
      else if (st.view === 'setup' && !st.loading && !st.error) renderSetup();
      else { if (st.view !== 'setup') st.view = 'practice'; renderPractice(); }
    }

    function go(view) {
      st.view = view;
      render();
      if (container.scrollIntoView) container.scrollIntoView({ block: 'start' });
    }

    async function load() {
      const id = ++loadId;
      const key = st.sel;
      st.loading = true;
      st.error = '';
      st.bodyError = false;
      render();
      try {
        const path = findPath(st.menu, key);
        const chapters = path[1] ? [path[1]] : path[0].groups.reduce(function (a, g) { return a.concat(g.chapters); }, []);
        const parts = await Promise.all(chapters.map(function (c) { return Bank.loadChapter(baseDir, st.manifest, c.key); }));
        if (!alive || id !== loadId) return;
        st.questions = parts.reduce(function (a, x) { return a.concat(x); }, []).filter(function (q) { return matchesKey(q, key); });
        if (st.year && !inYear().length) st.year = ''; // mục mới không có câu của năm đang chọn
      } catch (_) {
        if (!alive || id !== loadId) return;
        st.questions = [];
        st.error = 'Không tải được câu hỏi. Kiểm tra mạng rồi thử lại.';
      }
      st.loading = false;
      render();
    }

    function pick(key) {
      st.sel = key;
      st.page = 1;
      st.drawer = false;
      st.paper = null;
      if (st.view !== 'setup') st.view = 'practice';
      st.open[key] = true;
      renderMenu();
      load();
    }

    /** Mở một môn: chọn sẵn chương đầu của lớp đang học (hoặc lớp gần nhất có câu) */
    function openSubject(mon) {
      const cur = findPath(st.menu || [], st.sel)[0];
      const want = cur ? cur.num : Number(o.grade);
      st.mon = mon;
      st.menu = buildMenu(st.manifest, mon);
      const g = st.menu.find(function (x) { return x.num === want; }) || st.menu[0];
      if (!g) throw new Error('trống');
      const ch = g.groups[0] && g.groups[0].chapters[0];
      st.open[g.key] = true;
      st.sel = ch ? ch.key : g.key;
      st.open[st.sel] = true;
      st.page = 1;
      renderMenu();
      return load();
    }

    async function boot() {
      st.loading = true;
      st.error = '';
      render();
      try {
        const manifest = await Bank.fetchManifest(manifestUrl);
        if (!alive) return;
        st.manifest = manifest;
        const mons = cacMon();
        const conMon = mons.some(function (m) { return m.key === st.mon; });
        if (!conMon) { st.mon = mons[0].key; st.sel = ''; }
        if (st.paper && !cacMonDe().some(function (m) { return m.key === st.paper.mon; })) st.paper = null;
        // Mở lại đúng mục đang xem nếu mục đó còn
        const menu = buildMenu(manifest, st.mon);
        const cuoi = st.sel ? findPath(menu, st.sel).pop() : null;
        if (!cuoi || cuoi.key !== st.sel) { await openSubject(st.mon); return; }
        st.menu = menu;
        renderMenu();
        await (st.paper ? napDe() : load());
      } catch (_) {
        if (!alive) return;
        st.loading = false;
        st.error = 'Không tải được kho câu hỏi. Kiểm tra mạng rồi thử lại.';
        render();
      }
    }

    // ---------- Sự kiện ----------

    function setAnswer(card, q, a) {
      if (st.view === 'exam') {
        st.exam.answers[q.id] = a;
        store.set('lam', st.exam.answers);
        const b = $('[data-lt-jump="' + card.getAttribute('data-lt-num') + '"]');
        if (b) b.classList.toggle('is-done', hasAnswer(q, a));
        if (st.askSubmit) syncSubmit();
        const d = q.ph && $('[data-dg-dem="' + q.ph + '"]');
        if (d) d.textContent = demPhan(st.exam, q.ph, 'exam');
      } else {
        st.answers[q.id] = a;
      }
    }

    function flash(card, text) {
      const n = card.querySelector('.lt-note');
      if (n) n.innerHTML = '<strong class="lt-bad">' + esc(text) + '</strong>';
    }

    const actions = {
      menu: function () { if (isNarrow()) st.drawer = !st.drawer; else st.menuHidden = !st.menuHidden; syncMenu(); },
      drawer: function () { st.drawer = false; syncMenu(); },
      'open-all': function () {
        // Mở tới cấp bài của lớp đang chọn; mở tất cả các lớp một lúc thì quá dài
        const g = findPath(st.menu || [], st.sel)[0];
        if (!g) return;
        st.open[g.key] = true;
        g.groups.forEach(function (gr) { gr.chapters.forEach(function (c) { st.open[c.key] = true; c.lessons.forEach(function (l) { st.open[l.key] = true; }); }); });
        renderMenu();
      },
      'close-all': function () { st.open = {}; renderMenu(); },
      retry: function () { if (!st.menu) boot(); else if (st.paper) napDe(); else load(); },
      papers: openPapers,
      'dg-list': function () { st.dgDe = ''; st.paper = null; st.papersError = false; go('dg'); },
      'dg-tai': taiDgnl,
      'more-papers': function () { st.paperMax += PAPER_STEP; paintPapers(); },
      'by-topic': function () {
        if (!st.paper) { go('practice'); return; }
        st.paper = null;
        st.page = 1;
        st.view = 'practice';
        if (st.menu) load(); else boot();
      },
      setup: function () { if (st.exam) go('exam'); else go('setup'); },
      practice: function () { go('practice'); },
      resume: function () { go('exam'); },
      start: startExam,
      'ask-submit': function () { st.askSubmit = true; syncSubmit(); },
      'cancel-submit': function () { st.askSubmit = false; syncSubmit(); },
      submit: function () { submit(false); }
    };

    function onClick(ev) {
      const at = function (name) { const el = ev.target.closest('[' + name + ']'); return el && container.contains(el) && !el.disabled ? el : null; };
      let el;
      if ((el = at('data-lt'))) { actions[el.getAttribute('data-lt')](); return; }
      if ((el = at('data-lt-toggle'))) {
        const k = el.getAttribute('data-lt-toggle');
        st.open[k] = !st.open[k];
        renderMenu();
        const back = treeEl.querySelector('[data-lt-toggle="' + k + '"]');
        if (back) back.focus();
        return;
      }
      if ((el = at('data-lt-pick'))) {
        const k = el.getAttribute('data-lt-pick');
        // Bấm lại đúng mục đang chọn thì mở / thu gọn nó
        if (k === st.sel && !st.error) { st.open[k] = !st.open[k]; renderMenu(); } else pick(k);
        return;
      }
      if ((el = at('data-lt-mon'))) {
        const k = el.getAttribute('data-lt-mon');
        if (k === st.mon) return;
        st.menuQuery = '';
        $('[data-lt-menu-query]').value = '';
        if (st.view !== 'setup') st.view = 'practice';
        openSubject(k);
        return;
      }
      if ((el = at('data-dg-ky'))) { st.dgKy = el.getAttribute('data-dg-ky'); render(); $('[data-dg-ky="' + st.dgKy + '"]').focus(); return; }
      if ((el = at('data-dg-de'))) { st.dgDe = el.getAttribute('data-dg-de'); st.dgKy = deDangMo().ky; go('dg'); return; }
      if ((el = at('data-dg-chon'))) {
        const k = el.getAttribute('data-dg-chon'), ky = kyThi();
        st.dgChon[ky.key] = toggleElective(ky, chonCua(ky), k);
        render();
        $('[data-dg-chon="' + k + '"]').focus();
        return;
      }
      if ((el = at('data-dg-thi'))) { thiDg(el.getAttribute('data-dg-thi')); return; }
      if ((el = at('data-dg-lam'))) { lamDg(el.getAttribute('data-dg-lam')); return; }
      if ((el = at('data-dg-phan'))) { (st.view === 'exam' ? st.exam : st.result).o = Number(el.getAttribute('data-dg-phan')); go(st.view); return; }
      if ((el = at('data-lt-paper'))) { practisePaper(el.getAttribute('data-lt-paper')); return; }
      if ((el = at('data-lt-exam'))) { examPaper(el.getAttribute('data-lt-exam')); return; }
      if ((el = at('data-lt-pf'))) {
        const k = el.getAttribute('data-lt-pf'), v = el.getAttribute('data-v');
        st.pf[k] = k === 'lop' ? Number(v) : v;
        if (k === 'mon' || k === 'lop') st.pf.ki = '';
        st.paperMax = PAPER_STEP;
        paintPapers();
        const same = $('[data-lt-pf="' + k + '"][data-v="' + v + '"]');
        if (same) same.focus();
        return;
      }
      if ((el = at('data-lt-pview'))) { look.pview = el.getAttribute('data-lt-pview'); store.set('hienthi', look); paintPapers(); $('[data-lt-pview="' + look.pview + '"]').focus(); return; }
      if ((el = at('data-lt-type'))) { st.type = el.getAttribute('data-lt-type'); st.page = 1; render(); return; }
      if ((el = at('data-lt-level'))) { const k = el.getAttribute('data-lt-level'); st.levels[k] = !st.levels[k]; st.page = 1; render(); return; }
      if ((el = at('data-lt-status'))) { st.status = el.getAttribute('data-lt-status'); st.checked = {}; st.shown = {}; st.answers = {}; st.page = 1; render(); return; }
      if ((el = at('data-lt-cols'))) { st.cols = Number(el.getAttribute('data-lt-cols')); render(); return; }
      if ((el = at('data-lt-page'))) { st.page = Number(el.getAttribute('data-lt-page')); go('practice'); return; }
      if ((el = at('data-lt-preset'))) { const p = PRESETS[el.getAttribute('data-lt-preset')]; st.want = Object.assign({}, p.n); st.minutes = p.phut; render(); return; }
      if ((el = at('data-lt-jump'))) {
        const target = $('.mst-qcard[data-lt-num="' + el.getAttribute('data-lt-jump') + '"]');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }

      const card = ev.target.closest('.mst-qcard');
      const q = card && questionOf(card);
      if (!q || st.view === 'result') return;
      const locked = st.view === 'practice' && st.checked[q.id];
      if (at('data-lt-check')) {
        const a = st.answers[q.id];
        if (!hasAnswer(q, a)) { flash(card, 'Hãy trả lời trước khi kiểm tra.'); return; }
        done[q.id] = gradeOne(q, a).ok ? 1 : 0;
        store.set('ketqua', done);
        st.checked[q.id] = true;
        st.shown[q.id] = true;
        refreshCard(card, q);
        const pr = $('[data-lt-progress]');
        if (pr) pr.innerHTML = progressHtml();
        return;
      }
      if (at('data-lt-redo')) { delete st.checked[q.id]; delete st.shown[q.id]; delete st.answers[q.id]; refreshCard(card, q); return; }
      if (at('data-lt-sol')) { st.shown[q.id] = !st.shown[q.id]; refreshCard(card, q); return; }
      if (locked) return;
      if ((el = at('data-mst-opt')) && el.classList.contains('is-interactive')) {
        card.querySelectorAll('[data-mst-opt]').forEach(function (x) { x.classList.toggle('is-selected', x === el); });
        setAnswer(card, q, el.getAttribute('data-mst-opt'));
        return;
      }
      if ((el = at('data-mst-tf-sub'))) {
        const old = st.view === 'exam' ? st.exam.answers[q.id] : st.answers[q.id];
        const a = Object.assign({}, old);
        a[el.getAttribute('data-mst-tf-sub')] = el.getAttribute('data-mst-tf-val') === 'true';
        el.parentNode.querySelectorAll('[data-mst-tf-sub]').forEach(function (x) { x.classList.toggle('is-selected', x === el); });
        setAnswer(card, q, a);
      }
    }

    function onInput(ev) {
      const t = ev.target;
      if (t.hasAttribute('data-lt-set')) {
        const k = t.getAttribute('data-lt-set');
        if (k === 'year') st.year = t.value;
        else { look[k] = k === 'size' ? Number(t.value) : t.value; store.set('hienthi', look); }
        st.page = 1;
        if (k === 'psort') { st.paperMax = PAPER_STEP; paintPapers(); } else render();
        const same = $('[data-lt-set="' + k + '"]');
        if (same) same.focus();
        return;
      }
      if (t.hasAttribute('data-lt-paper-query')) { st.pf.text = t.value; st.paperMax = PAPER_STEP; paintPapers(); return; }
      if (t.hasAttribute('data-lt-menu-query')) { st.menuQuery = t.value; renderMenu(); return; }
      if (t.hasAttribute('data-lt-want')) {
        st.want[t.getAttribute('data-lt-want')] = Math.min(Number(t.max), Math.max(0, Math.floor(Number(t.value)) || 0));
        syncStartBtn();
        return;
      }
      if (t.hasAttribute('data-lt-minutes')) { st.minutes = Math.min(180, Math.max(1, Math.floor(Number(t.value)) || 1)); return; }
      if (t.hasAttribute('data-mst-sa-input') && st.view !== 'result') {
        const card = t.closest('.mst-qcard');
        const q = questionOf(card);
        if (q && !(st.view === 'practice' && st.checked[q.id])) setAnswer(card, q, t.value);
      }
    }

    // Menu chọn của trang chính (thay cho menu của trình duyệt) chỉ báo bằng change, không có input
    function onChange(ev) { if (ev.target.hasAttribute('data-lt-set')) onInput(ev); }

    function onKey(ev) {
      if (ev.key === 'Escape' && st.drawer) { actions.drawer(); return; }
      if (ev.key === 'Enter' && ev.target.hasAttribute('data-mst-sa-input') && st.view === 'practice') {
        const b = ev.target.closest('.mst-qcard').querySelector('[data-lt-check]');
        if (b) b.click();
        return;
      }
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('mst-opt-tile')) { ev.preventDefault(); ev.target.click(); }
    }

    container.addEventListener('click', onClick);
    container.addEventListener('input', onInput);
    container.addEventListener('change', onChange);
    container.addEventListener('keydown', onKey);

    // Tải lại trang giữa lúc thi: lấy lại đề và câu trả lời đã lưu
    if (!st.exam) {
      const saved = store.get('de', null);
      if (saved && Array.isArray(saved.questions) && saved.questions.length && saved.endsAt) {
        st.exam = Object.assign(saved, { answers: store.get('lam', {}) });
        st.view = 'exam';
      }
    }
    if (DG) {
      if (st.dg) render(); else taiDgnl();
    } else if (st.menu) {
      renderMenu();
      if (st.loading || st.error) { if (st.paper) napDe(); else load(); } else render();
    } else {
      boot();
    }
    if (st.exam && st.exam.endsAt <= Date.now()) submit(true);

    return {
      refresh: render,
      /** Trang chính hỏi trước khi tự vẽ lại, để không cắt ngang lúc đang làm bài */
      isBusy: function () { return st.view === 'exam' && Boolean(st.exam); },
      destroy: function () {
        alive = false;
        clearInterval(timer);
        container.removeEventListener('click', onClick);
        container.removeEventListener('input', onInput);
        container.removeEventListener('change', onChange);
        container.removeEventListener('keydown', onKey);
      }
    };
  }

  return {
    mount: mount, chonMon: chonMon, buildMenu: buildMenu, findPath: findPath, matchesKey: matchesKey,
    canGrade: canGrade, gradeOne: gradeOne, gradeExam: gradeExam, pickExam: pickExam, gradeParts: gradeParts, toggleElective: toggleElective, examParts: examParts, filterPapers: filterPapers,
    sortPapers: sortPapers, sortQuestions: sortQuestions, cohort: cohort,
    forget: function () { _memory.clear(); }
  };
}));
