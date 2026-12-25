/**
 * MathRenderer — Vietnamese ex_test.sty LaTeX Preprocessor, KaTeX Helper,
 * MST-Bank Question Card Renderer & Exam Question View.
 * Exposes window.MathRenderer (and module.exports in Node).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.MathRenderer = factory(root);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const LEVEL_INFO = {
    N: { short: 'NB', label: 'Nhận biết' },
    H: { short: 'TH', label: 'Thông hiểu' },
    V: { short: 'VD', label: 'Vận dụng' },
    C: { short: 'VDC', label: 'Vận dụng cao' }
  };

  const PART_META = [
    { part: 1, type: 'TN', title: 'Phần I. Trắc nghiệm nhiều phương án lựa chọn', short: 'Phần I (TN)' },
    { part: 2, type: 'DS', title: 'Phần II. Trắc nghiệm đúng sai', short: 'Phần II (ĐS)' },
    { part: 3, type: 'TLN', title: 'Phần III. Trắc nghiệm trả lời ngắn', short: 'Phần III (TLN)' },
    { part: 4, type: 'TL', title: 'Phần IV. Tự luận', short: 'Phần IV (TL)' }
  ];

  const LETTERS = ['A', 'B', 'C', 'D'];
  const SUB_KEYS = ['a', 'b', 'c', 'd'];

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isEscaped(str, pos) {
    let bs = 0;
    for (let k = pos - 1; k >= 0 && str[k] === '\\'; k--) bs++;
    return (bs % 2) === 1;
  }

  function extractBraceGroups(str, startIdx, maxGroups) {
    const limit = typeof maxGroups === 'number' ? maxGroups : 2;
    const groups = [];
    let optArg = '';
    let i = startIdx;
    const n = str.length;

    while (i < n && groups.length < limit) {
      while (i < n && /\s/.test(str[i])) i++;
      if (groups.length === 0 && str[i] === '[') {
        let bDepth = 1;
        const optStart = i + 1;
        i++;
        while (i < n && bDepth > 0) {
          if (!isEscaped(str, i)) {
            if (str[i] === '[') bDepth++;
            else if (str[i] === ']') bDepth--;
          }
          i++;
        }
        if (bDepth === 0) optArg = str.slice(optStart, i - 1);
        while (i < n && /\s/.test(str[i])) i++;
      }
      if (str[i] !== '{') break;
      let depth = 1;
      const contentStart = i + 1;
      i++;
      while (i < n && depth > 0) {
        if (!isEscaped(str, i)) {
          if (str[i] === '{') depth++;
          else if (str[i] === '}') depth--;
        }
        i++;
      }
      if (depth === 0) {
        groups.push(str.slice(contentStart, i - 1));
      } else {
        break;
      }
    }
    if (typeof document !== 'undefined') {
    ensureGlobalLightboxListener();
  }

  return { groups, optArg, endIdx: i };
  }

  /**
   * Replace a 1-arg LaTeX command `\cmd{body}` using balanced brace scanning.
   */
  function replaceUnaryCommand(str, cmdName, replacer) {
    const re = new RegExp('\\\\' + cmdName + '(?![a-zA-Z])', 'g');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      const { groups, optArg, endIdx } = extractBraceGroups(str, m.index + m[0].length, 1);
      if (groups.length === 1) {
        out += str.slice(last, m.index) + replacer(groups[0], optArg);
        last = endIdx;
        re.lastIndex = last;
      }
    }
    out += str.slice(last);
    return out;
  }

  /**
   * Replace a 2-arg LaTeX command `\cmd[opt]{a}{b}` using balanced brace scanning.
   */
  function replaceBinaryCommand(str, cmdName, replacer) {
    const re = new RegExp('\\\\' + cmdName + '(?![a-zA-Z])', 'g');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      const { groups, optArg, endIdx } = extractBraceGroups(str, m.index + m[0].length, 2);
      if (groups.length === 2) {
        out += str.slice(last, m.index) + replacer(groups[0], groups[1], optArg);
        last = endIdx;
        re.lastIndex = last;
      }
    }
    out += str.slice(last);
    return out;
  }

  /**
   * Normalize Vietnamese ex_test.sty math macros inside LaTeX math expressions.
   */
  function normalizeMathMacros(mathTex) {
    let s = String(mathTex || '');
    // \heva{...} -> \left\{\begin{aligned}...\end{aligned}\right.
    s = replaceUnaryCommand(s, 'heva', function (inner) {
      const body = normalizeMathMacros(inner);
      return '\\left\\{\\begin{aligned}' + body + '\\end{aligned}\\right.';
    });
    // \hoac{...} -> \left[\begin{aligned}...\end{aligned}\right.
    s = replaceUnaryCommand(s, 'hoac', function (inner) {
      const body = normalizeMathMacros(inner);
      return '\\left[\\begin{aligned}' + body + '\\end{aligned}\\right.';
    });
    // \vec{...} -> \overrightarrow{...}
    s = replaceUnaryCommand(s, 'vec', function (inner) {
      return '\\overrightarrow{' + inner + '}';
    });
    // {,} -> , (Vietnamese decimal comma spacing in math mode)
    s = s.replace(/\{,\}/g, ',');
    // Common Vietnamese aliases
    s = s.replace(/\\allowdisplaybreaks\b/g, '');
    s = s.replace(/\\break\b/g, '');
    s = s.replace(/\\operatorname\{([^}]+)\}/g, '\\operatorname{$1}');
    return s;
  }

  /**
   * Convert a LaTeX `tabular` body to a clean bordered HTML table.
   */
  function convertTabularToHtml(body, figs, opts) {
    let clean = String(body || '')
      .replace(/\\(?:hline|toprule|midrule|bottomrule|hdashline)\b/g, '')
      .replace(/\\cline\{[^{}]*\}/g, '')
      .trim();
    const rawRows = clean.split(/\\\\(?:\s*\[[^\]]*\])?/).map(function (r) { return r.trim(); }).filter(Boolean);
    if (rawRows.length === 0) return '';
    let html = '<div class="mst-table-wrap"><table class="mst-table"><tbody>';
    for (let i = 0; i < rawRows.length; i++) {
      const cells = rawRows[i].split('&');
      html += '<tr>';
      for (let j = 0; j < cells.length; j++) {
        let cell = cells[j].trim();
        let colspan = 1;
        const mcMatch = cell.match(/^\\multicolumn\{(\d+)\}\{[^{}]*\}\{([\s\S]*)\}$/);
        if (mcMatch) {
          colspan = parseInt(mcMatch[1], 10) || 1;
          cell = mcMatch[2];
        }
        const tag = i === 0 ? 'th' : 'td';
        const spanAttr = colspan > 1 ? ' colspan="' + colspan + '"' : '';
        html += '<' + tag + spanAttr + '>' + preprocessLatexToHtml(cell, figs, opts) + '</' + tag + '>';
      }
      html += '</tr>';
    }
    html += '</tbody></table></div>';
    return html;
  }

  function resolveFigUrl(hash, figs, opts) {
    if (figs && figs[hash]) {
      if (typeof figs[hash] === 'string') return figs[hash];
      if (figs[hash].url) return figs[hash].url;
    }
    const base = (opts && opts.figBaseUrl) ? opts.figBaseUrl.replace(/\/$/, '') : 'bank/figs';
    return base + '/' + encodeURIComponent(hash) + '.svg';
  }

  function renderFigPlaceholderHtml(hash, figs, opts) {
    const url = resolveFigUrl(hash, figs, opts);
    const safeUrl = escapeHtml(url);
    return (
      '<figure class="mst-fig-box" data-fig-hash="' + escapeHtml(hash) + '">' +
        '<img src="' + safeUrl + '" alt="Hình minh họa" loading="lazy" />' +
        '<button type="button" class="mst-fig-zoom" data-mst-zoom-src="' + safeUrl + '" title="Phóng to hình">' +
          '<i class="fa-solid fa-magnifying-glass-plus"></i>' +
        '</button>' +
      '</figure>'
    );
  }

  function renderTikzFallbackHtml(opts) {
    const showPdfBtn = !opts || opts.hasPdf !== false;
    return (
      '<div class="mst-tikz-fallback">' +
        '<i class="fa-solid fa-draw-polygon"></i>' +
        '<span>Hình vẽ TikZ — xem chi tiết trong PDF gốc</span>' +
        (showPdfBtn
          ? '<button type="button" class="mst-tikz-pdf-btn" data-mst-action="open-pdf">Xem PDF</button>'
          : '') +
      '</div>'
    );
  }

  /**
   * Preprocess Vietnamese `ex_test.sty` LaTeX into clean KaTeX-ready HTML.
   * Safe against raw `<`/`>` inside math expressions.
   */
  function preprocessLatexToHtml(rawTex, figs, opts) {
    if (!rawTex) return '';
    let s = String(rawTex).normalize('NFC').replace(/\r\n?/g, '\n');

    const htmlTokens = [];
    const mathTokens = [];
    function pushHtml(html) {
      const idx = htmlTokens.length;
      htmlTokens.push(html);
      return '\uE000HTML' + idx + '\uE001';
    }
    function pushMath(delimOpen, mathBody, delimClose) {
      const idx = mathTokens.length;
      mathTokens.push(delimOpen + normalizeMathMacros(mathBody) + delimClose);
      return '\uE000MATH' + idx + '\uE001';
    }

    // 1. Handle `\immini[opt]{left}{right}` recursively before math/text tokenization
    s = replaceBinaryCommand(s, 'immini', function (left, right) {
      const leftHtml = preprocessLatexToHtml(left, figs, opts);
      const rightHtml = preprocessLatexToHtml(right, figs, opts);
      return pushHtml(
        '<div class="mst-immini">' +
          '<div class="mst-immini-text">' + leftHtml + '</div>' +
          '<div class="mst-immini-fig">' + rightHtml + '</div>' +
        '</div>'
      );
    });

    // 2. Replace `[[FIG:<hash>]]` and `\cbfig{<hash>}` with figure boxes
    s = s.replace(/\[\[FIG:([a-zA-Z0-9_-]+)\]\]/g, function (_, hash) {
      return pushHtml(renderFigPlaceholderHtml(hash, figs, opts));
    });
    s = s.replace(/\\cbfig\{([a-zA-Z0-9_-]+)\}/g, function (_, hash) {
      return pushHtml(renderFigPlaceholderHtml(hash, figs, opts));
    });

    // 3. Replace raw `\begin{tikzpicture}...\end{tikzpicture}` with clean fallback pill
    s = s.replace(/\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/gi, function () {
      return pushHtml(renderTikzFallbackHtml(opts));
    });

    // 4. Handle `\begin{tabular}{cols}...\end{tabular}`
    s = s.replace(/\\begin\{tabular\}(?:\[[^\]]*\])?\{[^{}]*\}([\s\S]*?)\\end\{tabular\}/gi, function (_, body) {
      return pushHtml(convertTabularToHtml(body, figs, opts));
    });

    // 5. Handle `\begin{center}...\end{center}`
    s = s.replace(/\\begin\{center\}([\s\S]*?)\\end\{center\}/gi, function (_, body) {
      return pushHtml('<div class="mst-center">' + preprocessLatexToHtml(body, figs, opts) + '</div>');
    });

    // 6. Handle `\begin{itemchoice}...\end{itemchoice}`
    s = s.replace(/\\begin\{itemchoice\}([\s\S]*?)\\end\{itemchoice\}/gi, function (_, body) {
      const parts = body.split(/\\itemch(?![a-zA-Z])/).map(function (x) { return x.trim(); }).filter(Boolean);
      const itemsHtml = parts.map(function (item, idx) {
        const label = SUB_KEYS[idx] ? SUB_KEYS[idx] + ')' : (idx + 1) + ')';
        return '<li><span class="mst-itemch-label">' + label + '</span><div class="mst-itemch-body">' +
          preprocessLatexToHtml(item, figs, opts) + '</div></li>';
      }).join('');
      return pushHtml('<ol class="mst-itemchoice">' + itemsHtml + '</ol>');
    });

    // 7. Handle `\begin{enumEX}{n}...\end{enumEX}`
    s = s.replace(/\\begin\{enumEX\}(?:\[[^\]]*\])?\{(\d+)\}([\s\S]*?)\\end\{enumEX\}/gi, function (_, cols, body) {
      const parts = body.split(/\\item(?![a-zA-Z])/).map(function (x) { return x.trim(); }).filter(Boolean);
      const itemsHtml = parts.map(function (item) {
        return '<li>' + preprocessLatexToHtml(item, figs, opts) + '</li>';
      }).join('');
      return pushHtml('<ol class="mst-enumex mst-enumex-cols-' + cols + '">' + itemsHtml + '</ol>');
    });

    // 8. Handle `\begin{itemize}...\end{itemize}` and `\begin{enumerate}...\end{enumerate}`
    s = s.replace(/\\begin\{(itemize|enumerate)\}(?:\[[^\]]*\])?([\s\S]*?)\\end\{\1\}/gi, function (_, env, body) {
      const tag = env.toLowerCase() === 'enumerate' ? 'ol' : 'ul';
      const parts = body.split(/\\item(?![a-zA-Z])(?:\s*\[[^\]]*\])?/).map(function (x) { return x.trim(); }).filter(Boolean);
      const itemsHtml = parts.map(function (item) {
        return '<li>' + preprocessLatexToHtml(item, figs, opts) + '</li>';
      }).join('');
      return pushHtml('<' + tag + ' class="mst-list">' + itemsHtml + '</' + tag + '>');
    });

    // 9. Handle top-level display math environments (`align*`, `align`, `eqnarray*`, `eqnarray`, `gather*`, `equation*`)
    s = s.replace(/\\begin\{(align\*?|eqnarray\*?|gather\*?|equation\*?)\}([\s\S]*?)\\end\{\1\}/gi, function (_, env, body) {
      const low = env.toLowerCase();
      const cleanedBody = low.indexOf('eqnarray') === 0
        ? body.replace(/&\s*=\s*&/g, '&=')
        : body;
      return pushMath('$$', '\\begin{aligned}' + cleanedBody + '\\end{aligned}', '$$');
    });

    // 10. Protect `$$...$$`, `\[...\]`, `\(...\)`, and `$...$` math spans (including multi-line `$...$`)
    s = s.replace(/\$\$([\s\S]*?)\$\$/g, function (_, body) {
      return pushMath('$$', body, '$$');
    });
    s = s.replace(/\\\[([\s\S]*?)\\\]/g, function (_, body) {
      return pushMath('$$', body, '$$');
    });
    s = s.replace(/\\\(([\s\S]*?)\\\)/g, function (_, body) {
      return pushMath('$', body, '$');
    });
    // Scan unescaped `$ ... $` spans (supports multi-line `\heva`/`\hoac`/`aligned` inside `$...$`)
    (function () {
      let out = '';
      let i = 0;
      const n = s.length;
      while (i < n) {
        if (s[i] === '$' && !isEscaped(s, i)) {
          let j = i + 1;
          while (j < n) {
            if (s[j] === '$' && !isEscaped(s, j)) break;
            j++;
          }
          if (j < n && j > i + 1) {
            const inner = s.slice(i + 1, j).replace(/[ \t]*\n[ \t]*/g, ' ').trim();
            out += pushMath('$', inner, '$');
            i = j + 1;
            continue;
          }
        }
        out += s[i];
        i++;
      }
      s = out;
    })();

    // 11. Convert text-mode formatting commands before escaping plain text
    s = replaceUnaryCommand(s, 'textbf', function (inner) {
      return pushHtml('<strong>' + preprocessLatexToHtml(inner, figs, opts) + '</strong>');
    });
    s = replaceUnaryCommand(s, 'textit', function (inner) {
      return pushHtml('<em>' + preprocessLatexToHtml(inner, figs, opts) + '</em>');
    });
    s = replaceUnaryCommand(s, 'emph', function (inner) {
      return pushHtml('<em>' + preprocessLatexToHtml(inner, figs, opts) + '</em>');
    });
    s = replaceUnaryCommand(s, 'underline', function (inner) {
      return pushHtml('<u>' + preprocessLatexToHtml(inner, figs, opts) + '</u>');
    });
    s = replaceUnaryCommand(s, 'textsc', function (inner) {
      return pushHtml('<span class="mst-smallcaps">' + preprocessLatexToHtml(inner, figs, opts) + '</span>');
    });
    s = replaceUnaryCommand(s, 'textcolor', function (color) {
      return ''; // fallback if unmatched 2nd arg; handled below
    });

    // Smart quotes & common LaTeX punctuation in text mode
    s = s
      .replace(/\\lq\s*\\lq\s*/g, '“')
      .replace(/\\rq\s*\\rq\s*/g, '”')
      .replace(/``/g, '“')
      .replace(/''/g, '”')
      .replace(/\\noindent\b/g, '')
      .replace(/\\centering\b/g, '')
      .replace(/\\hfill\b/g, ' ')
      .replace(/\\(?:hspace|vspace)\*?\{[^{}]*\}/g, ' ')
      .replace(/\\%/g, '%')
      .replace(/\\&/g, '&')
      .replace(/\\_/g, '_')
      .replace(/\\#/g, '#')
      .replace(/~/g, '\u00A0');

    // Line breaks outside math: `\\` or `\\[4pt]` or `\newline`
    s = s.replace(/\\\\(?:\s*\[[^\]]*\])?/g, function () { return pushHtml('<br>'); });
    s = s.replace(/\\newline\b/g, function () { return pushHtml('<br>'); });
    s = s.replace(/\n{2,}/g, function () { return pushHtml('<br>'); });

    // Escape remaining plain text so `<` / `>` never corrupt HTML
    s = escapeHtml(s);

    // Restore math tokens (HTML-escaped so `$x<y$` is safe in HTML and decoded by KaTeX auto-render)
    s = s.replace(/\uE000MATH(\d+)\uE001/g, function (_, idx) {
      return escapeHtml(mathTokens[Number(idx)] || '');
    });

    // Restore HTML tokens
    s = s.replace(/\uE000HTML(\d+)\uE001/g, function (_, idx) {
      return htmlTokens[Number(idx)] || '';
    });

    return s.trim();
  }

  /**
   * Safely invoke KaTeX auto-render on a DOM element.
   */
  function renderMathInElementSafe(el) {
    ensureGlobalLightboxListener();
    if (!el || typeof root.renderMathInElement !== 'function') return false;
    try {
      root.renderMathInElement(el, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false }
        ],
        throwOnError: false,
        strict: false,
        trust: false
      });
      return true;
    } catch (e) {
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[MathRenderer] KaTeX render warning:', e);
      }
      return false;
    }
  }

  /**
   * Open fullscreen lightbox modal for figure zoom.
   */
  function openFigureLightbox(src, caption) {
    if (typeof document === 'undefined' || !src) return;
    let overlay = document.getElementById('mstFigureLightbox');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'mstFigureLightbox';
      overlay.className = 'mst-lightbox';
      overlay.innerHTML =
        '<div class="mst-lightbox-backdrop" data-mst-lightbox-close="1"></div>' +
        '<div class="mst-lightbox-dialog" role="dialog" aria-modal="true" aria-label="Xem hình phóng to">' +
          '<button type="button" class="mst-lightbox-close" data-mst-lightbox-close="1" title="Đóng (ESC)">' +
            '<i class="fa-solid fa-xmark"></i>' +
          '</button>' +
          '<div class="mst-lightbox-body"><img class="mst-lightbox-img" src="" alt="Hình minh họa" /></div>' +
          '<div class="mst-lightbox-caption"></div>' +
        '</div>';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-mst-lightbox-close]')) {
          overlay.classList.remove('is-open');
        }
      });
      document.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape' && overlay.classList.contains('is-open')) {
          overlay.classList.remove('is-open');
        }
      });
    }
    const img = overlay.querySelector('.mst-lightbox-img');
    const cap = overlay.querySelector('.mst-lightbox-caption');
    if (img) img.src = src;
    if (cap) {
      cap.textContent = caption || '';
      cap.style.display = caption ? '' : 'none';
    }
    overlay.classList.add('is-open');
  }

  let _lightboxDelegated = false;
  function ensureGlobalLightboxListener() {
    if (_lightboxDelegated || typeof document === 'undefined') return;
    _lightboxDelegated = true;
    document.addEventListener('click', function (ev) {
      const btn = ev.target.closest('[data-mst-zoom-src]');
      if (btn) {
        ev.preventDefault();
        openFigureLightbox(btn.getAttribute('data-mst-zoom-src'), btn.getAttribute('data-mst-zoom-caption') || '');
        return;
      }
      const figImg = ev.target.closest('.mst-fig-box img');
      if (figImg && figImg.src) {
        openFigureLightbox(figImg.src, '');
      }
    });
  }

  function isChoiceTrue(chItem) {
    if (!chItem) return false;
    return Boolean(chItem.ok || chItem.isTrue);
  }

  function formatCorrectAnswerSummary(q) {
    const t = String(q.t || 'TL').toUpperCase();
    if (t === 'TN' && Array.isArray(q.ch)) {
      for (let i = 0; i < q.ch.length; i++) {
        if (isChoiceTrue(q.ch[i])) return LETTERS[i] || '';
      }
      return '';
    }
    if (t === 'DS' && Array.isArray(q.ch)) {
      return q.ch.slice(0, 4).map(function (c, i) {
        return SUB_KEYS[i] + ') ' + (isChoiceTrue(c) ? 'Đ' : 'S');
      }).join(' · ');
    }
    if (t === 'TLN' || t === 'TL') {
      return q.sa ? String(q.sa) : '';
    }
    return '';
  }

  /**
   * Render a single MST-Bank-style `.mst-qcard` HTML string.
   */
  function renderQuestionCardHtml(q, opts) {
    ensureGlobalLightboxListener();
    const o = opts || {};
    const qType = String(q.t || 'TL').toUpperCase();
    const displayNum = o.index != null ? o.index : (q.num != null ? q.num : 1);
    const lvCode = String(q.lv || '').toUpperCase();
    const lvInfo = LEVEL_INFO[lvCode] || null;
    const showSol = Boolean(o.showSolution);
    const interactive = Boolean(o.interactive);
    const selectable = Boolean(o.selectable);
    const selected = Boolean(o.selected);
    // Đang thi: không đưa đáp án hay lời giải vào trang
    const hideAnswer = Boolean(o.hideAnswer);
    const ownFoot = typeof o.footHtml === 'string';
    const okAttr = function (isOk) { return hideAnswer ? '' : ' data-mst-ok="' + (isOk ? '1' : '0') + '"'; };
    const figs = q.figs || {};
    const renderOpts = { figBaseUrl: o.figBaseUrl || 'bank/figs', hasPdf: o.hasPdf !== false };

    const trailParts = [];
    if (o.topicLabel) trailParts.push(o.topicLabel);
    else if (q.id6) trailParts.push(q.id6);
    const trailText = trailParts.join(' · ');

    // Header bar
    const levelBadgeHtml = lvInfo
      ? '<span class="mst-level-badge" title="' + escapeHtml(lvInfo.label) + '">' +
          '<span class="mst-dot mst-dot-' + escapeHtml(lvCode) + '"></span>' +
          '<span>' + escapeHtml(lvInfo.short) + '</span>' +
        '</span>'
      : '';

    const headHtml =
      '<div class="mst-qcard-head">' +
        '<div class="mst-qcard-head-left">' +
          '<span class="mst-qcard-num">Câu ' + escapeHtml(displayNum) + '</span>' +
          levelBadgeHtml +
          (trailText
            ? '<span class="mst-qcard-trail" title="' + escapeHtml(trailText) + '">' + escapeHtml(trailText) + '</span>'
            : '') +
        '</div>' +
        '<div class="mst-qcard-head-actions">' +
          (selectable
            ? '<button type="button" class="mst-icon-btn' + (selected ? ' is-active' : '') + '" data-mst-toggle-select="' + escapeHtml(q.id) + '" title="' + (selected ? 'Bỏ khỏi đề' : 'Chọn vào đề') + '">' +
                '<i class="fa-solid ' + (selected ? 'fa-check' : 'fa-plus') + '"></i>' +
              '</button>'
            : '') +
          (ownFoot ? '' :
          '<button type="button" class="mst-icon-btn' + (showSol ? ' is-active' : '') + '" data-mst-toggle-sol="' + escapeHtml(q.id) + '" title="Đáp án & Lời giải">' +
            '<i class="fa-regular ' + (showSol ? 'fa-eye-slash' : 'fa-eye') + '"></i>' +
          '</button>') +
        '</div>' +
      '</div>';

    // Body: Stem
    const stemHtml = '<div class="mst-qcard-stem">' + preprocessLatexToHtml(q.q || '', figs, renderOpts) + '</div>';

    // Body: Choices / Statements / Short Answer
    let choicesHtml = '';
    if (qType === 'TN' && Array.isArray(q.ch) && q.ch.length > 0) {
      const userChoice = typeof o.userAnswer === 'string' ? o.userAnswer.toUpperCase() : '';
      choicesHtml = '<div class="mst-opts-grid">' + q.ch.slice(0, 4).map(function (c, idx) {
        const letter = LETTERS[idx] || String(idx + 1);
        const isOk = isChoiceTrue(c);
        const isPicked = userChoice === letter;
        const classes = ['mst-opt-tile'];
        if (interactive) classes.push('is-interactive');
        if (isPicked) classes.push('is-selected');
        if (showSol && isOk) classes.push('is-correct');
        if (showSol && isPicked && !isOk) classes.push('is-wrong');
        return (
          '<div class="' + classes.join(' ') + '"' +
            ' data-mst-opt="' + letter + '"' +
            okAttr(isOk) +
            (interactive ? ' role="button" tabindex="0"' : '') + '>' +
            '<span class="mst-opt-prefix">' + letter + '.</span>' +
            '<div class="mst-opt-text">' + preprocessLatexToHtml(c.text || '', figs, renderOpts) + '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    } else if (qType === 'DS' && Array.isArray(q.ch) && q.ch.length > 0) {
      const userTf = (o.userAnswer && typeof o.userAnswer === 'object') ? o.userAnswer : {};
      choicesHtml = '<div class="mst-tf-list">' + q.ch.slice(0, 4).map(function (c, idx) {
        const sub = SUB_KEYS[idx] || String(idx + 1);
        const isOk = isChoiceTrue(c);
        const picked = userTf[sub]; // true | false | undefined
        const revealBadge = hideAnswer ? '' :
          '<span class="mst-tf-reveal ' + (isOk ? 'mst-tf-badge-true' : 'mst-tf-badge-false') + (showSol ? '' : ' mst-hidden') + '" data-mst-reveal="1">' +
            (isOk ? 'Đ' : 'S') +
          '</span>';
        const toggleControls = interactive
          ? '<div class="mst-tf-controls">' +
              '<button type="button" class="mst-tf-btn' + (picked === true ? ' is-selected' : '') + '" data-mst-tf-sub="' + sub + '" data-mst-tf-val="true">Đ</button>' +
              '<button type="button" class="mst-tf-btn' + (picked === false ? ' is-selected' : '') + '" data-mst-tf-sub="' + sub + '" data-mst-tf-val="false">S</button>' +
            '</div>'
          : '';
        return (
          '<div class="mst-tf-row" data-mst-tf-row="' + sub + '"' + okAttr(isOk) + '>' +
            '<span class="mst-tf-prefix">' + sub + ')</span>' +
            '<div class="mst-tf-text">' + preprocessLatexToHtml(c.text || '', figs, renderOpts) + '</div>' +
            '<div class="mst-tf-right">' + toggleControls + revealBadge + '</div>' +
          '</div>'
        );
      }).join('') + '</div>';
    } else if (qType === 'TLN') {
      const userVal = typeof o.userAnswer === 'string' ? o.userAnswer : '';
      choicesHtml =
        '<div class="mst-sa-row">' +
          (interactive
            ? '<label class="mst-sa-input-wrap"><span>Đáp số:</span>' +
                '<input type="text" class="mst-sa-input" data-mst-sa-input="1" value="' + escapeHtml(userVal) + '" placeholder="Nhập đáp án ngắn..." />' +
              '</label>'
            : '<span class="mst-type-chip"><i class="fa-solid fa-keyboard"></i> Trả lời ngắn</span>') +
          (q.sa && !hideAnswer
            ? '<span class="mst-sa-badge' + (showSol ? '' : ' mst-hidden') + '" data-mst-reveal="1">Đáp án: <strong>' + escapeHtml(q.sa) + '</strong></span>'
            : '') +
        '</div>';
    } else {
      choicesHtml =
        '<div class="mst-sa-row">' +
          '<span class="mst-type-chip"><i class="fa-solid fa-pen-nib"></i> Tự luận</span>' +
          (q.sa && !hideAnswer
            ? '<span class="mst-sa-badge' + (showSol ? '' : ' mst-hidden') + '" data-mst-reveal="1">Đáp số: <strong>' + escapeHtml(q.sa) + '</strong></span>'
            : '') +
        '</div>';
    }

    // Solution drawer
    const ansSummary = formatCorrectAnswerSummary(q);
    const hasSolText = Boolean(q.sol && String(q.sol).trim());
    const solHtml = hideAnswer ? '' :
      '<div class="mst-solution-box' + (showSol ? '' : ' mst-hidden') + '" data-mst-sol-box="1">' +
        '<div class="mst-solution-head">' +
          '<span class="mst-solution-title"><i class="fa-solid fa-lightbulb"></i> Lời giải chi tiết</span>' +
          (ansSummary ? '<span class="mst-ans-pill">Đáp án: ' + escapeHtml(ansSummary) + '</span>' : '') +
        '</div>' +
        '<div class="mst-solution-body">' +
          (hasSolText
            ? preprocessLatexToHtml(q.sol, figs, renderOpts)
            : '<span class="mst-muted">Chưa có lời giải chi tiết cho câu này.</span>') +
        '</div>' +
      '</div>';

    // Footer
    const codeLabel = [q.id6, q.id].filter(Boolean).join(' · ');
    const footHtml = ownFoot ? (o.footHtml && '<div class="mst-qcard-foot">' + o.footHtml + '</div>') :
      '<div class="mst-qcard-foot">' +
        '<span class="mst-qcard-code">' + escapeHtml(codeLabel) + '</span>' +
        '<div class="mst-qcard-foot-actions">' +
          (selectable
            ? '<button type="button" class="mst-util-btn' + (selected ? ' is-primary' : '') + '" data-mst-toggle-select="' + escapeHtml(q.id) + '">' +
                '<i class="fa-solid ' + (selected ? 'fa-check' : 'fa-plus') + '"></i> ' +
                (selected ? 'Đã chọn' : 'Thêm vào đề') +
              '</button>'
            : '') +
          '<button type="button" class="mst-util-btn' + (showSol ? ' is-active' : '') + '" data-mst-toggle-sol="' + escapeHtml(q.id) + '">' +
            '<i class="fa-regular ' + (showSol ? 'fa-eye-slash' : 'fa-eye') + '"></i> ' +
            '<span data-mst-sol-label="1">' + (showSol ? 'Ẩn lời giải' : 'Đáp án & Lời giải') + '</span>' +
          '</button>' +
        '</div>' +
      '</div>';

    return (
      '<article class="mst-qcard' + (showSol ? ' is-sol-open' : '') + (selected ? ' is-basket-selected' : '') + '"' +
        ' data-qid="' + escapeHtml(q.id) + '"' +
        ' data-qtype="' + escapeHtml(qType) + '">' +
        headHtml +
        '<div class="mst-qcard-body">' +
          stemHtml +
          choicesHtml +
          solHtml +
        '</div>' +
        footHtml +
      '</article>'
    );
  }

  /**
   * Toggle solution visibility on a rendered `.mst-qcard` element in-place.
   */
  function setCardSolutionVisible(cardEl, visible) {
    if (!cardEl) return;
    cardEl.classList.toggle('is-sol-open', visible);

    const solBox = cardEl.querySelector('[data-mst-sol-box]');
    if (solBox) solBox.classList.toggle('mst-hidden', !visible);

    const reveals = cardEl.querySelectorAll('[data-mst-reveal]');
    for (let i = 0; i < reveals.length; i++) {
      reveals[i].classList.toggle('mst-hidden', !visible);
    }

    const optTiles = cardEl.querySelectorAll('.mst-opt-tile');
    for (let i = 0; i < optTiles.length; i++) {
      const tile = optTiles[i];
      const isOk = tile.getAttribute('data-mst-ok') === '1';
      const isSel = tile.classList.contains('is-selected');
      tile.classList.toggle('is-correct', visible && isOk);
      tile.classList.toggle('is-wrong', visible && isSel && !isOk);
    }

    const solBtns = cardEl.querySelectorAll('[data-mst-toggle-sol]');
    for (let i = 0; i < solBtns.length; i++) {
      const btn = solBtns[i];
      btn.classList.toggle('is-active', visible);
      const icon = btn.querySelector('i');
      if (icon) {
        icon.className = 'fa-regular ' + (visible ? 'fa-eye-slash' : 'fa-eye');
      }
      const lbl = btn.querySelector('[data-mst-sol-label]');
      if (lbl) lbl.textContent = visible ? 'Ẩn lời giải' : 'Đáp án & Lời giải';
    }

    if (visible && solBox) {
      renderMathInElementSafe(solBox);
    }
  }

  /**
   * Render a complete exam's structured questions grouped by Phần I / II / III / IV
   * with a top toolbar (part filter, 1/2/3-col toggle, show/hide all solutions, search).
   */
  function renderExamQuestionView(container, questions, opts) {
    if (!container) return null;
    ensureGlobalLightboxListener();

    const o = opts || {};
    const list = Array.isArray(questions) ? questions : [];
    const qMap = new Map();
    list.forEach(function (q) { qMap.set(String(q.id), q); });

    const state = {
      partFilter: o.partFilter || 'ALL',
      cols: o.cols || 1,
      showAllSolutions: Boolean(o.showSolution),
      search: ''
    };

    const userAnswers = Object.assign({}, o.userAnswers || {});

    function countByPart(partNum) {
      let c = 0;
      for (let i = 0; i < list.length; i++) {
        if ((list[i].part || 1) === partNum) c++;
      }
      return c;
    }

    function render() {
      const query = state.search.trim().toLowerCase();
      const filtered = list.filter(function (q) {
        if (state.partFilter !== 'ALL' && String(q.part || 1) !== String(state.partFilter)) return false;
        if (query) {
          const hay = ((q.q || '') + ' ' + (q.id6 || '') + ' ' + (q.sol || '')).toLowerCase();
          if (hay.indexOf(query) === -1) return false;
        }
        return true;
      });

      const partTabsHtml =
        '<button type="button" class="mst-tab-btn' + (state.partFilter === 'ALL' ? ' is-active' : '') + '" data-mst-part="ALL">' +
          'Tất cả <span class="mst-tab-count">' + list.length + '</span>' +
        '</button>' +
        PART_META.map(function (pm) {
          const cnt = countByPart(pm.part);
          if (cnt === 0) return '';
          return (
            '<button type="button" class="mst-tab-btn' + (String(state.partFilter) === String(pm.part) ? ' is-active' : '') + '" data-mst-part="' + pm.part + '">' +
              pm.short + ' <span class="mst-tab-count">' + cnt + '</span>' +
            '</button>'
          );
        }).join('');

      const toolbarHtml =
        '<div class="mst-ribbon mst-exam-toolbar">' +
          '<div class="mst-ribbon-tabs">' + partTabsHtml + '</div>' +
          '<div class="mst-ribbon-controls">' +
            '<div class="mst-search-box">' +
              '<i class="fa-solid fa-magnifying-glass"></i>' +
              '<input type="search" class="mst-search-input" data-mst-exam-search="1" value="' + escapeHtml(state.search) + '" placeholder="Tìm trong đề..." />' +
            '</div>' +
            '<div class="mst-col-switcher" role="group" aria-label="Số cột">' +
              [1, 2, 3].map(function (n) {
                return '<button type="button" class="mst-col-btn' + (state.cols === n ? ' is-active' : '') + '" data-mst-cols="' + n + '">' + n + ' cột</button>';
              }).join('') +
            '</div>' +
            '<button type="button" class="mst-util-btn' + (state.showAllSolutions ? ' is-active' : '') + '" data-mst-toggle-all-sol="1">' +
              '<i class="fa-regular ' + (state.showAllSolutions ? 'fa-eye-slash' : 'fa-eye') + '"></i> ' +
              (state.showAllSolutions ? 'Ẩn tất cả lời giải' : 'Hiện tất cả lời giải') +
            '</button>' +
          '</div>' +
        '</div>';

      let sectionsHtml = '';
      if (filtered.length === 0) {
        sectionsHtml = '<div class="mst-empty-state"><i class="fa-regular fa-folder-open"></i><p>Không có câu hỏi nào phù hợp bộ lọc.</p></div>';
      } else {
        PART_META.forEach(function (pm) {
          const partQs = filtered.filter(function (q) { return (q.part || 1) === pm.part; });
          if (partQs.length === 0) return;
          sectionsHtml +=
            '<section class="mst-exam-section">' +
              '<div class="mst-section-banner">' +
                '<span>' + escapeHtml(pm.title) + '</span>' +
                '<span class="mst-section-count">' + partQs.length + ' câu</span>' +
              '</div>' +
              '<div class="mst-grid cols-' + state.cols + '">' +
                partQs.map(function (q, idx) {
                  return renderQuestionCardHtml(q, {
                    index: q.num != null ? q.num : (idx + 1),
                    interactive: Boolean(o.interactive),
                    showSolution: state.showAllSolutions,
                    userAnswer: userAnswers[q.id],
                    selectable: Boolean(o.selectable),
                    selected: typeof o.isSelected === 'function' ? o.isSelected(q) : false,
                    figBaseUrl: o.figBaseUrl,
                    hasPdf: o.hasPdf
                  });
                }).join('') +
              '</div>' +
            '</section>';
        });
      }

      container.innerHTML = '<div class="mst-exam-view">' + toolbarHtml + sectionsHtml + '</div>';
      renderMathInElementSafe(container);
    }

    // Delegated event handling (replace previous listener if re-mounted)
    if (container._mstExamClickHandler) {
      container.removeEventListener('click', container._mstExamClickHandler);
    }
    if (container._mstExamInputHandler) {
      container.removeEventListener('input', container._mstExamInputHandler);
    }

    container._mstExamClickHandler = function (ev) {
      const partBtn = ev.target.closest('[data-mst-part]');
      if (partBtn) {
        state.partFilter = partBtn.getAttribute('data-mst-part');
        render();
        return;
      }
      const colBtn = ev.target.closest('[data-mst-cols]');
      if (colBtn) {
        state.cols = parseInt(colBtn.getAttribute('data-mst-cols'), 10) || 1;
        render();
        return;
      }
      const allSolBtn = ev.target.closest('[data-mst-toggle-all-sol]');
      if (allSolBtn) {
        state.showAllSolutions = !state.showAllSolutions;
        render();
        return;
      }
      const solToggle = ev.target.closest('[data-mst-toggle-sol]');
      if (solToggle) {
        const card = solToggle.closest('.mst-qcard');
        if (card) {
          setCardSolutionVisible(card, !card.classList.contains('is-sol-open'));
        }
        return;
      }
      const selToggle = ev.target.closest('[data-mst-toggle-select]');
      if (selToggle && typeof o.onToggleSelect === 'function') {
        const q = qMap.get(selToggle.getAttribute('data-mst-toggle-select'));
        if (q) o.onToggleSelect(q, selToggle.closest('.mst-qcard'));
        return;
      }
      const pdfBtn = ev.target.closest('[data-mst-action="open-pdf"]');
      if (pdfBtn && typeof o.onOpenPdf === 'function') {
        const card = pdfBtn.closest('.mst-qcard');
        const q = card ? qMap.get(card.getAttribute('data-qid')) : null;
        o.onOpenPdf(q);
        return;
      }

      // Interactive TN choice click
      const optTile = ev.target.closest('.mst-opt-tile.is-interactive');
      if (optTile) {
        const card = optTile.closest('.mst-qcard');
        const qid = card && card.getAttribute('data-qid');
        const letter = optTile.getAttribute('data-mst-opt');
        if (card && qid && letter) {
          userAnswers[qid] = letter;
          const siblings = card.querySelectorAll('.mst-opt-tile');
          for (let i = 0; i < siblings.length; i++) {
            const sib = siblings[i];
            const picked = sib === optTile;
            sib.classList.toggle('is-selected', picked);
            if (card.classList.contains('is-sol-open')) {
              const isOk = sib.getAttribute('data-mst-ok') === '1';
              sib.classList.toggle('is-correct', isOk);
              sib.classList.toggle('is-wrong', picked && !isOk);
            }
          }
          if (typeof o.onAnswer === 'function') {
            o.onAnswer(qMap.get(qid), letter);
          }
        }
        return;
      }

      // Interactive DS Đ/S click
      const tfBtn = ev.target.closest('[data-mst-tf-sub]');
      if (tfBtn) {
        const card = tfBtn.closest('.mst-qcard');
        const qid = card && card.getAttribute('data-qid');
        const sub = tfBtn.getAttribute('data-mst-tf-sub');
        const val = tfBtn.getAttribute('data-mst-tf-val') === 'true';
        if (card && qid && sub) {
          if (!userAnswers[qid] || typeof userAnswers[qid] !== 'object') {
            userAnswers[qid] = {};
          }
          userAnswers[qid][sub] = val;
          const row = tfBtn.closest('.mst-tf-row');
          if (row) {
            const btns = row.querySelectorAll('[data-mst-tf-sub]');
            for (let i = 0; i < btns.length; i++) {
              btns[i].classList.toggle('is-selected', btns[i] === tfBtn);
            }
          }
          if (typeof o.onAnswer === 'function') {
            o.onAnswer(qMap.get(qid), Object.assign({}, userAnswers[qid]));
          }
        }
      }
    };

    container._mstExamInputHandler = function (ev) {
      const searchEl = ev.target.closest('[data-mst-exam-search]');
      if (searchEl) {
        state.search = searchEl.value;
        const caret = searchEl.selectionStart;
        render();
        const nextInput = container.querySelector('[data-mst-exam-search]');
        if (nextInput) {
          nextInput.focus();
          if (typeof caret === 'number') nextInput.setSelectionRange(caret, caret);
        }
        return;
      }
      const saInput = ev.target.closest('[data-mst-sa-input]');
      if (saInput) {
        const card = saInput.closest('.mst-qcard');
        const qid = card && card.getAttribute('data-qid');
        if (qid) {
          userAnswers[qid] = saInput.value;
          if (typeof o.onAnswer === 'function') {
            o.onAnswer(qMap.get(qid), saInput.value);
          }
        }
      }
    };

    container.addEventListener('click', container._mstExamClickHandler);
    container.addEventListener('input', container._mstExamInputHandler);

    render();

    if (typeof document !== 'undefined') {
    ensureGlobalLightboxListener();
  }

  return {
      refresh: render,
      setCols: function (n) { state.cols = n; render(); },
      setShowAllSolutions: function (flag) { state.showAllSolutions = Boolean(flag); render(); },
      getAnswers: function () { return Object.assign({}, userAnswers); }
    };
  }

  if (typeof document !== 'undefined') {
    ensureGlobalLightboxListener();
  }

  return {
    preprocessLatexToHtml: preprocessLatexToHtml,
    normalizeMathMacros: normalizeMathMacros,
    renderMathInElementSafe: renderMathInElementSafe,
    openFigureLightbox: openFigureLightbox,
    renderQuestionCardHtml: renderQuestionCardHtml,
    setCardSolutionVisible: setCardSolutionVisible,
    renderExamQuestionView: renderExamQuestionView,
    escapeHtml: escapeHtml
  };
}));
