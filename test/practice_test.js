// Kiểm thử phần Luyện tập trên kho câu hỏi thật, không cần mạng: node test/practice_test.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const goc = path.join(__dirname, '..');
const doc = (f) => fs.readFileSync(path.join(goc, f), 'utf8');
// Nạp như thẻ <script> trong trình duyệt (không có module), để bắt được lỗi biến toàn cục
const vm = require('vm');
['grading', 'math_renderer', 'chibank_view', 'practice_view'].forEach((f) => vm.runInThisContext(doc('js/' + f + '.js'), { filename: f + '.js' }));
assert.strictEqual(globalThis.GradingSystem, undefined, 'Giống trình duyệt: GradingSystem không nằm trên window');
const MR = globalThis.MathRenderer;
const P = globalThis.PracticeView;

const manifest = JSON.parse(doc('bank/manifest.json'));
const all = [].concat(...manifest.shards.map((s) => {
  const j = JSON.parse(doc('bank/' + s.file));
  return j.questions || j;
}));
const menu = P.buildMenu(manifest);
const chapters = [].concat(...menu.map((g) => [].concat(...g.groups.map((x) => x.chapters))));

// 1. Mục lục: đủ 7 lớp, có bài và dạng, số đếm khớp câu hỏi thật
assert.deepStrictEqual(menu.map((g) => g.num), [12, 11, 10, 9, 8, 7, 6]);
const nodes = menu.slice();
chapters.forEach((c) => { nodes.push(c); c.lessons.forEach((l) => { nodes.push(l, ...l.topics); }); });
assert.strictEqual(new Set(nodes.map((n) => n.key)).size, nodes.length, 'Mã mục không trùng');
nodes.forEach((n) => {
  assert.strictEqual(all.filter((q) => P.matchesKey(q, n.key)).length, n.count, 'Số câu của mục ' + n.key);
  assert.strictEqual(P.findPath(menu, n.key).pop(), n, 'Đường tới mục ' + n.key);
});
const ids = new Set(manifest.shards.map((s) => s.id));
chapters.forEach((c) => c.shardIds.forEach((s) => assert.ok(ids.has(s), 'Có tệp ' + s)));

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

console.log('[OK] Luyện tập: ' + nodes.length + ' mục, ' + all.length + ' câu, chấm được ' + JSON.stringify(count(can)));
