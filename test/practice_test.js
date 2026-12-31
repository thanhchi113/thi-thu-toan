// Kiểm thử phần Luyện tập trên kho câu hỏi thật, không cần mạng: node test/practice_test.js (thêm --bo-qua-hinh khi chưa đổi xong hình)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const goc = path.join(__dirname, '..');
const doc = (f) => fs.readFileSync(path.join(goc, f), 'utf8');
// Nạp như thẻ <script> trong trình duyệt (không có module), để bắt được lỗi biến toàn cục
const vm = require('vm');
['grading', 'latex_engine', 'math_renderer', 'chibank_view', 'practice_view'].forEach((f) => vm.runInThisContext(doc('js/' + f + '.js'), { filename: f + '.js' }));
assert.strictEqual(globalThis.GradingSystem, undefined, 'Giống trình duyệt: GradingSystem không nằm trên window');
const MR = globalThis.MathRenderer;
const P = globalThis.PracticeView;
const Bank = globalThis.ChiBankView;
const E = globalThis.LatexEngine;

// Máy chủ giả: đọc thẳng tệp trong kho, đếm số lần tải
let soLanTai = 0;
globalThis.fetch = async (url) => {
  soLanTai++;
  const p = path.join(goc, url.split('?')[0]);
  return { ok: fs.existsSync(p), status: 404, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
};

(async () => {
const manifest = await Bank.fetchManifest('bank/v2/manifest.json');
const all = [].concat(...await Promise.all(Object.keys(manifest.chapters).map((k) => Bank.loadChapter('bank/v2', manifest, k))));
assert.strictEqual(all.length, manifest.publishedQuestions);
assert.strictEqual(new Set(all.map((q) => q.id)).size, all.length, 'Mã câu không trùng');
const theoId = all.reduce((o, q) => { const k = [q.g, q.s, q.c, q.lv, q.ls, q.tp].join(); o[k] = (o[k] || 0) + 1; return o; }, {});
Object.keys(theoId).forEach((k) => assert.ok(theoId[k] <= (k.endsWith(',_') ? 600 : 400), 'Dạng còn ít được thêm tới 400 câu (câu mới rõ bài, chưa rõ dạng: 600): ' + k));
const doanTruoc = new Map(all.map((q) => [q.id, P.canGrade(q)]));

// 0. Chỉ tải nội dung của câu đang cần
soLanTai = 0;
await Bank.loadBodies(all.slice(0, 10));
assert.strictEqual(soLanTai, 1, 'Mười câu đầu nằm trong một gói');
assert.ok(all.slice(0, 10).every(Bank.isLoaded) && !Bank.isLoaded(all[all.length - 1]));
await Bank.loadBodies(all);
assert.ok(all.every((q) => Bank.isLoaded(q) && q.q && q.sol), 'Câu nào cũng có đề và lời giải');
all.forEach((q) => assert.strictEqual(P.canGrade(q), doanTruoc.get(q.id), 'Mục lục và nội dung cùng nói câu ' + q.id + ' chấm được hay không'));
const coHinh = new Set(process.argv.includes('--bo-qua-hinh') ? [] : all.flatMap((q) => Object.values(q.figs).map((f) => f.url)));
coHinh.forEach((u) => assert.ok(fs.existsSync(path.join(goc, u)), 'Có hình ' + u));

// 1. Mục lục từng môn: đủ lớp, có bài và dạng, số đếm khớp câu hỏi thật, thứ tự theo bảng ID
const dsMon = Bank.subjectsOf(manifest);
assert.strictEqual(dsMon[0].key, 'toan');
['anh', 'li', 'hoa', 'sinh', 'van', 'su', 'dia', 'ktpl', 'tin', 'congnghe'].forEach((k) => assert.ok(dsMon.some((m) => m.key === k && m.count > 1000), 'Có môn ' + k));
assert.strictEqual(dsMon.reduce((n, m) => n + m.count, 0), all.length, 'Cộng các môn bằng tổng số câu');
assert.deepStrictEqual(P.buildMenu(manifest, 'toan').map((g) => g.num), [12, 11, 10, 9, 8, 7, 6]);
const dem = {};
all.forEach((q) => { const c = q.g + q.s + q.c; [q.g + q.s, c, c + '-' + q.ls, c + '-' + q.ls + '-' + q.tp].forEach((k) => { dem[k] = (dem[k] || 0) + 1; }); });
const nodes = [];
dsMon.forEach((m) => {
  const menu = P.buildMenu(manifest, m.key);
  const rieng = [];
  menu.forEach((g) => {
    assert.strictEqual(g.count, all.filter((q) => P.matchesKey(q, g.key)).length, 'Số câu ' + m.label + ' lớp ' + g.num);
    assert.strictEqual(P.findPath(menu, g.key).pop(), g);
    g.groups.forEach((x) => x.chapters.forEach((c) => { rieng.push(c); c.lessons.forEach((l) => { rieng.push(l, ...l.topics); }); }));
  });
  rieng.forEach((n) => {
    assert.ok(n.label && !/^(?:Bài|Dạng) \w$/.test(n.label), 'Mục có tên: ' + n.key);
    assert.strictEqual(dem[n.key], n.count, 'Số câu của mục ' + n.key);
    assert.strictEqual(P.findPath(menu, n.key).pop(), n, 'Đường tới mục ' + n.key);
  });
  assert.strictEqual(menu.reduce((n, g) => n + g.count, 0), m.count, 'Số câu môn ' + m.label);
  nodes.push(...rieng);
});
assert.strictEqual(new Set(nodes.map((n) => n.key)).size, nodes.length, 'Mã mục không trùng');
nodes.filter((n, i) => i % 97 === 0).forEach((n) => assert.strictEqual(all.filter((q) => P.matchesKey(q, n.key)).length, n.count));
const thu = Bank.inOrder({ 0: { o: 9 }, 1: { o: 2 }, A: { o: 10 }, 5: { o: 3 } });
assert.deepStrictEqual(thu, ['1', '5', '0', 'A'], 'Xếp theo số thứ tự của bảng ID, không theo mã');

// 2. Chấm từng câu
const tn = { id: 't', t: 'TN', ch: [{ text: '1' }, { text: '2', ok: true }, { text: '3' }, { text: '4' }] };
assert.ok(P.gradeOne(tn, 'B').ok && !P.gradeOne(tn, 'A').ok && !P.gradeOne(tn, undefined).ok);
const ds = { id: 'd', t: 'DS', ch: [{ ok: true }, { ok: false }, { ok: true }, { ok: false }] };
const tra = [{}, { a: true }, { a: true, b: false }, { a: true, b: false, c: true }, { a: true, b: false, c: true, d: false }];
assert.deepStrictEqual(tra.map((a) => P.gradeOne(ds, a).ratio), [0, 0.1, 0.25, 0.5, 1]);
const tln = { id: 's', t: 'TLN', sa: '$2{,}5$' };
assert.ok(P.gradeOne(tln, '2,5').ok && P.gradeOne(tln, ' 2.5 ').ok && P.gradeOne(tln, '5/2').ok);
assert.ok(!P.gradeOne(tln, '3').ok && !P.gradeOne(tln, '').ok);
assert.ok(!P.canGrade({ t: 'TN', ch: tn.ch.slice(0, 3) }) && !P.canGrade({ t: 'TLN', sa: '' }) && !P.canGrade({ t: 'TL', sa: '3' }));

// 3. Mọi câu trong kho: đáp án đúng phải được chấm đúng
const dung = (c) => Boolean(c.ok || c.isTrue);
const right = (q) => {
  if (q.t === 'TN') return 'ABCD'[q.ch.findIndex(dung)];
  if (q.t === 'DS') return Object.fromEntries(q.ch.map((c, i) => ['abcd'[i], dung(c)]));
  return String(q.sa).replace(/\$|\\,/g, '').replace(/\{,\}/g, ',').trim();
};
const can = all.filter(P.canGrade);
can.forEach((q) => assert.ok(P.gradeOne(q, right(q)).ok, 'Đáp án đúng của ' + q.id));
const count = (l) => l.reduce((o, q) => { o[q.t] = (o[q.t] || 0) + 1; return o; }, {});

// 4. Ra đề và tính điểm
const de = P.pickExam(all.filter((q) => P.matchesKey(q, '2')), { TN: 12, DS: 4, TLN: 6 });
assert.deepStrictEqual(count(de), { TN: 12, DS: 4, TLN: 6 });
assert.strictEqual(new Set(de.map((q) => q.id)).size, 22);
const full = Object.fromEntries(de.map((q) => [q.id, right(q)]));
assert.strictEqual(P.gradeExam(de, full).score, 10);
assert.strictEqual(P.gradeExam(de, {}).score, 0);
const thieu = Object.assign({}, full);
delete thieu[de[0].id];
assert.strictEqual(P.gradeExam(de, thieu).score, 9.75, 'Bỏ một câu trắc nghiệm mất 0,25');
assert.strictEqual(P.pickExam([tn], { TN: 5, DS: 2, TLN: 1 }).length, 1, 'Kho ít câu thì ra đề ít câu');

// 5. Lúc thi, mã trang không lộ đáp án; cách hiện cũ của giáo viên không đổi
de.forEach((q) => {
  const h = MR.renderQuestionCardHtml(q, { interactive: true, hideAnswer: true, footHtml: '', topicLabel: ' ' });
  assert.ok(!/data-mst-ok|data-mst-reveal|mst-solution|is-correct|data-mst-toggle-sol/.test(h), 'Lộ đáp án: ' + q.id);
});
assert.ok(MR.renderQuestionCardHtml(tn, { showSolution: true }).includes('data-mst-ok="1"'));
assert.ok(MR.renderQuestionCardHtml(tn, {}).includes('data-mst-toggle-sol'));

// 6. Phần của học sinh không có chỗ nào tải hay xuất .tex
assert.ok(!/\.tex\b|type="file"|exportQuestionsToTex/.test(doc('js/practice_view.js')));
const app = doc('js/app.js');
assert.ok(!app.includes('mở thử file .tex') && !app.includes('Ngân hàng Chi-Bank</span>'));
const trang = doc('index.html');
assert.ok(trang.indexOf('practice_view.js') > 0 && trang.indexOf('practice_view.js') < trang.indexOf('js/app.js'));
assert.ok(doc('sw.js').includes('practice_view.js'));

// 7. LaTeX: các lệnh và môi trường hay dùng ra đúng dạng, không lộ mã
const H = (t) => MR.preprocessLatexToHtml(t, {});
const chu = (t) => H(t).replace(/<(?:span|div) class="mst-math[^>]*>[^<]*<\/(?:span|div)>/g, '[CT]').replace(/<[^>]+>/g, '');
assert.strictEqual(chu('Giá $2,5$ và \\textbf{đậm $x$}'), 'Giá [CT] và đậm [CT]');
assert.ok(H('$2,5$').includes('2{,}5') && H('$(1;2)$').includes('(1;2)'));
assert.ok(H('$a<b$ và <script>').includes('a&lt;b') && !/<script/.test(H('<script>alert(1)</script> $<script>$')));
assert.ok(H('$\\text{nếu $x>0$}$').split('mst-math').length === 2, 'Dấu $ nằm trong \\text không cắt đôi công thức');
assert.ok(/<table/.test(H('\\begin{tabular}{|c|c|}\\hline $a$ & \\multicolumn{1}{c|}{b} \\\\ \\hline\\end{tabular}')));
const long = H('\\begin{enumerate}[a)]\\item Một\\begin{itemize}\\item hai\\end{itemize}\\item Ba\\end{enumerate}');
assert.ok(long.split('<ul').length === 3 && long.includes('a)') && long.includes('b)') && long.includes('•'), 'Danh sách lồng nhau');
assert.ok(H('\\begin{align*}a&=b\\end{align*}').includes('data-d="1"') && H('\\begin{eqnarray*}a&=&b\\end{eqnarray*}').includes('{rcl}'));
assert.ok(!/\\[a-zA-Z]/.test(chu('\\begin{center}\\lq\\lq a\\rq\\rq \\hfill \\vspace{1cm} \\immini{b}{c} \\onek\\equalk\\end{center} \\begin{itemchoice}\\itemch d\\end{itemchoice}')));
// Hoá học, Tiếng Anh
const ce = (t) => E.ceToTex(t).replace(/\\mathrm\{(\w+)\}/g, '$1');
assert.deepStrictEqual(['H2SO4', 'SO4^2-', 'NH4+', 'CH3-CH=CH2', '2H2O'].map(ce), ['H_{2}SO_{4}', 'SO_{4}^{2-}', 'NH_{4}^{+}', 'CH_{3}{-}CH{=}CH_{2}', '2\\,H_{2}O']);
assert.ok(H('Chất \\ce{H2O} và $\\ce{CO2}$').split('mst-math').length === 3);
assert.ok(H('She \\blank{12} home').includes('(12)') && H('a \\blankline b').includes('mst-blank'));
assert.ok(MR.renderQuestionCardHtml(Object.assign({}, tn, { q: 'x', p: 'Bài đọc' }), {}).includes('mst-passage'));
let dongHo = 0;
all.forEach((q, i) => {
  if (i % 11) return;
  dongHo++;
  const m = /\\[a-zA-Z]{3,}/.exec([q.q, q.sol, q.p || ''].concat(q.ch.map((c) => c.text)).map(chu).join(' '));
  assert.ok(!m, 'Lộ mã lệnh ' + (m && m[0]) + ' ở câu ' + q.id);
});

// 8. Đề giữa kì, cuối kì
const papers = await Bank.loadPapers('bank/v2');
assert.ok(papers.length > 300, 'Có đủ đề');
['toan', 'anh', 'khtn', 'li', 'hoa', 'sinh', 'su', 'dia'].forEach((k) => assert.ok(papers.some((p) => p.mon === k), 'Có đề môn ' + k));
assert.strictEqual(new Set(papers.map((p) => p.id)).size, papers.length);
assert.strictEqual(new Set(papers.map((p) => [p.ten, p.ki, p.lop, p.nam].join('|'))).size, papers.length, 'Tên đề không trùng nhau');
assert.strictEqual(fs.readdirSync(path.join(goc, 'bank/v2/d')).filter((f) => !/^dg-/.test(f)).length, papers.length, 'Không có tệp đề thừa');
const khoCau = new Map(all.map((q) => [q.id, q]));
let cauDe = 0;
for (const p of papers) {
  assert.ok(/^(GK|CK)[12]$/.test(p.ki) && p.lop >= 6 && p.lop <= 12 && p.phut > 0 && papers.mon.some((m) => m.key === p.mon && m.label), 'Thông tin đề ' + p.id);
  const qs = await Bank.loadPaper('bank/v2', p);
  cauDe += qs.length;
  assert.strictEqual(new Set(qs.map((q) => q.id)).size, qs.length, 'Câu trong đề không lặp ' + p.id);
  assert.deepStrictEqual(['TN', 'DS', 'TLN', 'TL'].map((k) => qs.filter((q) => q.t === k).length), p.n, 'Số câu của đề ' + p.id);
  assert.strictEqual(qs.filter(P.canGrade).length, p.cham, 'Số câu máy chấm của đề ' + p.id);
  qs.forEach((q) => {
    assert.ok(q.q && Bank.isLoaded(q));
    const k = khoCau.get(q.id);
    if (k) assert.ok(k.q === q.q && JSON.stringify(k.ch) === JSON.stringify(q.ch), 'Cùng mã câu thì cùng nội dung ' + q.id);
    if (!process.argv.includes('--bo-qua-hinh')) Object.values(q.figs).forEach((f) => { if (!coHinh.has(f.url)) { assert.ok(fs.existsSync(path.join(goc, f.url)), 'Có hình ' + f.url); coHinh.add(f.url); } });
  });
  if (p.cham) {
    const bai = Object.fromEntries(qs.filter(P.canGrade).map((q) => [q.id, right(q)]));
    assert.strictEqual(P.gradeExam(qs, bai).score, 10, 'Làm đúng hết câu máy chấm được thì 10 điểm: đề ' + p.id);
    assert.strictEqual(P.gradeExam(qs, {}).score, 0);
  }
  if (typeof p.id === 'string' || p.id % 7 === 0) qs.forEach((q) => {
    assert.ok(!/data-mst-ok|data-mst-reveal|mst-solution|is-correct/.test(MR.renderQuestionCardHtml(q, { interactive: P.canGrade(q), hideAnswer: true, footHtml: '', topicLabel: ' ' })), 'Lộ đáp án: ' + q.id);
    const m = /\\[a-zA-Z]{3,}/.exec([q.q, q.sol, q.p || ''].concat(q.ch.map((c) => c.text)).map(chu).join(' '));
    assert.ok(!m, 'Lộ mã lệnh ' + (m && m[0]) + ' ở câu ' + q.id);
  });
}
// 8b. Đề đánh giá năng lực: đủ câu từng phần, câu nào cũng chấm được, không lặp giữa các đề cùng kì thi
const dg = await Bank.loadDgnl('bank/v2');
assert.deepStrictEqual(dg.ky.map((k) => k.key), ['HSA', 'VACT', 'TSA']);
assert.strictEqual(fs.readdirSync(path.join(goc, 'bank/v2/d')).filter((f) => /^dg-/.test(f)).length, dg.de.length, 'Không có tệp đề ĐGNL thừa');
const chonMau = (ky) => (ky.chon ? ky.phan.filter((p) => p.nhom && p.k !== ky.chon.rieng).slice(0, ky.chon.so).map((p) => p.k) : []);
for (const ky of dg.ky) {
  const daCo = new Set();
  const des = dg.de.filter((d) => d.ky === ky.key);
  assert.ok(des.length >= 5, 'Đủ đề ' + ky.key);
  const canLam = P.examParts(ky, chonMau(ky)).map((p) => p.k);
  assert.strictEqual(P.examParts(ky, chonMau(ky)).reduce((n, p) => n + p.phut, 0), ky.phut, 'Tổng thời gian ' + ky.key);
  for (const d of des) {
    const qs = await Bank.loadPaper('bank/v2', d);
    assert.deepStrictEqual(d.phan.map((p) => p.k), ky.phan.map((p) => p.k));
    d.phan.forEach((p) => assert.strictEqual(qs.filter((q) => q.ph === p.k).length, p.n, d.id + ' ' + p.k));
    assert.ok(Math.abs(qs.filter((q) => canLam.includes(q.ph)).length - ky.cau) <= 1, 'Tổng số câu ' + d.id); // HSA chọn 3 môn khoa học: 17 câu mỗi môn
    qs.forEach((q) => {
      assert.ok(P.canGrade(q) && q.sol, 'Chấm được, có lời giải ' + d.id + ' ' + q.id);
      assert.ok(!daCo.has(q.id), 'Câu lặp ' + q.id); daCo.add(q.id);
      if (!process.argv.includes('--bo-qua-hinh')) Object.values(q.figs).forEach((f) => { if (!coHinh.has(f.url)) { assert.ok(fs.existsSync(path.join(goc, f.url)), 'Có hình ' + f.url); coHinh.add(f.url); } });
      assert.ok(!/data-mst-ok|data-mst-reveal|mst-solution|is-correct/.test(MR.renderQuestionCardHtml(q, { interactive: true, hideAnswer: true, footHtml: '', topicLabel: ' ' })), 'Lộ đáp án: ' + q.id);
      const m = /\\[a-zA-Z]{3,}/.exec([q.q, q.sol, q.p || ''].concat(q.ch.map((c) => c.text)).map(chu).join(' '));
      assert.ok(!m, 'Lộ mã lệnh ' + (m && m[0]) + ' ở câu ' + q.id);
    });
    const kq = P.gradeParts(qs, Object.fromEntries(qs.map((q) => [q.id, right(q)])));
    assert.ok(kq.ok === qs.length && kq.n === qs.length && P.gradeParts(qs, {}).ok === 0);
  }
}
const hsa = dg.ky[0];
assert.deepStrictEqual(P.toggleElective(hsa, ['li', 'hoa', 'sinh'], 'su'), ['hoa', 'sinh', 'su']);
assert.deepStrictEqual(P.toggleElective(hsa, ['li', 'hoa', 'sinh'], 'anh'), ['anh']);
assert.deepStrictEqual(P.toggleElective(hsa, ['anh'], 'li'), ['li']);
assert.strictEqual(P.examParts(hsa, ['li']), null);
assert.deepStrictEqual(P.examParts(hsa, ['anh']).map((p) => p.k), ['toan', 'van', 'anh']);
const loc = (f) => P.filterPapers(papers, f).length;
assert.strictEqual(['GK1', 'CK1', 'GK2', 'CK2'].reduce((n, ki) => n + loc({ mon: 'toan', lop: 12, ki }), 0), loc({ mon: 'toan', lop: 12 }));
assert.ok(loc({ mon: 'toan', text: 'ha noi cuoi' }) > 0 && loc({ text: 'khong co truong nay' }) === 0, 'Tìm không cần dấu');
// Năm học, sắp xếp
const nam = Array.from(new Set(papers.map((p) => p.nam || '-')));
assert.strictEqual(nam.reduce((n, y) => n + loc({ nam: y }), 0), papers.length, 'Mỗi đề thuộc đúng một nhóm năm');
const moi = P.sortPapers(papers, 'moi'), cu = P.sortPapers(papers, 'cu');
const coNam = (l) => l.filter((p) => p.nam).map((p) => p.nam);
assert.ok(moi.length === papers.length && moi[0].nam > cu[0].nam);
assert.deepStrictEqual(coNam(moi), coNam(papers).sort().reverse());
assert.deepStrictEqual(coNam(cu), coNam(papers).sort());
[moi, cu].forEach((l) => assert.ok(l.slice(coNam(l).length).every((p) => !p.nam), 'Đề không rõ năm đứng sau'));
assert.notStrictEqual(String(P.sortPapers(papers, 'chua', { [moi[0].id]: 5 })[0].id), String(moi[0].id));
assert.strictEqual(P.cohort('2026-2027', 12), 'khóa 2K9');
assert.ok(all.every((q) => q.y === 0 || (q.y >= 10 && q.y <= 40)) && all.filter((q) => q.y).length > 10000, 'Câu hỏi có năm học');
const xep = P.sortQuestions(all.slice(0, 5000), 'moi').map((q) => q.y);
assert.ok(xep.every((y, i) => !i || xep[i - 1] >= y), 'Câu năm mới đứng trước, câu không rõ năm đứng sau');
const kho = P.sortQuestions(all.slice(0, 5000), 'de').map((q) => 'NHVC'.indexOf(q.lv));
assert.ok(kho.every((v, i) => !i || kho[i - 1] <= v));
console.log('[OK] Đề giữa kì, cuối kì: ' + papers.length + ' đề, ' + cauDe + ' lượt câu');

console.log('[OK] Luyện tập: ' + nodes.length + ' mục, ' + all.length + ' câu, chấm được ' + JSON.stringify(count(can)) + ', ' + coHinh.size + ' hình, đọc thử ' + dongHo + ' câu');
})().catch((e) => { console.error(e); process.exit(1); });
