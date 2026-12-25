/**
 * TexQuestionParser — Vietnamese LaTeX (ex_test.sty) Question Parser
 * Works in Browser (window.TexQuestionParser) and Node.js (module.exports).
 * Produces the unified Chi-Bank / thi-thu-toan question schema.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TexQuestionParser = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const LEVEL_MAP = {
    N: { levelCode: 'N', levelLabel: 'Nhận biết', levelShort: 'NB' },
    H: { levelCode: 'H', levelLabel: 'Thông hiểu', levelShort: 'TH' },
    V: { levelCode: 'V', levelLabel: 'Vận dụng', levelShort: 'VD' },
    C: { levelCode: 'C', levelLabel: 'Vận dụng cao', levelShort: 'VDC' }
  };

  const GRADE_MAP = {
    '2': 12,
    '1': 11,
    '0': 10,
    '9': 9,
    '8': 8,
    '7': 7,
    '6': 6
  };

  const PART_MAP = {
    TN: { part: 1, key: 'p1', label: 'Phần I. Trắc nghiệm nhiều phương án lựa chọn', shortLabel: 'Phần I' },
    DS: { part: 2, key: 'p2', label: 'Phần II. Trắc nghiệm đúng sai', shortLabel: 'Phần II' },
    TLN: { part: 3, key: 'p3', label: 'Phần III. Trắc nghiệm trả lời ngắn', shortLabel: 'Phần III' },
    TL: { part: 4, key: 'p4', label: 'Phần IV. Tự luận', shortLabel: 'Phần IV' }
  };

  function isEscaped(str, pos) {
    let bs = 0;
    for (let k = pos - 1; k >= 0 && str[k] === '\\'; k--) bs++;
    return (bs % 2) === 1;
  }

  /**
   * Extract up to `maxGroups` balanced `{...}` arguments starting at `startIdx`,
   * optionally skipping a leading `[...]` optional argument before the first `{`.
   */
  function extractBraceGroups(str, startIdx, maxGroups) {
    const limit = typeof maxGroups === 'number' ? maxGroups : 4;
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
        if (bDepth === 0) {
          optArg = str.slice(optStart, i - 1);
        }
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
    return { groups, optArg, endIdx: i };
  }

  /**
   * Extract the first occurrence of `\cmdName[opt]{arg}` and return both the argument
   * and the string with that command removed.
   */
  function extractCommandWithArg(str, cmdName) {
    const re = new RegExp('\\\\' + cmdName + '(?![a-zA-Z])', 'g');
    const m = re.exec(str);
    if (!m) {
      return { found: false, arg: '', optArg: '', stripped: str };
    }
    const { groups, optArg, endIdx } = extractBraceGroups(str, m.index + m[0].length, 1);
    const arg = groups.length > 0 ? groups[0] : '';
    const stripped = str.slice(0, m.index) + str.slice(groups.length > 0 ? endIdx : m.index + m[0].length);
    return { found: true, arg, optArg, stripped, start: m.index, end: endIdx };
  }

  function stripCommandWithArg(str, cmdName) {
    const re = new RegExp('\\\\' + cmdName + '(?![a-zA-Z])', 'g');
    let out = '';
    let last = 0;
    let m;
    while ((m = re.exec(str)) !== null) {
      out += str.slice(last, m.index);
      const { groups, endIdx } = extractBraceGroups(str, m.index + m[0].length, 1);
      last = groups.length > 0 ? endIdx : (m.index + m[0].length);
      re.lastIndex = last;
    }
    out += str.slice(last);
    return out;
  }

  function cleanShortAnswer(raw, keepReadableText) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    s = s
      .replace(/\\(?:displaystyle|textstyle|left|right)\b/g, '')
      .replace(/\\d?frac\s*\{\s*([^{}]+?)\s*\}\s*\{\s*([^{}]+?)\s*\}/g, '$1/$2')
      .replace(/\{,\}/g, ',')
      .replace(/\\[,;!quad\s]+/g, ' ')
      .replace(/\$/g, '')
      .replace(/\\(?:text|mathrm|textbf|mathbf)\s*\{([^{}]*)\}/g, '$1')
      .replace(/[\u2212\u2013\u2014]/g, '-')
      .trim();
    if (!keepReadableText) {
      s = s
        .replace(/^[a-zA-Z_][a-zA-Z0-9_]*\s*=\s*/, '')
        .replace(/\s+/g, '')
        .replace(/,/g, '.');
    } else {
      s = s.replace(/\s+/g, ' ');
    }
    return s;
  }

  /**
   * Parse Vietnamese ID6 code (e.g. "2D1H2-3", "[2D1H2-3]", "0H9V1-2").
   */
  function parseId6(rawId6) {
    const cleaned = String(rawId6 || '').trim().replace(/^\[|\]$/g, '').toUpperCase();
    const m = cleaned.match(/^([0126789])([A-Z])([0-9A-Z])([NHVC])([0-9A-Z])(?:-([0-9A-Z]+))?$/);
    if (!m) {
      return {
        id6: cleaned,
        g: '',
        s: '',
        c: '',
        lv: '',
        ls: '',
        tp: '',
        grade: null,
        subject: '',
        chapter: '',
        level: '',
        lesson: '',
        topic: '',
        levelCode: '',
        levelLabel: '',
        levelShort: ''
      };
    }
    const g = m[1];
    const s = m[2];
    const c = m[3];
    const lv = m[4];
    const ls = m[5];
    const tp = m[6] || '';
    const lvInfo = LEVEL_MAP[lv] || { levelCode: lv, levelLabel: lv, levelShort: lv };
    return {
      id6: tp ? `${g}${s}${c}${lv}${ls}-${tp}` : `${g}${s}${c}${lv}${ls}`,
      g,
      s,
      c,
      lv,
      ls,
      tp,
      grade: GRADE_MAP[g] || null,
      subject: s,
      chapter: c,
      level: lv,
      lesson: ls,
      topic: tp,
      levelCode: lvInfo.levelCode,
      levelLabel: lvInfo.levelLabel,
      levelShort: lvInfo.levelShort
    };
  }

  /**
   * Map question type ('TN'|'DS'|'TLN'|'TL') to GDPT 2018 part metadata.
   */
  function detectPart(qtype) {
    const key = String(qtype || 'TL').toUpperCase();
    return PART_MAP[key] || PART_MAP.TL;
  }

  /**
   * Collect all `\begin{tikzpicture}...\end{tikzpicture}` blocks in a LaTeX snippet.
   */
  function extractTikzBlocks(str) {
    const blocks = [];
    if (!str) return blocks;
    const re = /\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/gi;
    let m;
    while ((m = re.exec(str)) !== null) {
      blocks.push(m[0]);
    }
    return blocks;
  }

  /**
   * Strip `\True` marker from a choice/statement text and report whether it was marked true.
   */
  function parseChoiceText(rawChoice) {
    const str = String(rawChoice || '');
    const ok = /\\True(?![a-zA-Z])/.test(str);
    const text = str
      .replace(/\\True(?![a-zA-Z])\s*/g, '')
      .trim();
    return { text, ok };
  }

  /**
   * Protect `%[ID6]` comments so comment-stripping does not delete them,
   * while stripping normal `%...` comments.
   */
  function preprocessComments(rawTex) {
    const normalized = String(rawTex || '').normalize('NFC').replace(/\r\n?/g, '\n');
    // Convert `%[2D1H2-3]` (or `% [2D1H2-3][source]`) into private-use sentinel `\uE010ID6:2D1H2-3\uE011`
    const withSentinels = normalized.replace(
      /(^|[^\\])%[ \t]*\[([0126789][A-Za-z][0-9A-Za-z][NHVCnhvc][0-9A-Za-z](?:-[0-9A-Za-z]+)?)\][^\n]*/g,
      function (_, pre, code) {
        return pre + '\uE010ID6:' + code.toUpperCase() + '\uE011';
      }
    );
    // Strip remaining unescaped `%...` comments
    return withSentinels.replace(/(^|[^\\])%[^\n]*/g, '$1');
  }

  function scanSectionMarkers(text) {
    const secMarkers = [];
    const secRegex = /(?:PHẦN|PHAN)\s*(IV|III|II|I|[1-4])(?![IV0-9])([^\n]{0,160})|(?:\\section\*?|\bMỤC\b|\bPHẦN\b)[^\n]{0,40}?(TỰ\s*LUẬN)([^\n]{0,120})|\\(caulc|cauds|caukq|cautl)\b([^\n]{0,80})/gi;
    let sm;
    while ((sm = secRegex.exec(text)) !== null) {
      let secKey = null;
      if (sm[5]) {
        const macro = sm[5].toLowerCase();
        if (macro === 'caulc') secKey = 'p1';
        else if (macro === 'cauds') secKey = 'p2';
        else if (macro === 'caukq') secKey = 'p3';
        else if (macro === 'cautl') secKey = 'p4';
      } else if (sm[3]) {
        secKey = 'p4';
      } else {
        const tok = String(sm[1] || '').toUpperCase();
        if (tok === 'I' || tok === '1') secKey = 'p1';
        else if (tok === 'II' || tok === '2') secKey = 'p2';
        else if (tok === 'III' || tok === '3') secKey = 'p3';
        else if (tok === 'IV' || tok === '4') secKey = 'p4';
      }
      if (secKey) {
        secMarkers.push({ pos: sm.index, sec: secKey });
      }
    }
    return secMarkers;
  }

  /**
   * Parse LaTeX source (`\begin{ex}...\end{ex}`, `\begin{bt}...\end{bt}`, `\begin{vd}...\end{vd}`)
   * into an array of unified question objects.
   *
   * @param {string} rawTex
   * @param {object} [options]
   * @param {string} [options.idPrefix='tex']
   * @param {boolean} [options.includeVd=false]
   * @param {boolean} [options.globalNumbering=false]
   * @returns {Array<object>}
   */
  function parseTexQuestions(rawTex, options) {
    const opts = options || {};
    const idPrefix = opts.idPrefix || 'tex';
    const cleaned = preprocessComments(rawTex);
    const secMarkers = scanSectionMarkers(cleaned);

    const sectionAtPos = function (pos) {
      let cur = null;
      for (let i = 0; i < secMarkers.length; i++) {
        if (secMarkers[i].pos <= pos) cur = secMarkers[i].sec;
        else break;
      }
      return cur;
    };

    const hasStandardExEnvs = /\\begin\{(ex|bt|cauhoi)\}/i.test(cleaned);
    const envRegex = /\\begin\{(ex|bt|vd|cauhoi)\}([\s\S]*?)\\end\{\1\}/gi;
    const questions = [];
    const partCounters = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let em;
    let globalIdx = 0;

    while ((em = envRegex.exec(cleaned)) !== null) {
      const envName = em[1].toLowerCase();
      if (envName === 'vd' && hasStandardExEnvs && !opts.includeVd) continue;

      globalIdx++;
      let body = em[2];

      // 1. Extract ID6 from sentinel `\uE010ID6:...\uE011` or leading optional `[2D1H2-3]`
      let rawId6 = '';
      const sentinelMatch = body.match(/\uE010ID6:([0-9A-Z-]+)\uE011/);
      if (sentinelMatch) {
        rawId6 = sentinelMatch[1];
        body = body.replace(/\uE010ID6:[0-9A-Z-]+\uE011/g, '');
      } else {
        const leadingOpt = body.match(/^\s*\[([0126789][A-Za-z][0-9A-Za-z][NHVCnhvc][0-9A-Za-z](?:-[0-9A-Za-z]+)?)\]/);
        if (leadingOpt) {
          rawId6 = leadingOpt[1];
          body = body.slice(leadingOpt[0].length);
        }
      }
      const idInfo = parseId6(rawId6);

      // 2. Extract `\loigiai{...}` (or fallback `\huongdan{...}`)
      let sol = '';
      let stemWork = body;
      const lg = extractCommandWithArg(stemWork, 'loigiai');
      if (lg.found) {
        sol = lg.arg.trim();
        stemWork = lg.stripped;
      }
      const hd = extractCommandWithArg(stemWork, 'huongdan');
      if (hd.found) {
        if (!sol) sol = hd.arg.trim();
        stemWork = hd.stripped;
      }

      // 3. Detect question type & extract choices / shortans
      const sec = sectionAtPos(em.index);
      let qtype = 'TL';
      let ch = [];
      let sa = '';

      const tfMatch = /\\choiceTF\w*(?![a-zA-Z])/.exec(stemWork);
      const mcMatch = /\\(?:choice|motcot|haicot|boncot)(?!TF)(?![a-zA-Z])/.exec(stemWork);
      const saStemMatch = /\\shortans(?![a-zA-Z])/.exec(stemWork);
      const saBodyMatch = !saStemMatch ? /\\shortans(?![a-zA-Z])/.exec(body) : null;

      if (tfMatch) {
        qtype = 'DS';
        const { groups, endIdx } = extractBraceGroups(stemWork, tfMatch.index + tfMatch[0].length, 4);
        ch = groups.map(parseChoiceText);
        stemWork = stemWork.slice(0, tfMatch.index) + stemWork.slice(endIdx);
      } else if (mcMatch) {
        qtype = 'TN';
        const { groups, endIdx } = extractBraceGroups(stemWork, mcMatch.index + mcMatch[0].length, 4);
        ch = groups.map(parseChoiceText);
        stemWork = stemWork.slice(0, mcMatch.index) + stemWork.slice(endIdx);
      } else if (saStemMatch || saBodyMatch) {
        qtype = 'TLN';
        if (saStemMatch) {
          const { groups, endIdx } = extractBraceGroups(stemWork, saStemMatch.index + saStemMatch[0].length, 1);
          sa = cleanShortAnswer(groups[0] || '', false);
          stemWork = stemWork.slice(0, saStemMatch.index) + stemWork.slice(endIdx);
        } else {
          const { groups } = extractBraceGroups(body, saBodyMatch.index + saBodyMatch[0].length, 1);
          sa = cleanShortAnswer(groups[0] || '', false);
          sol = stripCommandWithArg(sol, 'shortans').trim();
        }
      } else {
        const dsMatch = /\\dapso(?![a-zA-Z])/.exec(body);
        if (dsMatch) {
          const { groups } = extractBraceGroups(body, dsMatch.index + dsMatch[0].length, 1);
          sa = cleanShortAnswer(groups[0] || '', sec !== 'p3');
          stemWork = stripCommandWithArg(stemWork, 'dapso');
        }
        qtype = sec === 'p3' ? 'TLN' : 'TL';
      }

      // Clean leftover `\heva` / whitespace / stray empty lines
      const qClean = stemWork.replace(/\n{3,}/g, '\n\n').trim();
      const solClean = sol.replace(/\n{3,}/g, '\n\n').trim();

      // 4. Collect TikZ blocks across stem, choices, and solution
      const rawTikz = []
        .concat(extractTikzBlocks(qClean))
        .concat(ch.reduce(function (acc, c) { return acc.concat(extractTikzBlocks(c.text)); }, []))
        .concat(extractTikzBlocks(solClean));
      const hasTikz = rawTikz.length > 0 || /\[\[FIG:[a-f0-9]+\]\]/i.test(qClean + solClean);

      const partInfo = detectPart(qtype);
      partCounters[partInfo.part]++;

      questions.push({
        id: idPrefix + '_' + globalIdx,
        num: opts.globalNumbering ? globalIdx : partCounters[partInfo.part],
        globalNum: globalIdx,
        part: partInfo.part,
        id6: idInfo.id6,
        g: idInfo.g,
        s: idInfo.s,
        c: idInfo.c,
        lv: idInfo.lv,
        ls: idInfo.ls,
        tp: idInfo.tp,
        t: qtype,
        q: qClean,
        ch: ch,
        sa: sa,
        sol: solClean,
        hasTikz: hasTikz,
        rawTikz: rawTikz,
        figs: {}
      });
    }

    return questions;
  }

  /**
   * Convenience wrapper returning questions grouped by GDPT 2018 part + counts + answerKey.
   */
  function parseTexExam(rawTex, options) {
    const questions = parseTexQuestions(rawTex, options);
    const byPart = { p1: [], p2: [], p3: [], p4: [] };
    const counts = { TN: 0, DS: 0, TLN: 0, TL: 0, total: questions.length };
    const answerKey = { p1: [], p2: [], p3: [], p4: [] };
    const letters = ['A', 'B', 'C', 'D'];
    const subKeys = ['a', 'b', 'c', 'd'];

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const partInfo = detectPart(q.t);
      byPart[partInfo.key].push(q);
      counts[q.t] = (counts[q.t] || 0) + 1;

      if (q.t === 'TN') {
        let ans = '';
        for (let k = 0; k < q.ch.length; k++) {
          if (q.ch[k].ok) { ans = letters[k] || ''; break; }
        }
        answerKey.p1.push(ans);
      } else if (q.t === 'DS') {
        const obj = { a: false, b: false, c: false, d: false };
        for (let k = 0; k < Math.min(4, q.ch.length); k++) {
          obj[subKeys[k]] = Boolean(q.ch[k].ok);
        }
        answerKey.p2.push(obj);
      } else if (q.t === 'TLN') {
        answerKey.p3.push(q.sa || '');
      } else {
        answerKey.p4.push(q.sa || '');
      }
    }

    return { questions, byPart, counts, answerKey };
  }

  return {
    parseTexQuestions: parseTexQuestions,
    parseTexExam: parseTexExam,
    detectPart: detectPart,
    parseId6: parseId6,
    extractBraceGroups: extractBraceGroups,
    extractCommandWithArg: extractCommandWithArg,
    stripCommandWithArg: stripCommandWithArg,
    cleanShortAnswer: cleanShortAnswer,
    extractTikzBlocks: extractTikzBlocks,
    LEVEL_MAP: LEVEL_MAP,
    GRADE_MAP: GRADE_MAP,
    PART_MAP: PART_MAP
  };
}));
