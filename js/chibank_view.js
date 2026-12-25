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
    '2': { code: '2', num: 12, label: 'Toán 12', band: 'THPT' },
    '1': { code: '1', num: 11, label: 'Toán 11', band: 'THPT' },
    '0': { code: '0', num: 10, label: 'Toán 10', band: 'THPT' },
    '9': { code: '9', num: 9, label: 'Toán 9', band: 'THCS' },
    '8': { code: '8', num: 8, label: 'Toán 8', band: 'THCS' },
    '7': { code: '7', num: 7, label: 'Toán 7', band: 'THCS' },
    '6': { code: '6', num: 6, label: 'Toán 6', band: 'THCS' }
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
  const _shardCache = new Map();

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

  function resolveShardUrl(baseDir, shardFile) {
    if (!shardFile) return '';
    if (/^https?:\/\//i.test(shardFile) || shardFile.startsWith('/')) return shardFile;
    if (shardFile.startsWith(baseDir + '/')) return shardFile;
    return baseDir + '/' + shardFile.replace(/^\.\//, '');
  }

  async function fetchManifest(manifestUrl) {
    if (_manifestCache.has(manifestUrl)) return _manifestCache.get(manifestUrl);
    const res = await fetch(manifestUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error('Không tải được manifest Chi-Bank (' + res.status + ')');
    const data = await res.json();
    _manifestCache.set(manifestUrl, data);
    return data;
  }

  async function fetchShard(shardUrl) {
    if (_shardCache.has(shardUrl)) return _shardCache.get(shardUrl);
    const res = await fetch(shardUrl);
    if (!res.ok) throw new Error('Không tải được shard ' + shardUrl + ' (' + res.status + ')');
    const data = await res.json();
    const arr = Array.isArray(data) ? data : (Array.isArray(data.questions) ? data.questions : []);
    _shardCache.set(shardUrl, arr);
    return arr;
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

    function pushQuestion(q) {
      const idTag = q.id6 ? '%[' + q.id6 + ']' : '';
      lines.push('\\begin{ex}' + idTag);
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
      basket: new Map(),         // id -> question object
      previewModalOpen: false,
      texPreviewMode: false,
      texPreviewFilename: '',
      texPreviewQuestions: []
    };

    function getShardsForGrade(gradeCode) {
      if (!state.manifest || !Array.isArray(state.manifest.shards)) return [];
      return state.manifest.shards.filter(function (sh) {
        return normalizeGradeCode(sh.grade) === gradeCode;
      });
    }

    function getGradeCount(gradeCode) {
      const shards = getShardsForGrade(gradeCode);
      let sum = 0;
      for (let i = 0; i < shards.length; i++) sum += (shards[i].count || 0);
      return sum;
    }

    function getChapterKey(sh) {
      return normalizeGradeCode(sh.grade) + String(sh.subject || '') + String(sh.chapter || '');
    }

    function buildChaptersForGrade(gradeCode) {
      const shards = getShardsForGrade(gradeCode);
      const map = new Map();
      shards.forEach(function (sh) {
        const key = getChapterKey(sh);
        if (!map.has(key)) {
          map.set(key, {
            key: key,
            subject: sh.subject || '',
            chapter: sh.chapter || '',
            label: sh.label || ('Chương ' + (sh.chapter || '') + ' (' + key + ')'),
            count: 0,
            shards: [],
            lessons: []
          });
        }
        const entry = map.get(key);
        entry.count += (sh.count || 0);
        entry.shards.push(sh);
      });

      // Attach lessons from manifest.tree if present
      const tree = state.manifest && state.manifest.tree;
      if (tree && typeof tree === 'object') {
        map.forEach(function (chap, key) {
          const subject = tree[gradeCode] && tree[gradeCode].subjects && tree[gradeCode].subjects[chap.subject];
          const treeNode = tree[key] || (subject && subject.chapters && subject.chapters[key]);
          if (treeNode && treeNode.lessons && typeof treeNode.lessons === 'object') {
            Object.keys(treeNode.lessons).forEach(function (lsKey) {
              const lsVal = treeNode.lessons[lsKey];
              chap.lessons.push({
                key: lsKey,
                label: typeof lsVal === 'string' ? lsVal : (lsVal.label || ('Bài ' + lsKey)),
                count: typeof lsVal === 'object' ? (lsVal.count || 0) : 0
              });
            });
          }
        });
      }

      return Array.from(map.values());
    }

    async function loadCurrentSelectionQuestions() {
      if (!state.manifest) return;
      state.loadingShard = true;
      render();
      try {
        const chapters = buildChaptersForGrade(state.gradeCode);
        let targetShards = [];
        if (state.selectedChapterKey === 'ALL') {
          // Load up to first 6 shards of grade or all shards of grade
          chapters.forEach(function (ch) {
            ch.shards.forEach(function (sh) { targetShards.push(sh); });
          });
        } else {
          const found = chapters.find(function (ch) { return ch.key === state.selectedChapterKey; });
          if (found) targetShards = found.shards;
        }
        const results = await Promise.all(targetShards.map(function (sh) {
          return fetchShard(resolveShardUrl(baseDir, sh.file)).catch(function () { return []; });
        }));
        const merged = [];
        results.forEach(function (arr) {
          for (let i = 0; i < arr.length; i++) merged.push(arr[i]);
        });
        state.loadedQuestions = merged;
        state.page = 1;
      } catch (err) {
        state.error = err.message || 'Lỗi tải dữ liệu câu hỏi.';
      } finally {
        state.loadingShard = false;
        render();
      }
    }

    function getActiveSourceQuestions() {
      return state.texPreviewMode ? state.texPreviewQuestions : state.loadedQuestions;
    }

    function getFilteredQuestions() {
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
        if (query) {
          const hay = ((q.q || '') + ' ' + (q.id6 || '') + ' ' + (q.id || '') + ' ' + (q.sol || '')).toLowerCase();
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
      const bandGrades = state.band === 'THPT' ? ['2', '1', '0'] : ['9', '8', '7', '6'];
      const chapters = buildChaptersForGrade(state.gradeCode);
      const tq = state.treeSearch.trim().toLowerCase();
      const visibleChapters = tq
        ? chapters.filter(function (ch) {
            if (ch.label.toLowerCase().indexOf(tq) !== -1 || ch.key.toLowerCase().indexOf(tq) !== -1) return true;
            return ch.lessons.some(function (ls) { return ls.label.toLowerCase().indexOf(tq) !== -1; });
          })
        : chapters;

      const totalPublished = (state.manifest && state.manifest.publishedQuestions) || 0;
      const totalBank = (state.manifest && state.manifest.totalBankQuestions) || totalPublished;

      return (
        '<aside class="mst-sidebar' + (state.mobileSidebarOpen ? ' is-open' : '') + '">' +
          '<div class="mst-sidebar-head">' +
            '<div class="mst-sidebar-brand">' +
              '<i class="fa-solid fa-database"></i>' +
              '<div>' +
                '<div class="mst-sidebar-title">Chi-Bank Toán</div>' +
                '<div class="mst-sidebar-sub">' + totalPublished.toLocaleString('vi-VN') + ' / ' + totalBank.toLocaleString('vi-VN') + ' câu</div>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="mst-icon-btn mst-mobile-only" data-cb-toggle-sidebar="1" title="Đóng mục lục">' +
              '<i class="fa-solid fa-xmark"></i>' +
            '</button>' +
          '</div>' +

          '<div class="mst-band-tabs" role="tablist">' +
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
              '<span class="mst-tree-label"><i class="fa-solid fa-layer-group"></i> Tất cả ' + GRADE_META[state.gradeCode].label + '</span>' +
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
      if (state.loadingShard) {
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
            gridHtml +
            paginationHtml +
          '</div>' +
        '</div>' +
        renderBasketBarHtml() +
        renderPreviewModalHtml();

      if (root.MathRenderer && root.MathRenderer.renderMathInElementSafe) {
        root.MathRenderer.renderMathInElementSafe(container);
      }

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
          title: 'Đề Toán ' + gradeNum + ' từ Chi-Bank (' + state.basket.size + ' câu)'
        });
        triggerDownloadText('chibank_toan' + gradeNum + '_' + state.basket.size + 'cau.tex', tex);
        return;
      }
      if (t.closest('[data-cb-basket-publish]') && typeof o.onPublishExam === 'function') {
        const gradeNum = GRADE_META[state.gradeCode] ? GRADE_META[state.gradeCode].num : 12;
        const assembled = assembleExamPayload(Array.from(state.basket.values()), {
          title: 'Đề Toán ' + gradeNum + ' (Chi-Bank · ' + state.basket.size + ' câu)',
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
        // Pick first grade that has shards if default '2' is empty
        if (getGradeCount(state.gradeCode) === 0 && Array.isArray(manifest.shards) && manifest.shards.length > 0) {
          state.gradeCode = normalizeGradeCode(manifest.shards[0].grade);
          state.band = GRADE_META[state.gradeCode] ? GRADE_META[state.gradeCode].band : 'THPT';
        }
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
        if (container._cbCleanup) container._cbCleanup();
      }
    };
  }

  return {
    mount: mount,
    fetchManifest: fetchManifest,
    fetchShard: fetchShard,
    exportQuestionsToTex: exportQuestionsToTex,
    assembleExamPayload: assembleExamPayload
  };
}));
