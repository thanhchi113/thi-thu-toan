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
assert.ok(Math.max(...Object.values(theoId)) <= 200, 'Mỗi ID tối đa 200 câu');
const doanTruoc = new Map(all.map((q) => [q.id, P.canGrade(q)]));

// 0. Chỉ tải nội dung của câu đang cần
soLanTai = 0;
await Bank.loadBodies(all.slice(0, 10));
assert.strictEqual(soLanTai, 1, 'Mười câu đầu nằm trong một gói');
assert.ok(all.slice(0, 10).every(Bank.isLoaded) && !Bank.isLoaded(all[all.length - 1]));
await Bank.loadBodies(all);
assert.ok(all.every((q) => Bank.isLoaded(q) && q.q && q.sol), 'Câu nào cũng có đề và lời giải');
all.forEach((q) => assert.strictEqual(P.canGrade(q), doanTruoc.get(q.id), 'Mục lục và nội dung cùng nói câu ' + q.id + ' chấm được hay không'));
const coHinh = new Set(process.argv.includes('--bo-qua-hinh') ? [] : [].concat(...all.map((q) => Object.values(q.figs).map((f) => f.url))));
coHinh.forEach((u) => assert.ok(fs.existsSync(path.join(goc, u)), 'Có hình ' + u));
const menu = P.buildMenu(manifest);
const chapters = [].concat(...menu.map((g) => [].concat(...g.groups.map((x) => x.chapters))));

// 1. Mục lục: đủ 7 lớp, có bài và dạng, số đếm khớp câu hỏi thật
assert.deepStrictEqual(menu.map((g) => g.num), [12, 11, 10, 9, 8, 7, 6]);
const nodes = menu.slice();
chapters.forEach((c) => { nodes.push(c); c.lessons.forEach((l) => { nodes.push(l, ...l.topics); }); });
assert.strictEqual(new Set(nodes.map((n) => n.key)).size, nodes.length, 'Mã mục không trùng');
const dem = {};
all.forEach((q) => { const c = q.g + q.s + q.c; [q.g, c, c + '-' + q.ls, c + '-' + q.ls + '-' + q.tp].forEach((k) => { dem[k] = (dem[k] || 0) + 1; }); });
nodes.forEach((n) => {
  assert.strictEqual(dem[n.key], n.count, 'Số câu của mục ' + n.key);
  assert.strictEqual(P.findPath(menu, n.key).pop(), n, 'Đường tới mục ' + n.key);
});
nodes.filter((n, i) => i % 97 === 0).forEach((n) => assert.strictEqual(all.filter((q) => P.matchesKey(q, n.key)).length, n.count));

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
  return String(q.sa).replace(/\$/g, '').replace('{,}', ',').trim();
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
let dongHo = 0;
all.forEach((q, i) => {
  if (i % 11) return;
  dongHo++;
  const m = /\\[a-zA-Z]{3,}/.exec([q.q, q.sol].concat(q.ch.map((c) => c.text)).map(chu).join(' '));
  assert.ok(!m, 'Lộ mã lệnh ' + (m && m[0]) + ' ở câu ' + q.id);
});

console.log('[OK] Luyện tập: ' + nodes.length + ' mục, ' + all.length + ' câu, chấm được ' + JSON.stringify(count(can)) + ', ' + coHinh.size + ' hình, đọc thử ' + dongHo + ' câu');
})().catch((e) => { console.error(e); process.exit(1); });
