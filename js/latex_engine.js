/**
 * LatexEngine: đổi LaTeX của câu hỏi (ex_test, amsmath và các gói hay dùng) thành HTML.
 * Phần chữ, danh sách, bảng do tệp này dựng. Công thức nằm trong <span class="mst-math">, KaTeX vẽ sau bằng typeset().
 * Muốn thêm lệnh toán: thêm một dòng vào MACROS. Muốn thêm lệnh chữ: SYMBOLS, TAGS hoặc các nhóm DROP bên dưới.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.LatexEngine = factory(root);
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // ---------- Lệnh toán bổ sung cho KaTeX ----------

  const MACROS = {
    // ex_test và cách viết quen dùng ở Việt Nam
    '\\heva': '\\left\\{\\begin{aligned}#1\\end{aligned}\\right.',
    '\\hoac': '\\left[\\begin{aligned}#1\\end{aligned}\\right.',
    '\\vec': '\\overrightarrow{#1}',
    '\\vv': '\\overrightarrow{#1}',
    '\\Vec': '\\overrightarrow{#1}',
    '\\hdots': '\\ldots',
    '\\wideparen': '\\overset{\\frown}{#1}',
    '\\overarc': '\\overset{\\frown}{#1}',
    '\\arc': '\\overset{\\frown}{#1}',
    '\\cung': '\\overset{\\frown}{#1}',
    '\\backsim': '\\mathrel{\\char"223D}',
    '\\dongdang': '\\backsim',
    '\\parallelslant': '\\parallel',
    '\\varparallel': '\\mathrel{/\\mkern-5mu/}',
    '\\iff': '\\Leftrightarrow',
    '\\implies': '\\Rightarrow',
    '\\tron': '\\left(#1\\right)',
    '\\vuong': '\\left[#1\\right]',
    '\\ngoac': '\\left(#1\\right)',
    // physics, mathtools, commath, esvect, esdiff
    '\\abs': '\\left|#1\\right|',
    '\\norm': '\\left\\|#1\\right\\|',
    '\\dd': '\\mathrm{d}',
    '\\dif': '\\mathrm{d}',
    '\\diff': '\\mathrm{d}',
    '\\dlim': '\\displaystyle\\lim',
    '\\dint': '\\displaystyle\\int',
    '\\dsum': '\\displaystyle\\sum',
    '\\coloneqq': '\\mathrel{:=}',
    // số tổ hợp, hàm số viết theo sách Việt Nam
    '\\tg': '\\operatorname{tg}',
    '\\cotg': '\\operatorname{cotg}',
    '\\arctg': '\\operatorname{arctg}',
    '\\arccotg': '\\operatorname{arccotg}',
    '\\arccot': '\\operatorname{arccot}',
    '\\sgn': '\\operatorname{sgn}',
    '\\rank': '\\operatorname{rank}',
    '\\UCLN': '\\operatorname{ƯCLN}',
    '\\BCNN': '\\operatorname{BCNN}',
    '\\UC': '\\operatorname{ƯC}',
    '\\BC': '\\operatorname{BC}',
    // đơn vị (siunitx, gensymb)
    '\\degree': '^{\\circ}',
    '\\degre': '^{\\circ}',
    '\\textdegree': '^{\\circ}',
    '\\celsius': '^{\\circ}\\mathrm{C}',
    '\\ang': '{#1}^{\\circ}',
    '\\num': '{#1}',
    '\\si': '\\,\\mathrm{#1}',
    '\\unit': '\\,\\mathrm{#1}',
    '\\SI': '{#1}\\,\\mathrm{#2}',
    '\\qty': '{#1}\\,\\mathrm{#2}',
    '\\permil': '\\text{‰}',
    '\\textperthousand': '\\text{‰}',
    '\\euro': '\\text{€}',
    '\\texteuro': '\\text{€}',
    // kiểu chữ
    '\\bm': '\\boldsymbol{#1}',
    '\\mathds': '\\mathbb{#1}',
    '\\mathbbm': '\\mathbb{#1}',
    '\\mathbfit': '\\boldsymbol{#1}',
    '\\textsl': '\\textit{#1}',
    '\\textsc': '\\text{#1}',
    '\\textnormal': '\\text{#1}',
    '\\emph': '\\textit{#1}',
    '\\uline': '\\underline{#1}',
    // ký hiệu của amssymb, fourier, pifont mà KaTeX chưa có
    '\\backepsilon': '\\ni',
    '\\centerdot': '\\cdot',
    '\\lefteqn': '#1',
    '\\checkmark': '\\text{✓}',
    '\\cmark': '\\text{✓}',
    '\\xmark': '\\text{✗}',
    '\\ding': '\\bullet',
    '\\textbullet': '\\bullet',
    '\\bigstar': '\\text{★}',
    '\\xlongequal': '\\overset{#1}{=}',
    '\\longto': '\\longrightarrow',
    '\\eqtag': '\\qquad #1',
    '\\ensuremath': '#1',
    '\\circled': '\\boxed{\\text{#1}}',
    '\\boxEX': '\\square',
    '\\textless': '<',
    '\\textgreater': '>',
    '\\eqno': '\\quad',
    '\\medskip': '',
    '\\smallskip': '',
    '\\bigskip': '',
    // lệnh dàn trang không có nghĩa trên web
    '\\hfill': '\\quad',
    '\\hfil': '',
    '\\par': '',
    '\\break': '',
    '\\allowbreak': '',
    '\\nobreak': '',
    '\\noindent': '',
    '\\centering': '',
    '\\protect': '',
    '\\nolinebreak': '',
    '\\linebreak': '',
    '\\newline': '\\\\',
    '\\True': '',
    '\\itemch': '',
    '\\MYLT': ''
  };

  /** Vị trí dấu } đóng nhóm mở tại i, không có thì -1 */
  function closeBrace(s, i) {
    let d = 0;
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') d++;
      else if (c === '}' && --d === 0) return j;
    }
    return -1;
  }

  // ---------- Công thức hoá học: \ce{...} viết theo gói mhchem ----------

  const CE_ARROWS = [['<=>>', '\\rightleftharpoons'], ['<<=>', '\\rightleftharpoons'], ['<=>', '\\rightleftharpoons'], ['<-->', '\\rightleftarrows'], ['<->', '\\leftrightarrow'], ['->', '\\rightarrow'], ['<-', '\\leftarrow'], ['→', '\\rightarrow'], ['⇌', '\\rightleftharpoons']];

  function ceToTex(src) {
    const s = String(src).replace(/\s+/g, ' ').trim();
    let o = '', i = 0, m;
    // prev: ký tự đứng trước là nguyên tố/ngoặc đóng (số đi sau là chỉ số) hay không (số là hệ số)
    let prev = false;
    const group = function (k) { // {..} hoặc một ký tự
      if (s[k] === '{') { const j = closeBrace(s, k); return j < 0 ? null : { v: s.slice(k + 1, j), e: j + 1 }; }
      if (s[k] === '\\' && (m = /^\\[a-zA-Z]+/.exec(s.slice(k)))) return { v: m[0], e: k + m[0].length };
      return s[k] == null ? null : { v: s[k], e: k + 1 };
    };
    const plain = function (v) { return /\\|\$/.test(v) ? v.replace(/\$/g, '') : '\\mathrm{' + v.replace(/-/g, '{-}').replace(/ /g, '\\ ') + '}'; };
    while (i < s.length) {
      const c = s[i];
      const ar = CE_ARROWS.find(function (a) { return s.startsWith(a[0], i); });
      if (ar) {
        i += ar[0].length;
        const lab = [];
        while (lab.length < 2 && s[i] === '[') {
          let d = 0, j = i;
          for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}') d--; else if (s[j] === ']' && d <= 0) break; }
          lab.push(s.slice(i + 1, j)); i = j + 1;
        }
        const t = lab.map(function (l) { return /^\$[^$]*\$$/.test(l.trim()) ? l.trim().slice(1, -1) : ceToTex(l); });
        const x = { '\\rightarrow': '\\xrightarrow', '\\leftarrow': '\\xleftarrow', '\\rightleftharpoons': '\\xrightleftharpoons', '\\leftrightarrow': '\\xleftrightarrow' }[ar[1]];
        o += t.length && x ? '\\;' + x + (t[1] ? '[' + t[1] + ']' : '') + '{\\;' + t[0] + '\\;}\\;' : '\\;' + (t.length ? '\\overset{' + t[0] + '}{' + ar[1] + '}' : x ? x + '{\\quad}' : ar[1]) + '\\;';
        prev = false;
        continue;
      }
      if (c === ' ') {
        if ((m = /^ (\^|v|↑|↓)(?= |$)/.exec(s.slice(i)))) { o += /\^|↑/.test(m[1]) ? '\\uparrow ' : '\\downarrow '; i += m[0].length; continue; }
        o += '\\ '; prev = false; i++; continue;
      }
      if (c === '$') { const j = s.indexOf('$', i + 1); const e = j < 0 ? s.length : j; o += '{' + s.slice(i + 1, e) + '}'; i = e + 1; prev = true; continue; }
      if (c === '^' || c === '_') {
        if (c === '^' && (m = /^\^(\d*[+-])(?![\da-zA-Z])/.exec(s.slice(i)))) { o += (prev ? '' : '{}') + '^{' + m[1] + '}'; i += m[0].length; prev = true; continue; }
        const g = group(i + 1);
        if (!g) { i++; continue; }
        o += (prev || /[}]$/.test(o) ? '' : '{}') + c + '{' + plain(g.v) + '}';
        i = g.e; prev = prev || c === '_'; if (c === '^' && !prev) prev = s[i] === '_';
        continue;
      }
      if (/\d/.test(c)) {
        m = /^\d+(?:[.,]\d+)?(?:\/\d+)?/.exec(s.slice(i));
        if (prev) { m = /^\d+/.exec(s.slice(i)); o += '_{' + m[0] + '}'; } else { const f = /^(\d+)\/(\d+)$/.exec(m[0]); o += f ? '\\tfrac{' + f[1] + '}{' + f[2] + '}' : m[0].replace(',', '{,}') + '\\,'; }
        i += m[0].length;
        continue;
      }
      if (c === '+' || c === '-') {
        const next = s[i + 1];
        if (prev && (next == null || /[\s)\]},;]/.test(next))) { o += '^{' + c + '}'; i++; continue; } // điện tích
        o += c === '+' ? '{+}' : '{-}'; prev = false; i++; continue;
      }
      if (c === '=') { o += '{=}'; prev = false; i++; continue; }
      if (c === '#') { o += '{\\equiv}'; prev = false; i++; continue; }
      if (c === '*' || c === '.' || c === '·') {
        if ((m = /^\.{3}/.exec(s.slice(i)))) { o += '{\\cdots}'; i += 3; } else { o += '{\\cdot}'; i++; }
        prev = false; continue;
      }
      if (c === '\\') {
        m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
        if (!m) { i++; continue; }
        i += m[0].length;
        if (s[i] === ' ' && s[i + 1] === '{') i++;
        if (/^(?:ce|cee|ch)$/.test(m[1])) { const g = group(i); if (g) { o += '{' + ceToTex(g.v) + '}'; i = g.e; } prev = true; continue; }
        if (m[1] === 'bond') { const g = group(i); if (g) { o += { '-': '{-}', '1': '{-}', '=': '{=}', '2': '{=}', '#': '{\\equiv}', '3': '{\\equiv}' }[g.v] || '{\\cdots}'; i = g.e; } prev = false; continue; }
        if (/^(?:overset|underset|stackrel|xrightarrow|text|mathrm|mathbf|textbf|underline|overline|dfrac|frac|tfrac|textcolor)$/.test(m[1])) {
          const n = /set$|stackrel|frac$|textcolor/.test(m[1]) ? 2 : 1;
          o += m[0];
          for (let k = 0; k < n; k++) { const g = group(i); if (!g) break; o += '{' + (/^(?:text|textbf|mathrm)/.test(m[1]) || (m[1] === 'textcolor' && !k) ? g.v : ceToTex(g.v)) + '}'; i = g.e; }
          prev = true; continue;
        }
        o += m[0] + ' '; prev = !/^[,;:! ]$|quad|cdot|to$|rrow/.test(m[1]); continue;
      }
      if (c === '{') { const g = group(i); if (!g) { i++; continue; } o += '{' + ceToTex(g.v) + '}'; i = g.e; prev = true; continue; }
      if ((m = /^\p{L}+/u.exec(s.slice(i)))) { o += '\\mathrm{' + m[0] + '}'; i += m[0].length; prev = true; continue; }
      if (c === '}') { i++; continue; }
      if (c === '&' || c === '%') { o += '\\' + c; i++; continue; }
      o += c; prev = c === ')' || c === ']'; i++;
    }
    return o;
  }

  function replaceCe(t) {
    let o = '', i = 0;
    const re = /\\(?:ce|cee|ch)\s*(?=\{)/g;
    let m;
    while ((m = re.exec(t))) {
      const a = m.index + m[0].length, j = closeBrace(t, a);
      if (j < 0) break;
      o += t.slice(i, m.index) + '{' + ceToTex(t.slice(a + 1, j)) + '}';
      i = j + 1;
      re.lastIndex = i;
    }
    return o + t.slice(i);
  }

  const ENV_IN_MATH = { eqnarray: 'array}{rcl', align: 'aligned', alignat: 'aligned', flalign: 'aligned', gather: 'gathered', equation: 'gathered', multline: 'gathered', displaymath: 'gathered', math: 'gathered' };

  /** Sửa những chỗ LaTeX nhận mà KaTeX không nhận */
  function prepMath(tex) {
    let t = String(tex == null ? '' : tex);
    if (/\\c(?:e|ee|h)\s*\{/.test(t)) t = replaceCe(t);
    if (t.indexOf('\\') >= 0) {
      t = t
        .replace(/\\begin\{(eqnarray|align|alignat|flalign|gather|equation|multline|displaymath|math)\*?\}(?:\{\d+\})?/g, function (_, n) { return '\\begin{' + ENV_IN_MATH[n] + '}'; })
        .replace(/\\end\{(eqnarray|align|alignat|flalign|gather|equation|multline|displaymath|math)\*?\}/g, function (_, n) { return '\\end{' + ENV_IN_MATH[n].split('}')[0] + '}'; })
        .replace(/\\begin\{tabular\}(?:\[[^\]]*\])?/g, '\\begin{array}').replace(/\\end\{tabular\}/g, '\\end{array}')
        .replace(/\\begin\{(aligned|gathered|alignedat|array)\}\s*\[[tcb]\]/g, '\\begin{$1}')
        .replace(/\\(?:begin|end)\{(?:center|minipage|displaystyle)\}/g, '')
        .replace(/(\\begin\{array\}\s*\{)((?:[^{}]|\{[^{}]*\})*)\}/g, function (_, a, cols) {
          return a + (cols.replace(/[@!>]\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '').replace(/[pmb]\s*\{[^{}]*\}/g, 'c').replace(/\*\s*\{(\d+)\}\s*\{([^{}]*)\}/g, function (_x, n, c) { return c.repeat(Math.min(20, Number(n))); }).replace(/[^clr|]/g, '') || 'l') + '}';
        })
        .replace(/\\(?:allowdisplaybreaks|nonumber|notag)(?![a-zA-Z])(?:\[\d\])?/g, '')
        .replace(/\\(?:hspace|vspace|hskip|vskip|label|phantomsection)\*?\s*\{[^{}]*\}/g, '\\;')
        .replace(/\\(?:setlength|addtolength|renewcommand|definecolor)\s*\{[^{}]*\}\s*\{[^{}]*\}/g, '')
        .replace(/\\(?:cellcolor|rowcolor|color)(?:\[[^\]]*\])?\s*\{[^{}]*\}/g, '')
        .replace(/\\(?:hbox|mbox|makebox|fbox|textup|textmd|textit|textsl)(?=\s*\{)/g, '\\text')
        .replace(/\\(?:bfseries|itshape|rmfamily|normalfont|selectfont)(?![a-zA-Z])/g, '')
        .replace(/\\bf(?![a-zA-Z])/g, '\\mathbf ').replace(/\\rm(?![a-zA-Z])/g, '\\mathrm ')
        .replace(/\\(?:lq|textquoteleft)(?![a-zA-Z])/g, '\\text{‘}').replace(/\\(?:rq|textquoteright)(?![a-zA-Z])/g, '\\text{’}')
        .replace(/\\textquotedblleft(?![a-zA-Z])/g, '\\text{“}').replace(/\\textquotedblright(?![a-zA-Z])/g, '\\text{”}')
        .replace(/\\dotfill(?![a-zA-Z])/g, '\\ldots\\ldots ')
        .replace(/(\\[bB]igg?[lrm]?)\s*\{\s*(\\?[|()[\]./]|\\[a-zA-Z]+)\s*\}/g, '$1$2')
        .replace(/\\[bB]igg?[lrm]?\s*(?=\\(?:left|right|cdot|text|quad)(?![a-zA-Z])|\\[,;:! ])/g, '')
        .replace(/\\math(?:rm|bf|it)\s+(?=\\)/g, '').replace(/\{\\math(?:rm|bf|it)\s*\}/g, '')
        .replace(/\\cline\s*\{[^{}]*\}/g, '').replace(/\\(?:eq)?ref\s*\{[^{}]*\}/g, '').replace(/\^\s*\^/g, '^')
        .replace(/\\left\s*(?=\\left(?![a-zA-Z]))|\\right\s*(?=\\right(?![a-zA-Z]))/g, '')
        .replace(/\\right\s*(?=\\[,;:! ]|\s*$)/g, '\\right.')
        .replace(/\\limits(?=\s*\\limits)|\\displaystyle(?=\s*$)/g, '')
        // \lim thì được, còn \limits sau ký hiệu không phải toán tử thì KaTeX báo lỗi
        .replace(/(\}|[a-zA-Z0-9)=]|\\(?:Rightarrow|rightarrow|to|longrightarrow))\s*\\limits/g, function (x, a, pos, all) {
          return /\\(?:lim|limsup|liminf|int|iint|iiint|oint|sum|prod|bigcup|bigcap|max|min|sup|inf|bigoplus|coprod)$|\\(?:mathop|operatorname\*?)\s*\{[^{}]*\}$/.test(all.slice(Math.max(0, pos - 60), pos + a.length)) ? x : a;
        });
    }
    // Dấu phẩy thập phân kiểu Việt Nam: 2,5 không giãn cách (như gói icomma)
    t = t.replace(/(\d)\s?\{,\}\s?(?=\d)/g, '$1{,}').replace(/(\d),(?=\d)/g, '$1{,}');
    // % còn sót không được biến phần sau thành chú thích; # và & lẻ ngoài bảng làm hỏng công thức
    t = t.replace(/(^|[^\\])%/g, '$1\\%').replace(/(^|[^\\])#/g, '$1\\#');
    if (t.indexOf('&') >= 0 && !/\\begin|\\heva|\\hoac|\\\\|matrix|\\substack/.test(t)) t = t.replace(/(^|[^\\])&/g, '$1');
    return t.trim();
  }

  // ---------- Phần chữ ----------

  const words = function (s) { const o = {}; s.split(/\s+/).forEach(function (w) { o[w] = true; }); return o; };
  // Lệnh bỏ hẳn; bỏ kèm 1 tham số; bỏ kèm 2 tham số; bỏ lệnh nhưng giữ chữ trong { }
  const DROP0 = words('allowdisplaybreaks noindent indent centering hfill hfil vfill vfil break newpage clearpage pagebreak nopagebreak linebreak nolinebreak small footnotesize scriptsize tiny normalsize large Large LARGE huge Huge bfseries itshape rmfamily sffamily ttfamily upshape mdseries normalfont displaystyle protect relax leavevmode raggedright raggedleft MYLT True hline hdashline toprule midrule bottomrule ignorespaces unskip null nobreak allowbreak bigskip medskip smallskip selectfont begingroup endgroup sloppy itemsep columnbreak strut boxEX boxTN dotEX dotlineEX maketitle tikzexternaldisable tikzexternalenable bf it rm sf tt em arraybackslash loigiaichitiet sodotuduy sc rm cal');
  const DROP1 = words('vspace hspace vskip hskip label ref eqref cite pagestyle thispagestyle color phantom vphantom hphantom needspace usepackage input arraystretch rule cline cmidrule setcounter stepcounter refstepcounter dotline dongcham dotlinefull columncolor rowcolor cellcolor index hypertarget bookmark captionsetup arrayrulecolor diembuoc Opensolutionfile Closesolutionfile tikzstyle');
  const DROP2 = words('setlength renewcommand newcommand providecommand addtocounter addtolength definecolor colorlet fontsize def newcolumntype');
  const TAGS = { textbf: 'strong', textit: 'em', emph: 'em', textsl: 'em', underline: 'u', uline: 'u', textsuperscript: 'sup', textsubscript: 'sub', utext: 'u', uonly: 'u', gach: 'u', sout: 's', texttt: 'code' };
  const SYMBOLS = {
    ldots: '…', dots: '…', textellipsis: '…', cdots: '⋯', lq: '‘', rq: '’', textquotedblleft: '“', textquotedblright: '”', textquoteleft: '‘', textquoteright: '’',
    quad: '\u2003', qquad: '\u2003\u2003', enspace: '\u2002', thinspace: '\u2009', textbackslash: '\\', textdegree: '°', degree: '°', celsius: '°C', textendash: '–', textemdash: '—',
    pounds: '£', texteuro: '€', euro: '€', copyright: '©', S: '§', P: '¶', textbar: '|', textless: '<', textgreater: '>', textunderscore: '_', textasciitilde: '~', textasciicircum: '^',
    space: ' ', bullet: '•', textbullet: '•', dotfill: '……………', hrulefill: '……………', checkmark: '✓', cmark: '✓', xmark: '✗', permil: '‰', textperthousand: '‰', textpm: '±', texttimes: '×',
    OE: 'Œ', oe: 'œ', AE: 'Æ', ae: 'æ', ss: 'ß', DJ: 'Đ', dj: 'đ', i: 'i', faStar: '★', star: '⋆', faCheckCircle: '✓', circT: 'Đ', circF: 'S', textbraceleft: '{', textbraceright: '}', faCheckCircleO: '✓', LaTeX: 'LaTeX', TeX: 'TeX', textregistered: '®', texttrademark: '™'
  };
  const LABELS = { luuy: 'Lưu ý', nhanxet: 'Nhận xét', dapso: 'Đáp số', chuy: 'Chú ý', ghichu: 'Ghi chú', phantich: 'Phân tích', tomtat: 'Tóm tắt', mucKT: 'Kiến thức', mucPT: 'Phân tích', mucDC: 'Dẫn chứng', mucTV: 'Từ vựng', mucTD: 'Tạm dịch', tamnghiadich: 'Tạm dịch' };
  // Ký hiệu toán gõ thẳng trong chữ, quên dấu $
  // Lệnh chỉ bọc ngoài: bỏ tên lệnh, giữ nội dung
  const WRAP = words('text textrm mbox hbox fbox centerline textnormal textsf textmd textup url footnote circled textcircled leftline rightline MakeUppercase hanphon hangian shortstack');
  const MATH_IN_TEXT = words('alpha beta gamma delta Delta lambda mu pi sigma omega Omega varphi phi theta rho epsilon varepsilon eta times div pm mp cdot le leq ge geq leqslant geqslant ne neq approx equiv sim to rightarrow leftarrow Rightarrow Leftarrow Leftrightarrow leftrightarrow longrightarrow infty in notin subset subseteq cup cap setminus varnothing emptyset perp parallel angle widehat triangle circ sqrt dfrac frac tfrac heva hoac sin cos tan cot log ln lim int uparrow downarrow nearrow searrow vec overrightarrow overline mathrm mathbb mathbf mathcal forall exists prime star square blacksquare Box wideparen overset underset Omega lbrace rbrace xrightarrow');
  const COLORS = { red: '#c4242a', blue: '#2f70bb', green: '#1e7b4f', violet: '#7a3fa0', purple: '#7a3fa0', orange: '#b4590a', brown: '#7a4a21' };
  const ACCENTS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '.': '\u0307', '=': '\u0304' };
  // Phím máy tính cầm tay (\onek, \equalk...)
  const KEYS = {
    zerok: '0', onek: '1', twok: '2', threek: '3', fourk: '4', fivek: '5', sixk: '6', sevenk: '7', eightk: '8', ninek: '9', dotk: '.', equalk: '=', addk: '+', subk: '−', mulk: '×', divk: '÷',
    openk: '(', closek: ')', leftk: '◀', rightk: '▶', abovek: '▲', belowk: '▼', alphak: 'ALPHA', shiftk: 'SHIFT', modek: 'MODE', calck: 'CALC', delk: 'DEL', ack: 'AC', onk: 'ON', rclk: 'RCL', signk: '(−)', sqrtk: '√', dfrack: 'a/b', expk: 'x^', intk: '∫dx', sink: 'sin', cosk: 'cos', tank: 'tan', lnk: 'ln', logk: 'log', hypk: 'hyp', convertk: 'S⇔D', circk: '°\'"'
  };
  const BR = '<br>';
  const GAP = '<span class="mst-par"></span>';

  function skipWs(s, i) { while (i < s.length && /\s/.test(s[i])) i++; return i; }

  function readOpt(s, i) {
    const k = skipWs(s, i);
    if (s[k] !== '[') return null;
    let d = 0;
    for (let j = k + 1; j < s.length; j++) {
      const c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') d++;
      else if (c === '}') d--;
      else if (c === ']' && d <= 0) return { v: s.slice(k + 1, j), e: j + 1 };
    }
    return null;
  }

  function readArg(s, i) {
    const k = skipWs(s, i);
    if (s[k] !== '{') return null;
    const j = closeBrace(s, k);
    return j < 0 ? null : { v: s.slice(k + 1, j), e: j + 1 };
  }

  function envEnd(s, from, name) {
    const re = new RegExp('\\\\(begin|end)\\s*\\{' + name.replace(/[*+.?^${}()|[\]\\]/g, '\\$&') + '\\}', 'g');
    re.lastIndex = from;
    let d = 1, m;
    while ((m = re.exec(s))) {
      if (m[1] === 'begin') d++;
      else if (--d === 0) return [m.index, re.lastIndex];
    }
    return null;
  }

  /** Cắt chuỗi ở mức ngoài cùng (không nằm trong ngoặc, công thức hay môi trường con). test trả độ dài dấu cắt. */
  function splitTop(s, test) {
    const out = [];
    let a = 0, d = 0, env = 0, inMath = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      const top = !d && !env && !inMath;
      if (c === '\\') {
        const w = /^\\(begin|end)\s*\{/.exec(s.slice(i, i + 9));
        if (w) { env += w[1] === 'begin' ? 1 : -1; i += w[0].length - 2; continue; }
        const n = top ? test(s, i) : 0;
        if (n) { out.push(s.slice(a, i)); a = i + n; i = a - 1; continue; }
        if (!/[a-zA-Z]/.test(s[i + 1] || '')) i++;
        continue;
      }
      if (c === '$') inMath = !inMath;
      else if (c === '{') d++;
      else if (c === '}') d--;
      else if (top) {
        const n = test(s, i);
        if (n) { out.push(s.slice(a, i)); a = i + n; i = a - 1; }
      }
    }
    out.push(s.slice(a));
    return out;
  }
  // \itemchTa có...: kho có chỗ tên lệnh dính liền chữ hoa phía sau
  function isCmd(w) { return function (s, i) { return s.startsWith(w, i) && !(w === '\\itemch' ? /[a-z]/ : /[a-zA-Z]/).test(s[i + w.length] || '') ? w.length : 0; }; }

  /** Dấu $ đóng công thức. Bỏ qua $ nằm trong \text{...}; ngoặc lệch thì lấy dấu $ gần nhất. */
  function endOfDollar(s, from, dbl) {
    let d = 0, near = -1;
    for (let j = from; j < s.length; j++) {
      const c = s[j];
      if (c === '\\') { j++; continue; }
      if (c === '{') d++;
      else if (c === '}') d--;
      else if (c === '$' && (!dbl || s[j + 1] === '$')) {
        if (near < 0) near = j;
        if (d <= 0) return j;
        if (j - from > 4000) break;
      }
    }
    return near;
  }

  function mathHtml(tex, display) {
    const t = prepMath(tex);
    if (!t) return '';
    return display
      ? '<div class="mst-math mst-math-block" data-d="1">' + esc(t) + '</div>'
      : '<span class="mst-math">' + esc(t) + '</span>';
  }

  function tableHtml(body, ctx, depth) {
    const clean = body
      .replace(/\\(?:hline|hdashline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot)(?![a-zA-Z])/g, '')
      .replace(/\\c(?:line|midrule)\s*(?:\([^)]*\))?\s*\{[^}]*\}/g, '');
    const rows = splitTop(clean, function (s, i) {
      if (s[i] === '\\' && s[i + 1] === '\\') return /^\\\\\*?(?:\s*\[[^\]]*\])?/.exec(s.slice(i, i + 40))[0].length;
      return s.startsWith('\\tabularnewline', i) ? 15 : 0;
    }).filter(function (r) { return r.trim(); });
    if (!rows.length) return '';
    return '<div class="mst-table-wrap"><table class="mst-table"><tbody>' + rows.map(function (r) {
      return '<tr>' + splitTop(r, function (s, i) { return s[i] === '&' ? 1 : 0; }).map(function (c) {
        const m = /^\s*\\multicolumn\s*\{(\d+)\}/.exec(c);
        const a = m && readArg(c, m[0].length);
        const b = a && readArg(c, a.e);
        return b ? '<td colspan="' + Math.min(50, Number(m[1])) + '">' + conv(b.v, ctx, depth + 1) + '</td>' : '<td>' + conv(c.trim(), ctx, depth + 1) + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }

  function listHtml(name, body, ctx, depth) {
    let b = body, cols = 0;
    const op = /^\s*\[/.test(b) && readOpt(b, 0);
    if (op) b = b.slice(op.e);
    const g = /^(?:enumEX|listEX|tasks)$/.test(name) && (readArg(b, 0) || (/^\s*\(\d\)/.test(b) && { v: /\d/.exec(b)[0], e: b.indexOf(')') + 1 }));
    if (g && /^\d+$/.test(g.v.trim())) { cols = Math.min(4, Number(g.v)); b = b.slice(g.e); }
    if (name === 'listEX' && op && /^\d+$/.test(op.v.trim())) cols = Math.min(4, Number(op.v));
    const parts = splitTop(b, isCmd(name === 'itemchoice' ? '\\itemch' : name === 'tasks' ? '\\task' : '\\item'));
    const head = parts.shift();
    const f = op ? op.v : '';
    const mark = function (k) {
      if (name === 'itemize' || name === 'description') return '•';
      if (/roman/i.test(f) || /\bi+[.)]/.test(f)) { const r = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'][k] || (k + 1); return (/Roman|I/.test(f) ? String(r).toUpperCase() : r) + (/\)/.test(f) ? ')' : '.'); }
      if (/\\Alph|\bA[.)]/.test(f)) return String.fromCharCode(65 + k) + (/\)/.test(f) ? ')' : '.');
      if (/\\alph|\ba[.)]/.test(f) || /^(?:itemchoice|sapxep|enumEX|listEX|tasks|enumeratea)$/.test(name) && !/arabic|1/.test(f)) return String.fromCharCode(97 + k) + ')';
      return (k + 1) + (/\)/.test(f) ? ')' : '.');
    };
    return (head.trim() ? conv(head, ctx, depth + 1) : '') +
      '<ul class="mst-items' + (cols > 1 ? ' mst-enumex mst-enumex-cols-' + cols : '') + '">' + parts.map(function (p, k) {
        const own = /^\s*\[/.test(p) && readOpt(p, 0);
        return '<li><span class="mst-itemch-label">' + (own ? conv(own.v, ctx, depth + 1) : mark(k)) + '</span><div class="mst-itemch-body">' + conv(own ? p.slice(own.e) : p, ctx, depth + 1) + '</div></li>';
      }).join('') + '</ul>';
  }

  function envHtml(name, body, ctx, depth) {
    const n = name.replace('*', '');
    if (/^(?:eqnarray|align|gather|alignat|flalign|multline)$/.test(n)) return mathHtml('\\begin{' + name + '}' + body + '\\end{' + name + '}', true);
    if (/^(?:equation|displaymath|math)$/.test(n)) return mathHtml(body, true);
    if (/^(?:cases|aligned|array|[pbvBV]?matrix|split|gathered)$/.test(n)) return mathHtml('\\begin{' + name + '}' + body + '\\end{' + name + '}', true);
    if (/^(?:tikzpicture|circuitikz)$/.test(n)) return ctx.tikz ? ctx.tikz() : '';
    if (/^(?:tabular|tabularx|tabulary|longtable|tabu)$/.test(n)) {
      let i = 0;
      if (n === 'tabularx' || n === 'tabulary' || name === 'tabular*') { const w = readArg(body, 0); if (w) i = w.e; }
      const op = /^\s*\[/.test(body.slice(i)) && readOpt(body, i);
      if (op) i = op.e;
      const a = readArg(body, i);
      return tableHtml(body.slice(a ? a.e : i), ctx, depth);
    }
    if (/^(?:itemize|enumerate|sapxep|enumEX|listEX|itemchoice|tasks|description|enumeratea)$/.test(n)) return listHtml(n, body, ctx, depth);
    let b = body;
    if (/^(?:multicols|minipage|wrapfigure|subfigure|spacing|adjustbox|figure|table)$/.test(n)) {
      for (let k = 0; k < 4; k++) {
        const op = /^\s*\[/.test(b) && readOpt(b, 0);
        if (op) { b = b.slice(op.e); continue; }
        const g = /^\s*\{/.test(b) && !/^(?:figure|table)$/.test(n) && k < (n === 'wrapfigure' ? 4 : 3) && readArg(b, 0);
        if (!g) break;
        b = b.slice(g.e);
        if (n !== 'wrapfigure') break;
      }
    } else {
      const op = /^\s*\[/.test(b) && readOpt(b, 0);
      if (op) b = b.slice(op.e);
    }
    const inner = conv(b, ctx, depth + 1);
    if (/^(?:center|figure|table|wrapfigure)$/.test(n)) return '<div class="mst-center">' + inner + '</div>';
    if (/^(?:quote|quotation)$/.test(n)) return '<blockquote>' + inner + '</blockquote>';
    return '<div>' + inner + '</div>';
  }

  /** ctx.fig(mã) và ctx.tikz() trả HTML của hình; ctx.unknown(tên) để kiểm tra lệnh lạ */
  function conv(src, ctx, depth) {
    const s = src;
    if (depth > 40) return esc(s);
    let o = '', i = 0, m;
    while (i < s.length) {
      const c = s[i];
      if (c === '$') {
        const dbl = s[i + 1] === '$';
        const from = i + (dbl ? 2 : 1);
        const j = endOfDollar(s, from, dbl);
        if (j < 0) { i = from; continue; }
        o += mathHtml(s.slice(from, j), dbl);
        i = j + (dbl ? 2 : 1);
        continue;
      }
      if (c === '{') {
        const j = closeBrace(s, i);
        if (j < 0) { i++; continue; }
        const b = s.slice(i + 1, j);
        const st = /^\s*\\(bfseries|bf|itshape|it|em)(?![a-zA-Z])/.exec(b);
        const h = conv(b, ctx, depth + 1);
        const tag = st && (st[1][0] === 'b' ? 'strong' : 'em');
        o += tag ? '<' + tag + '>' + h + '</' + tag + '>' : h;
        i = j + 1;
        continue;
      }
      if (c === '}') { i++; continue; }
      if (c === '~') { o += '&nbsp;'; i++; continue; }
      if (c === '&') { o += ' '; i++; continue; }
      if (c === '\n') {
        m = /^\n[ \t]*\n\s*/.exec(s.slice(i, i + 400));
        o += m ? GAP : ' ';
        i += m ? m[0].length : 1;
        continue;
      }
      if (c === '`' || c === "'") {
        const two = s[i + 1] === c;
        o += c === '`' ? (two ? '“' : '‘') : (two ? '”' : '’');
        i += two ? 2 : 1;
        continue;
      }
      if (c === '-' && s[i + 1] === '-') { const t = s[i + 2] === '-'; o += t ? '—' : '–'; i += t ? 3 : 2; continue; }
      if (c === '[' && (m = /^\[\[FIG:([a-zA-Z0-9_-]+)\]\]/.exec(s.slice(i, i + 80)))) { o += ctx.fig ? ctx.fig(m[1]) : ''; i += m[0].length; continue; }
      if (c !== '\\') {
        m = /^[^\\${}~&\n`'[-]+/.exec(s.slice(i, i + 4000));
        const t = m ? m[0] : c;
        o += esc(t);
        i += t.length;
        continue;
      }

      const n = s[i + 1] || '';
      if (n === '[' || n === '(') {
        const e = s.indexOf(n === '[' ? '\\]' : '\\)', i + 2);
        const j = e < 0 ? s.length : e;
        o += mathHtml(s.slice(i + 2, j), n === '[');
        i = j + 2;
        continue;
      }
      if (n === '\\') { o += BR; i += /^\\\\\*?(?:\s*\[\s*-?[\d.]*\s*[a-z]*\s*\])?/.exec(s.slice(i, i + 40))[0].length; continue; }
      const w = /^\\(itemch(?=[A-ZÀ-Ỹ])|[a-zA-Z]+)\*?/.exec(s.slice(i, i + 60));
      if (!w) {
        if (/[%&$#_{}]/.test(n)) o += esc(n);
        else if (/[,;: ]/.test(n)) o += ' ';
        else if (ACCENTS[n]) {
          const a = readArg(s, i + 2);
          const L = a ? a.v : (s[i + 2] || '');
          o += esc((L + ACCENTS[n]).normalize('NFC'));
          i = a ? a.e : i + 3;
          continue;
        }
        i += 2;
        continue;
      }
      const k = w[1];
      const at = i;
      i += w[0].length;
      let a, b, op;
      if (k === 'begin') {
        a = readArg(s, i);
        if (!a) continue;
        const e = envEnd(s, a.e, a.v);
        if (!e) { i = a.e; continue; }
        o += envHtml(a.v, s.slice(a.e, e[0]), ctx, depth);
        i = e[1];
        continue;
      }
      if (k === 'end') { a = readArg(s, i); if (a) i = a.e; continue; }
      if (k === 'cbfig') { a = readArg(s, i); if (a) { o += ctx.fig ? ctx.fig(a.v) : ''; i = a.e; } continue; }
      if (Object.prototype.hasOwnProperty.call(SYMBOLS, k)) {
        o += esc(SYMBOLS[k]);
        if (s.startsWith('{}', i)) i += 2;
        else if (/\s/.test(s[i] || '')) i++;
        if (k === 'lq' && o.endsWith('‘‘')) o = o.slice(0, -2) + '“';
        if (k === 'rq' && o.endsWith('’’')) o = o.slice(0, -2) + '”';
        continue;
      }
      if (KEYS[k]) { o += '<kbd class="mst-key">' + esc(KEYS[k]) + '</kbd>'; if (k === 'expk' && /^2k/.test(s.slice(i))) { o = o.replace(/x\^<\/kbd>$/, 'x²</kbd>'); i += 2; } continue; }
      if (k === 'key') { a = readArg(s, i); if (a) { o += '<kbd class="mst-key">' + conv(a.v, ctx, depth + 1) + '</kbd>'; i = a.e; } continue; }
      if (k === 'exp' && s.startsWith('2k', i)) { o += '<kbd class="mst-key">x²</kbd>'; i += 2; continue; }
      if (k === 'eqtag' || k === 'tagEX') { a = readArg(s, i); if (a) { o += '\u2003' + (k === 'tagEX' ? '(' : '') + conv(a.v, ctx, depth + 1) + (k === 'tagEX' ? ')' : ''); i = a.e; } continue; }
      if (k === 'item' || k === 'itemch') { o += GAP + '• '; continue; }
      if (k === 'par') { o += GAP; continue; }
      if (k === 'newline') { o += BR; continue; }
      if (k === 'immini' || k === 'imminiL') {
        op = /^\s*\[/.test(s.slice(i)) && readOpt(s, i);
        if (op) i = op.e;
        a = readArg(s, i);
        b = a && readArg(s, a.e);
        if (b) {
          o += '<div class="mst-immini"><div class="mst-immini-text">' + conv(a.v, ctx, depth + 1) + '</div><div class="mst-immini-fig">' + conv(b.v, ctx, depth + 1) + '</div></div>';
          i = b.e;
        }
        continue;
      }
      if (k === 'includegraphics') { op = readOpt(s, i); if (op) i = op.e; a = readArg(s, i); if (a) { o += ctx.tikz ? ctx.tikz() : ''; i = a.e; } continue; }
      if (Object.prototype.hasOwnProperty.call(LABELS, k)) { a = readArg(s, i); o += GAP + '<strong>' + LABELS[k] + ':</strong> ' + (a ? conv(a.v, ctx, depth + 1) : ''); if (a) i = a.e; continue; }
      if (Object.prototype.hasOwnProperty.call(TAGS, k)) { a = readArg(s, i); if (a) { o += '<' + TAGS[k] + '>' + conv(a.v, ctx, depth + 1) + '</' + TAGS[k] + '>'; i = a.e; } continue; }
      if (k === 'ce' || k === 'cee' || k === 'ch') { a = readArg(s, i); if (a) { o += mathHtml(s.slice(at, a.e), false); i = a.e; } continue; }
      // Tiếng Anh, Ngữ văn: chỗ trống, phiên âm, vị trí chèn câu, lời chào, chữ ký
      if (k === 'blankline') { o += '<span class="mst-blank"></span>'; if (s.startsWith('{}', i)) i += 2; continue; }
      if (k === 'blank') { a = readArg(s, i); o += '<span class="mst-blank">' + (a && a.v.trim() ? '(' + esc(a.v.trim()) + ')' : '') + '</span>'; if (a) i = a.e; continue; }
      if (k === 'ipa') { a = readArg(s, i); if (a) { o += '<span class="mst-ipa">' + esc(a.v) + '</span>'; i = a.e; } continue; }
      if (k === 'vitri') { a = readArg(s, i); if (a) { o += '<strong>[' + esc(a.v) + ']</strong>'; i = a.e; } continue; }
      if (k === 'loi') { a = readArg(s, i); b = a && readArg(s, a.e); if (b) { o += '<u>' + conv(b.v, ctx, depth + 1) + '</u><sub>(' + esc(a.v) + ')</sub>'; i = b.e; } continue; }
      if (k === 'loichao' || k === 'chuky' || k === 'nguon') { a = readArg(s, i); if (a) { o += '<div class="mst-' + (k === 'loichao' ? 'greet' : 'sign') + '">' + conv(a.v, ctx, depth + 1) + '</div>'; i = a.e; } continue; }
      if (/^fa[A-Z]/.test(k)) { o += '▪ '; if (s.startsWith('{}', i)) i += 2; continue; }
      if (k === 'textsc') { a = readArg(s, i); if (a) { o += '<span class="mst-smallcaps">' + conv(a.v, ctx, depth + 1) + '</span>'; i = a.e; } continue; }
      if (k === 'textcolor' || k === 'href') {
        op = /^\s*\[/.test(s.slice(i)) && readOpt(s, i);
        if (op) i = op.e;
        a = readArg(s, i);
        b = a && readArg(s, a.e);
        if (b) {
          const col = k === 'textcolor' && COLORS[a.v.split('!')[0]];
          o += '<span' + (col ? ' style="color:' + col + '"' : '') + '>' + conv(b.v, ctx, depth + 1) + '</span>';
          i = b.e;
        }
        continue;
      }
      if (/^(?:scalebox|resizebox|parbox|colorbox|raisebox|fcolorbox|adjustbox|makecell|rotatebox|multirow|framebox|makebox)$/.test(k)) {
        // Chỉ giữ tham số cuối cùng, là phần nội dung
        const want = { resizebox: 3, fcolorbox: 3, multirow: 3, makecell: 1, framebox: 1, makebox: 1 }[k] || 2;
        let last = null;
        for (let q = 0; q < want;) {
          op = /^\s*\[/.test(s.slice(i)) && readOpt(s, i);
          if (op) { i = op.e; continue; }
          a = readArg(s, i);
          if (!a) { m = /^\s*[!*]/.exec(s.slice(i, i + 9)); if (!m) break; i += m[0].length; q++; continue; }
          last = a.v;
          i = a.e;
          q++;
        }
        if (last !== null) o += conv(last, ctx, depth + 1);
        continue;
      }
      if (k === 'shortans' || k === 'dapandien') { op = readOpt(s, i); if (op) i = op.e; a = readArg(s, i); if (a) i = a.e; continue; }
      if (DROP2[k]) {
        for (let q = 0; q < 2; q++) {
          m = /^\s*\\[a-zA-Z]+/.exec(s.slice(i, i + 80));
          if (m && !q) { i += m[0].length; continue; }
          a = readArg(s, i);
          if (a) i = a.e;
        }
        continue;
      }
      if (DROP1[k]) { op = /^\s*\[/.test(s.slice(i)) && readOpt(s, i); if (op) i = op.e; a = readArg(s, i); if (a) i = a.e; continue; }
      if (DROP0[k]) { if (/\s/.test(s[i] || '')) i++; if (/skip$/.test(k)) o += GAP; continue; }
      if (MATH_IN_TEXT[k]) {
        let e = i;
        while (s[e] === '{' && (a = readArg(s, e))) e = a.e;
        o += mathHtml(s.slice(at, e), false);
        i = e;
        continue;
      }
      // Lệnh lạ: bỏ tên lệnh, chữ trong { } vẫn được đọc tiếp
      if (ctx.unknown && !WRAP[k]) ctx.unknown(k);
      op = s[i] === '[' && readOpt(s, i);
      if (op) i = op.e;
    }
    return o;
  }

  function toHtml(src, ctx) {
    const s = String(src == null ? '' : src).normalize('NFC').replace(/\r\n?/g, '\n').replace(/<\s*br\s*\/?>/gi, '\\\\ ');
    return conv(s, ctx || {}, 0)
      .replace(/^(?:\s|<br>|<span class="mst-par"><\/span>)+|(?:\s|<br>|<span class="mst-par"><\/span>)+$/g, '')
      .replace(/(?:<br>\s*){3,}/g, '<br><br>');
  }

  // ---------- Vẽ công thức ----------

  const _cache = new Map();

  /** Trả HTML của công thức, null nếu KaTeX không đọc được */
  function renderMath(tex, display) {
    const key = (display ? 'D' : 'i') + tex;
    if (_cache.has(key)) return _cache.get(key);
    let h = null;
    try {
      // KaTeX ghi thêm vào macros khi gặp \gdef nên phải đưa bản sao
      h = root.katex.renderToString(tex, { displayMode: Boolean(display), throwOnError: true, strict: false, trust: false, macros: Object.assign({}, MACROS), maxExpand: 3000 });
    } catch (_) { /* giữ nguyên mã để người đọc còn hiểu được */ }
    if (_cache.size > 3000) _cache.clear();
    _cache.set(key, h);
    return h;
  }

  let _waiting = null;
  function typeset(el) {
    if (!el || !el.querySelectorAll) return false;
    if (!root.katex) {
      // Mạng chậm, KaTeX chưa về: vẽ lại khi trang tải xong
      if (typeof document !== 'undefined' && document.readyState !== 'complete') {
        if (!_waiting) {
          _waiting = new Set();
          root.addEventListener('load', function () { const w = _waiting; _waiting = null; w.forEach(function (x) { if (x.isConnected) typeset(x); }); });
        }
        _waiting.add(el);
      }
      return false;
    }
    el.querySelectorAll('.mst-math:not([data-ok])').forEach(function (x) {
      const h = renderMath(x.textContent, x.hasAttribute('data-d'));
      x.setAttribute('data-ok', h === null ? '0' : '1');
      if (h !== null) x.innerHTML = h;
    });
    // Công thức rộng hơn khung chứa: cho cuộn ngang riêng. Đo hết rồi mới đổi để trang không phải dàn lại nhiều lần.
    const wide = Array.prototype.filter.call(el.querySelectorAll('.mst-math:not(.mst-math-block):not(.is-wide)'), function (x) {
      const box = x.closest('td,li,.mst-opt-text,.mst-tf-text,.mst-immini-text,.mst-qcard-stem,.mst-solution-body');
      return box && box.clientWidth > 0 && x.getBoundingClientRect().width > box.clientWidth + 1;
    });
    wide.forEach(function (x) { x.classList.add('is-wide'); });
    return true;
  }

  return { toHtml: toHtml, prepMath: prepMath, ceToTex: ceToTex, renderMath: renderMath, typeset: typeset, MACROS: MACROS };
}));
