/**
 * Bài thử cho js/kt_api.js và phần không cần DOM của js/kt_accounts.js, chạy qua máy chủ giả (không gọi mạng thật).
 * Chạy: node test/kt_api_test.js   (thoát mã khác 0 khi có phép thử sai)
 * Mọi tên, mã, số điện thoại, mật khẩu trong tệp này đều là dữ liệu bịa.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { taoMayChuGia } = require('./may_chu_gia.js');
const { helpers } = require('../js/kt_accounts.js');

const KT_FILE = require.resolve('../js/kt_api.js');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const T0 = '2026-01-01T00:00:00.000Z';

globalThis.fetch = () => { throw new Error('Bài thử không được gọi mạng thật'); };

// ============================================================================
// KHUNG THỬ
// ============================================================================
let passed = 0;
const failures = [];

function check(name, cond) {
  if (cond) {
    passed += 1;
    return;
  }
  failures.push(name);
  console.log(`  SAI: ${name}`);
}

function equal(name, got, want) {
  const a = JSON.stringify(got);
  const b = JSON.stringify(want);
  check(a === b ? name : `${name} (nhận ${a}, cần ${b})`, a === b);
}

async function section(name, fn) {
  const before = passed + failures.length;
  const bad = failures.length;
  try {
    await fn();
  } catch (err) {
    check(`${name}: ném lỗi ${err && err.stack}`, false);
  }
  const total = passed + failures.length - before;
  console.log(`${failures.length === bad ? 'ĐÚNG' : 'SAI '} ${name}: ${total - (failures.length - bad)}/${total}`);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function useStorage(value) {
  Object.defineProperty(globalThis, 'localStorage', { value, configurable: true, writable: true });
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); }
  };
}

const stored = () => JSON.parse(localStorage.getItem('thpt_session'));

// Mỗi lần gọi là một tab mới: nạp lại kt_api.js, dùng chung localStorage đang đặt
function openTab(mc, extra) {
  delete require.cache[KT_FILE];
  const KT = require(KT_FILE);
  KT.configure({ url: 'https://may-chu.test/', key: 'khoa-thu', fetchImpl: mc.fetch, ...extra });
  const expired = [];
  KT.onExpired((role) => expired.push(role));
  return { KT, expired };
}

// ============================================================================
// DỮ LIỆU BỊA
// ============================================================================
const GV = ['admin', 'GVTHU', 'gv-thu-2468'];
const HS1 = ['student', 'HS901', 'thu901xyz'];
const HS2 = ['student', 'HS902', 'thu902xyz'];

function seed(extra) {
  return {
    admins: [{ id: 'ADM-1', username: 'GVTHU', password: GV[2], fullName: 'Giáo Viên Thử', email: 'gv@vi-du.test' }],
    students: [
      {
        studentId: 'HS901', password: HS1[2], fullName: 'Nguyễn Thử Một', nickname: 'Một', grade: 12, className: '12A1',
        phone: '0900000901', parentName: 'Phụ Huynh Thử', notes: 'ghi chú riêng', status: 'active', allowedHomeworks: ['BT-GIAO'],
        redemptions: [{ id: 'RDM-1', rewardId: 'R1', rewardTitle: 'Bút', cost: 10, status: 'fulfilled', createdAt: T0, updatedAt: T0 }],
        updatedAt: T0
      },
      { studentId: 'HS902', password: HS2[2], fullName: 'Trần Thử Hai', grade: 12, className: ' 12a1 ', status: 'active', updatedAt: T0 },
      { studentId: 'HS903', password: '123456', fullName: 'Lê Thử Ba', grade: 12, className: '12B', status: 'active', updatedAt: T0 },
      { studentId: 'HS904', password: 'thu904xyz', fullName: 'Phạm Thử Bốn', grade: 11, className: '11A', status: 'active', updatedAt: T0 },
      { studentId: 'HS905', password: 'thu905xyz', fullName: 'Hoàng Thử Năm', grade: 11, className: '11A', status: 'locked', updatedAt: T0 },
      { studentId: 'HS906', fullName: 'Vũ Thử Sáu', grade: '', className: 'Lớp 9 chuyên', status: 'active', updatedAt: T0 }
    ],
    exams: [
      { id: 'DE-CHUNG', is_active: true, allowed_all: true, access_type: 'all', allowed_students: [], solution_pdf_url: 'a.pdf', solution_pdf_name: 'a.pdf' },
      { id: 'DE-LOP', is_active: true, access_type: 'class', allowed_classes: ['12a1'], solution_pdf_url: 'b.pdf', solution_pdf_name: 'b.pdf', allow_view_answers: false },
      { id: 'DE-KHOI11', is_active: true, access_type: 'grade', allowed_grades: [11] },
      { id: 'DE-RIENG', is_active: true, access_type: 'selected', allowed_students: ['HS902', 'HS901'] },
      { id: 'DE-DONG', is_active: false, allowed_all: true, access_type: 'all' },
      { id: 'DE-CU', is_active: false, access_type: 'selected', allowed_students: ['HS902'] }
    ],
    homeworks: [
      { id: 'TL-12', grade: 12, itemKind: 'document', accessType: 'grade', allowedAll: true, allowedGrades: [12], solutionPdfUrl: 'c.pdf', part1: [{ id: 1 }], pdfVariants: [{ key: 'hs', url: 'd.pdf' }, { key: 'gv', url: 'e.pdf', isAnswerPdf: true }] },
      { id: 'TL-10', grade: 10, itemKind: 'document', accessType: 'grade' },
      { id: 'BT-LOP', grade: 12, itemKind: 'homework', accessType: 'class', allowedClasses: ['12A1'], allowedStudents: ['HS902'], allowViewSolution: false, solutionPdfUrl: 'g.pdf', solutionFileName: 'g.pdf', pdfVariants: [{ key: 'gv', isAnswerPdf: true }] },
      { id: 'BT-GIAO', grade: 9, hwMode: 'photo', accessType: 'selected' },
      { id: 'BT-KHAC', grade: 12, itemKind: 'homework', accessType: 'selected', allowedStudents: ['HS904'] },
      { id: 'TL-DONG', grade: 12, itemKind: 'document', accessType: 'all', isActive: false }
    ],
    submissions: [
      { id: 'SUB-1-HS901', examId: 'DE-CU', studentId: 'HS901', submittedAt: T0, updatedAt: T0, answers: {}, scoreResult: { totalScore: 7 } },
      { id: 'SUB-1-HS902', examId: 'DE-CHUNG', studentId: 'HS902', submittedAt: '2026-01-02T00:00:00.000Z', answers: {}, scoreResult: { totalScore: 5, maxTotal: 10, percentage: 50 } },
      { id: 'SUB-2-HS902', examId: 'DE-CHUNG', studentId: 'HS902', submittedAt: '2026-01-03T00:00:00.000Z', answers: {}, scoreResult: { totalScore: 9, maxTotal: 10, percentage: 90, part1: {} } },
      { id: 'SUB-1-HS904', examId: 'DE-CHUNG', studentId: 'HS904', submittedAt: T0, answers: {}, scoreResult: { totalScore: 4 } }
    ],
    settings: { curriculumGradeAccess: { 12: { grade: 12, allowPublic: true, allowedStudents: ['HS901', 'HS904'], allowedClasses: ['11A'] } } },
    ...extra
  };
}

const submission = (id, sid, extra) => ({ id, examId: 'DE-CHUNG', studentId: sid, submittedAt: '2026-02-01T00:00:00.000Z', answers: { part1: { 1: 'A' } }, scoreResult: { totalScore: 8 }, ...extra });
const ids = (rows) => rows.map((r) => r.id || r.studentId);
const withoutKey = (value, key) => !JSON.stringify(value).includes(`"${key}"`);

// ============================================================================
// KT: PHIÊN ĐĂNG NHẬP
// ============================================================================
async function testSession() {
  await section('Đăng nhập, đăng xuất', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT, expired } = openTab(mc);
    equal('chưa đăng nhập thì không có phiên', KT.session(), null);
    equal('chưa đăng nhập mà gọi thì nhận session', await KT.pull(), { ok: false, error: 'session' });
    equal('chưa đăng nhập thì không báo hết phiên', expired, []);
    equal('chưa đăng nhập thì không gọi máy chủ', mc.nhatKy, []);

    const r = await KT.login('student', '  hs901 ', HS1[2]);
    check('đăng nhập đúng, mã không phân biệt hoa thường và khoảng trắng', r.ok && r.user.studentId === 'HS901');
    check('token 64 ký tự hex', /^[0-9a-f]{64}$/.test(r.token));
    equal('phiên lưu đúng bốn trường', stored(), { token: r.token, role: 'student', id: 'HS901', expiresAt: r.expiresAt });
    equal('session() trả đúng phiên đã lưu', KT.session(), stored());
    check('máy chủ chỉ giữ bản băm của token', !Array.from(mc.db.sessions.keys()).includes(r.token));
    KT.session().token = 'sua-bay';
    equal('sửa kết quả session() không ảnh hưởng phiên thật', KT.session().token, r.token);

    const wrong = await KT.login('student', 'HS901', 'sai-mat-khau');
    const nobody = await KT.login('student', 'HS999', 'sai-mat-khau');
    equal('sai mật khẩu', wrong, { ok: false, error: 'wrong' });
    equal('tài khoản không có trả lời giống hệt sai mật khẩu', nobody, wrong);
    equal('đăng nhập hỏng không làm mất phiên đang có', KT.session().token, r.token);
    equal('tài khoản bị khóa', (await KT.login('student', 'HS905', 'thu905xyz')).error, 'inactive');
    equal('tài khoản bị khóa mà sai mật khẩu thì không lộ là bị khóa', (await KT.login('student', 'HS905', 'sai')).error, 'wrong');
    check('mật khẩu yếu thì mustChange', (await KT.login('student', 'HS903', '123456')).mustChange === true);

    const token = KT.session().token;
    equal('đăng xuất', await KT.logout(), { ok: true });
    check('đăng xuất xoá phiên trên máy lẫn máy chủ', !KT.session() && !localStorage.getItem('thpt_session') && mc.goi('kt_pull', { p_token: token }).error === 'session');
    await KT.login(...GV);
    mc.matMang(true);
    equal('mất mạng vẫn đăng xuất được trên máy', [(await KT.logout()).error, KT.session()], ['network', null]);
    equal('đăng xuất không tính là hết phiên', expired, []);
    equal('đăng xuất khi chưa đăng nhập', await KT.logout(), { ok: true });
  });

  await section('Không dùng được localStorage', async () => {
    const mc = taoMayChuGia(seed());
    delete globalThis.localStorage;
    let tab = openTab(mc);
    await tab.KT.login(...HS1);
    check('không có localStorage: phiên nằm trong RAM', tab.KT.session().id === 'HS901' && (await tab.KT.pull()).ok);
    tab.KT.clearSession();
    equal('clearSession xoá phiên trong RAM', tab.KT.session(), null);

    Object.defineProperty(globalThis, 'localStorage', { get() { throw new Error('bị chặn'); }, configurable: true });
    tab = openTab(mc);
    await tab.KT.login(...HS1);
    check('trình duyệt chặn localStorage', tab.KT.session().id === 'HS901' && (await tab.KT.pull()).ok);

    const full = memoryStorage();
    full.setItem('thpt_session', JSON.stringify({ token: 'cu', role: 'student', id: 'HS902', expiresAt: Date.now() + DAY }));
    full.setItem = () => { throw new Error('QuotaExceededError'); };
    useStorage(full);
    tab = openTab(mc);
    await tab.KT.login(...HS1);
    equal('bộ nhớ đầy: dùng phiên mới trong RAM', tab.KT.session().id, 'HS901');
    equal('bộ nhớ đầy: không để sót phiên cũ của người khác', full.getItem('thpt_session'), null);

    useStorage(memoryStorage());
    localStorage.setItem('thpt_session', '{hỏng');
    equal('phiên lưu bị hỏng coi như không có', openTab(mc).KT.session(), null);
  });

  await section('Hết hạn phiên', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT, expired } = openTab(mc);
    localStorage.setItem('thpt_session', JSON.stringify({ token: 'x', role: 'student', id: 'HS901', expiresAt: Date.now() - 1 }));
    equal('phiên quá expiresAt coi như không có', KT.session(), null);
    equal('gọi bằng phiên quá hạn', (await KT.pull()).error, 'session');
    equal('gọi lần hai', (await KT.pull()).error, 'session');
    equal('báo hết phiên đúng một lần, không gọi máy chủ', [expired, mc.nhatKy.length], [['student'], 0]);

    await KT.login(...HS1);
    mc.hetPhien('HS901');
    const all = await Promise.all([KT.pull(), KT.pull({ stateOnly: true }), KT.submit(submission('SUB-9', 'HS901')), KT.studentUpdate({ nickname: 'A' })]);
    equal('mọi lượt gọi song song đều nhận session', all.map((r) => r.error), ['session', 'session', 'session', 'session']);
    equal('bốn lượt bị từ chối cùng lúc chỉ báo một lần', expired, ['student', 'student']);
    equal('phiên bị xoá khỏi máy', localStorage.getItem('thpt_session'), null);

    const off = KT.onExpired(() => { throw new Error('hàm nghe bị lỗi'); });
    await KT.login(...GV);
    mc.hetPhien();
    equal('hàm nghe ném lỗi không làm hỏng lượt gọi', (await KT.pushState({})).error, 'session');
    equal('phiên khác hết hạn thì báo lại, kèm đúng vai trò', expired, ['student', 'student', 'admin']);
    off();
  });

  await section('Thay phiên trong lúc chờ, nhiều tab', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const a = openTab(mc);
    await a.KT.login(...HS1);
    mc.hetPhien('HS901');
    mc.lamCham(40);
    const late = a.KT.studentUpdate({ nickname: 'A' });
    mc.lamCham(0);
    const fresh = await a.KT.login(...HS1);
    equal('phiên cũ bị từ chối', (await late).error, 'session');
    equal('phiên mới đăng nhập trong lúc chờ được giữ nguyên, không báo hết hạn', [a.KT.session().token, a.expired], [fresh.token, []]);

    mc.lamCham(40);
    const pulling = a.KT.pull();
    mc.lamCham(0);
    await a.KT.login(...HS2);
    equal('đổi tài khoản lúc đang kéo: nhận dữ liệu của người mới', (await pulling).me.studentId, 'HS902');

    mc.lamCham(40);
    const leaving = a.KT.pull();
    mc.lamCham(0);
    await a.KT.logout();
    equal('đăng xuất lúc đang kéo: không trả dữ liệu người vừa rời máy', await leaving, { ok: false, error: 'session' });

    for (const [name, leave] of [['đổi tài khoản', () => a.KT.login(...HS2)], ['đăng xuất', () => a.KT.logout()]]) {
      await a.KT.login(...HS1);
      mc.lamCham(40);
      const saving = a.KT.studentUpdate({ nickname: 'Biệt danh' });
      mc.lamCham(0);
      await leave();
      equal(`${name} lúc đang lưu hồ sơ: không trả hồ sơ của người trước`, await saving, { ok: false, error: 'session' });
    }

    await a.KT.login(...HS1);
    const b = openTab(mc);
    check('tab mới dùng lại phiên đã lưu', (await b.KT.pull()).me.studentId === 'HS901');
    const again = await b.KT.login(...HS1);
    check('tab kia đăng nhập lại cùng tài khoản: tab này dùng luôn phiên mới', (await a.KT.pull({ force: true })).ok && a.KT.session().token === again.token);

    await b.KT.login(...GV);
    a.expired.length = 0;
    equal('tab kia đổi sang tài khoản khác: tab này không mượn tài khoản đó', (await a.KT.pull()).error, 'session');
    equal('tab này được báo hết phiên với vai trò cũ', a.expired, ['student']);
    check('phiên của tab kia còn nguyên', b.KT.session().role === 'admin' && (await b.KT.pull()).role === 'admin' && !b.expired.length);
  });

  await section('Hai học sinh, hai tab trên cùng máy', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const a = openTab(mc);
    await a.KT.login(...HS1);
    await a.KT.pull();
    const b = openTab(mc);
    await b.KT.login(...HS2);
    const calls = mc.nhatKy.length;
    const tries = [await a.KT.pull(), await a.KT.pull(), await a.KT.pull({ stateOnly: true, force: true }), await a.KT.studentUpdate({ nickname: 'của em kia' }), await a.KT.submit(submission('SUB-T', 'HS901')), await a.KT.changePassword('x', 'y')];
    equal('tab cũ gọi bao nhiêu lần cũng không mượn phiên của em kia', tries.map((r) => r.error), Array(6).fill('session'));
    equal('không gọi máy chủ, chỉ báo hết phiên một lần', [mc.nhatKy.length - calls, a.expired], [0, ['student']]);
    equal('tab cũ coi như chưa đăng nhập', a.KT.session(), null);
    await a.KT.logout();
    a.KT.clearSession();
    check('đăng xuất hay dọn phiên ở tab cũ không đẩy em kia ra', b.KT.session().id === 'HS902' && (await b.KT.pull()).me.studentId === 'HS902' && !b.expired.length);

    const c = openTab(mc);
    equal('mở lại trang thì nhận phiên đang lưu', [c.KT.session().id, (await c.KT.pull()).me.studentId], ['HS902', 'HS902']);
    await b.KT.login(...HS1);
    equal('đúng em đó đăng nhập lại ở tab kia thì tab cũ dùng tiếp được', (await a.KT.pull()).me.studentId, 'HS901');
    await a.KT.login(...HS2);
    equal('đăng nhập ngay tại tab thì đổi người bình thường', (await a.KT.pull()).me.studentId, 'HS902');

    // Trang vừa mở mới chỉ đọc session() để hiện tên, chưa gọi máy chủ, thì tab khác đã đổi người
    const d = openTab(mc);
    const shown = d.KT.session().id;
    await b.KT.login(...HS1);
    equal('trang đã hiện tên một em thì không nhận dữ liệu của em khác', [shown, (await d.KT.pull()).error, d.expired], ['HS902', 'session', ['student']]);
  });
}

// ============================================================================
// KT: GỌI MÁY CHỦ
// ============================================================================
async function testCalls() {
  await section('Lỗi mạng và HTTP', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT, expired } = openTab(mc);
    await KT.login(...HS1);
    const reply = (body, status) => async () => new Response(body, { status: status || 200 });
    const pullWith = (fetchImpl, extra) => {
      KT.configure({ fetchImpl, ...extra });
      return KT.pull({ force: true });
    };

    mc.matMang(true);
    equal('mất mạng', await KT.pull(), { ok: false, error: 'network', status: 0 });
    mc.matMang(false);
    mc.loiHttp(503);
    equal('HTTP 503', await KT.pull(), { ok: false, error: 'network', status: 503 });
    equal('trang chặn Wi-Fi trả HTML', await pullWith(reply('<html>dang nhap wifi</html>')), { ok: false, error: 'network', status: 200 });
    equal('JSON không đúng dạng', await pullWith(reply('{"loi":1}')), { ok: false, error: 'network', status: 200 });
    equal('thân rỗng', await pullWith(reply('')), { ok: false, error: 'network', status: 200 });
    equal('fetch ném lỗi ngay', await pullWith(() => { throw new Error('hỏng'); }), { ok: false, error: 'network', status: 0 });
    equal('fetch trả undefined', await pullWith(async () => undefined), { ok: false, error: 'network', status: 0 });

    const loop = {};
    loop.self = loop;
    KT.configure({ fetchImpl: mc.fetch });
    equal('dữ liệu không đổi được sang JSON', (await KT.studentUpdate(loop)).error, 'invalid');
    KT.configure({ url: '' });
    equal('chưa cấu hình địa chỉ', (await KT.publicInfo()).error, 'network');
    check('lỗi mạng không làm mất phiên', KT.session().id === 'HS901' && !expired.length);

    KT.configure({ url: 'https://may-chu.test', timeoutMs: 40 });
    let aborted = false;
    const hang = (_, { signal }) => new Promise((_ok, reject) => {
      signal.addEventListener('abort', () => { aborted = true; reject(new Error('abort')); });
    });
    equal('quá giờ', await pullWith(hang), { ok: false, error: 'network', status: 0, timeout: true });
    check('quá giờ thì huỷ kết nối', aborted);

    // Thân về từng đoạn: tổng thời gian dài hơn hạn nhưng không lúc nào đứng im
    const chunks = (gap) => async () => new Response(new ReadableStream({
      async start(c) {
        for (const part of ['{"ok":true,', '"same":', 'true,', '"version":', '"v"', '}']) {
          await sleep(gap);
          try { c.enqueue(new TextEncoder().encode(part)); } catch (_) { return; }
        }
        c.close();
      }
    }));
    check('dữ liệu lớn đang về đều thì không bị ngắt', (await pullWith(chunks(20))).ok);
    check('dữ liệu đứng giữa chừng thì tính là quá giờ', (await pullWith(chunks(150))).timeout === true);

    KT.configure({ fetchImpl: mc.fetch, bigTimeoutMs: 2000 });
    mc.lamCham(120);
    check('nộp bài được chờ lâu hơn', (await KT.submit(submission('SUB-CHAM', 'HS901'))).ok);
    check('hàm thường thì không', (await KT.studentUpdate({ nickname: 'B' })).timeout === true);
  });

  await section('Địa chỉ và tham số gửi đi', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT } = openTab(mc);
    const seen = [];
    KT.configure({ fetchImpl: (url, init) => { seen.push({ url, init }); return mc.fetch(url, init); } });
    await KT.login(...GV);
    const { url, init } = seen[0];
    equal('địa chỉ', url, 'https://may-chu.test/rest/v1/rpc/kt_login');
    equal('phương thức và header', [init.method, init.headers.apikey, init.headers.Authorization, init.headers['Content-Type']], ['POST', 'khoa-thu', 'Bearer khoa-thu', 'application/json']);
    equal('thân là các tham số có tên', JSON.parse(init.body), { p_role: GV[0], p_id: GV[1], p_pass: GV[2] });

    // Máy chủ giả trả 404 khi sai tên hàm hay tên tham số, nên chạy hết một lượt là đủ biết khớp hợp đồng
    const results = [
      await KT.publicInfo(),
      await KT.pull(),
      await KT.submit(submission('SUB-GV', 'HS901')),
      await KT.studentUpdate({ studentId: 'HS901', nickname: 'Mới' }),
      await KT.deleteStudentUpdate('HS901'),
      await KT.setPasswords([{ role: 'student', id: 'HS906', password: 'moi906xyz' }]),
      await KT.uploadTicket(['de_thi_1.pdf']),
      await KT.pushState({ ...mc.db.state, updatedAt: 5 }),
      await KT.changePassword(GV[2], 'gv-moi-1357'),
      await KT.logout()
    ];
    equal('mọi hàm gọi đúng tên và đúng tham số', results.map((r) => r.ok), results.map(() => true));
    const { status } = await mc.fetch('https://may-chu.test/rest/v1/khao_thi_state?id=eq.main', { headers: { apikey: 'k' } });
    equal('đọc thẳng bảng bị chặn và được ghi lại', [status, mc.docThang], [401, [{ method: 'GET', url: '/rest/v1/khao_thi_state?id=eq.main' }]]);
  });

  await section('Kéo dữ liệu', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT } = openTab(mc);
    await KT.login(...GV);
    const count = () => mc.nhatKy.filter((x) => x.ham === 'kt_pull').length;

    const [x, y] = await Promise.all([KT.pull(), KT.pull()]);
    check('hai lời gọi giống nhau đang chạy gộp thành một', count() === 1 && x === y && x.submissions.length === 4);
    equal('không có gì mới', await KT.pull(), { ok: true, same: true, version: x.version });
    const state = await KT.pull({ stateOnly: true });
    check('stateOnly nhớ version riêng, không có submissions', state.students.length === 6 && !('submissions' in state));
    check('stateOnly lần hai', (await KT.pull({ stateOnly: true })).same === true);
    check('force thì lấy lại toàn bộ', (await KT.pull({ force: true })).students.length === 6);
    const before = count();
    await Promise.all([KT.pull(), KT.pull({ stateOnly: true })]);
    equal('khác kiểu thì không gộp', count() - before, 2);

    mc.goi('kt_submit', { p_token: mc.goi('kt_login', { p_role: HS2[0], p_id: HS2[1], p_pass: HS2[2] }).token, p_submission: submission('SUB-X', 'HS902') });
    await KT.submit(submission('SUB-Y', 'HS901'));
    const after = await KT.pull();
    check('sau khi nộp bài vẫn kéo được bài của người khác vừa nộp', !after.same && ['SUB-X', 'SUB-Y'].every((id) => ids(after.submissions).includes(id)));

    await KT.login(...GV);
    check('đổi phiên thì quên version cũ', !(await KT.pull()).same);

    const old = KT.session().expiresAt;
    mc.tuaGio(2 * DAY);
    await KT.pull({ force: true });
    check('máy chủ gia hạn thì phiên trên máy gia hạn theo', KT.session().expiresAt >= old + 2 * DAY - MINUTE && stored().expiresAt === KT.session().expiresAt);

    // Đồng hồ máy học sinh chạy nhanh hơn máy chủ 40 ngày
    const slow = taoMayChuGia(seed({ now: () => Date.now() - 40 * DAY }));
    const tab = openTab(slow);
    await tab.KT.login(...HS1);
    check('đồng hồ máy sai vẫn dùng được phiên', Boolean(tab.KT.session()) && (await tab.KT.pull()).ok && Boolean(tab.KT.session()));
  });

  await section('Nộp bài', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT, expired } = openTab(mc);
    await KT.login(...HS1);
    const r = await KT.submit(submission('SUB-A', 'HS901'));
    check('nộp được', r.ok && r.id === 'SUB-A' && r.version);
    const calls = mc.nhatKy.length;
    equal('bài của em khác phải đợi đúng em đó đăng nhập', await KT.submit(submission('SUB-B', 'HS902')), { ok: false, error: 'session', reason: 'other_student' });
    equal('hồ sơ của em khác cũng vậy', await KT.studentUpdate({ studentId: 'HS902', nickname: 'nhầm' }), { ok: false, error: 'session', reason: 'other_student' });
    check('giữ nguyên phiên, không gọi máy chủ', KT.session() && !expired.length && mc.nhatKy.length === calls);
    equal('bài quá 12 MB', (await KT.submit(submission('SUB-C', 'HS901', { photoImages: ['x'.repeat(12.1 * 1024 * 1024)] }))).error, 'toolarge');
    mc.matMang('traLoi');
    equal('mất câu trả lời', (await KT.submit(submission('SUB-D', 'HS901'))).error, 'network');
    mc.matMang(false);
    check('gửi lại cùng id không tạo bài thứ hai', (await KT.submit(submission('SUB-D', 'HS901'))).ok && Array.from(mc.db.submissions.keys()).filter((id) => id === 'SUB-D').length === 1);
  });

  await section('Mật khẩu và phiếu tải tệp', async () => {
    useStorage(memoryStorage());
    const many = Array.from({ length: 45 }, (_, i) => ({ studentId: `HS${800 + i}`, fullName: `Em Thử ${i}`, grade: 12, className: '12C', status: 'active' }));
    const mc = taoMayChuGia(seed({ students: many }));
    const { KT, expired } = openTab(mc);
    await KT.login(...GV);
    const items = many.map((s, i) => ({ role: 'student', id: s.studentId, password: i === 3 ? 'ngan' : (i === 30 ? '123456' : `thu${800 + i}xyz`) }));
    const calls = () => mc.nhatKy.filter((x) => x.ham === 'kt_set_passwords').length;

    const r = await KT.setPasswords(items);
    equal('chia lô 20 và gộp kết quả', [r.ok, r.done, calls()], [true, 43, 3]);
    equal('mục hỏng nêu rõ lý do', r.failed, [{ role: 'student', id: 'HS803', reason: 'short' }, { role: 'student', id: 'HS830', reason: 'weak' }]);
    equal('danh sách rỗng', await KT.setPasswords([]), { ok: true, done: 0, failed: [] });

    mc.loiHttp(500);
    const once = await KT.setPasswords(items.slice(0, 3).concat(items.slice(4, 30)));
    equal('hỏng một lô vẫn làm lô sau', [once.ok, once.error, once.done, once.failed.length, once.failed[0].reason], [false, 'network', 9, 20, 'network']);
    mc.matMang(true);
    const from = calls();
    const down = await KT.setPasswords(items);
    equal('mất mạng hẳn: dừng sớm, mọi mục nằm trong failed', [down.error, down.done, down.failed.length, calls() - from], ['network', 0, 45, 0]);
    mc.matMang(false);

    let n = 0;
    KT.configure({ fetchImpl: (url, init) => { if (++n === 2) mc.hetPhien(); return mc.fetch(url, init); } });
    const cut = await KT.setPasswords(items.filter((_, i) => i !== 3 && i !== 30));
    equal('hết phiên giữa chừng thì dừng ngay', [cut.ok, cut.error, cut.done, cut.failed.length, n, expired], [false, 'session', 20, 23, 2, ['admin']]);
    check('mục chưa làm mang lý do session', cut.failed.every((f) => f.reason === 'session'));

    KT.configure({ fetchImpl: mc.fetch });
    await KT.login('student', 'HS800', 'thu800xyz');
    equal('học sinh không cấp được mật khẩu', (await KT.setPasswords(items.slice(0, 1))).error, 'forbidden');
    equal('đổi mật khẩu: sai mật khẩu cũ', await KT.changePassword('sai', 'moi800xyz'), { ok: false, error: 'wrong', reason: 'old' });
    equal('đổi mật khẩu: quá ngắn, trùng, dễ đoán', [
      (await KT.changePassword('thu800xyz', 'abc')).reason,
      (await KT.changePassword('thu800xyz', 'thu800xyz')).reason,
      (await KT.changePassword('thu800xyz', 'matkhau')).reason
    ], ['short', 'same', 'weak']);
    equal('đổi mật khẩu', await KT.changePassword('thu800xyz', 'moi800xyz'), { ok: true });
    check('phiên đang dùng vẫn còn sau khi đổi', (await KT.pull()).ok);

    await KT.login(...GV);
    const names = Array.from({ length: 60 }, (_, i) => `tep_${i}.pdf`);
    const ticket = await KT.uploadTicket(names.concat(names[0]));
    check('phiếu tải tệp chia lô 50, bỏ tên trùng', ticket.ok && ticket.expiresAt > Date.now() && mc.db.tickets.size === 60);
    equal('một tên cũng được', (await KT.uploadTicket('le_loi.pdf')).ok, true);
    equal('tên tệp không hợp lệ', (await KT.uploadTicket(['../hỏng.pdf'])).reason, 'name');
  });

  await section('Mật khẩu ngẫu nhiên', async () => {
    const { KT } = openTab(taoMayChuGia());
    const tally = {};
    let shape = true;
    const seen = new Set();
    for (let i = 0; i < 20000; i++) {
      const p = KT.randomPassword();
      shape = shape && /^[a-z2-9]{8}$/.test(p) && /[a-z]/.test(p) && /[2-9]/.test(p) && !/[ilo01q]/.test(p);
      seen.add(p);
      for (const c of p) tally[c] = (tally[c] || 0) + 1;
    }
    check('8 ký tự, có cả chữ và số, không có ký tự dễ nhầm', shape);
    check('không lặp lại', seen.size >= 19999);
    // Trong từng nhóm, ký tự nào cũng phải ra đều như nhau (ngưỡng ứng với xác suất báo nhầm khoảng một phần triệu)
    const chi = (chars) => {
      const mean = chars.reduce((s, c) => s + tally[c], 0) / chars.length;
      return chars.reduce((s, c) => s + (tally[c] - mean) ** 2 / mean, 0);
    };
    const chars = Object.keys(tally);
    check('các chữ ra đều nhau', chi(chars.filter((c) => /[a-z]/.test(c))) < 62);
    check('các số ra đều nhau', chi(chars.filter((c) => /\d/.test(c))) < 42);
    equal('độ dài tuỳ chọn, tối thiểu 6', [12, 3, 'x'].map((n) => KT.randomPassword(n).length), [12, 6, 8]);

    const real = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    const bytes = [255, 234, 250, 0, 26, 18];
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: (buf) => buf.fill(18).fill(0, 0, 3) && buf.set(bytes) } });
    equal('byte lẻ cuối dải bị bỏ, không bị dồn về vài ký tự đầu', KT.randomPassword(6), 'bb2222');
    Object.defineProperty(globalThis, 'crypto', real);
  });

  await section('Câu báo lỗi', async () => {
    const { KT } = openTab(taoMayChuGia());
    const generic = KT.errorText({ ok: false, error: 'ma-la' });
    const codes = ['wrong', 'locked', 'inactive', 'session', 'forbidden', 'invalid', 'toolarge', 'network'];
    const texts = codes.map((error) => KT.errorText({ ok: false, error }));
    check('mã lỗi nào cũng có câu riêng', new Set(texts.concat(generic)).size === codes.length + 1);
    const reasons = ['short', 'same', 'weak', 'empty', 'limit', 'toomany', 'name', 'notfound'];
    const byReason = reasons.map((reason) => KT.errorText({ ok: false, error: 'invalid', reason }));
    check('lý do nào cũng có câu riêng', new Set(byReason.concat(texts)).size === reasons.length + codes.length);
    check('khóa vì thử sai có nêu số phút', /khoảng 10 phút/.test(KT.errorText({ ok: false, error: 'locked', retryAfter: 541 })) && /khoảng 1 phút/.test(KT.errorText({ ok: false, error: 'locked', retryAfter: 5 })));
    check('sai mật khẩu hiện tại khác câu sai lúc đăng nhập', KT.errorText({ ok: false, error: 'wrong', reason: 'old' }) !== texts[0]);
    check('mạng: phân biệt quá giờ, máy chủ bận, quá lớn', new Set([{}, { timeout: true }, { status: 503 }, { status: 413 }, { status: 404 }, { status: 429 }].map((x) => KT.errorText({ ok: false, error: 'network', ...x }))).size === 6);
    check('mọi câu viết hoa đầu câu, có dấu chấm, không lộ mã kỹ thuật', texts.concat(byReason, generic).every((t) => /^\p{Lu}.*\.$/u.test(t) && !/undefined|null|session|network|invalid/.test(t)));
    equal('thành công thì không có câu nào; nhận cả chuỗi mã; thiếu kết quả coi như mất mạng', [KT.errorText({ ok: true }), KT.errorText('wrong') === texts[0], KT.errorText() === texts[7]], ['', true, true]);
  });
}

// ============================================================================
// MÁY CHỦ GIẢ: LUẬT CỦA HỢP ĐỒNG
// ============================================================================
async function testServer() {
  const loginOf = (mc) => (who) => mc.goi('kt_login', { p_role: who[0], p_id: who[1], p_pass: who[2] });

  await section('Luật: học sinh chỉ thấy phần của mình', async () => {
    const mc = taoMayChuGia(seed());
    const login = loginOf(mc);
    const p_token = login(HS1).token;
    const r = mc.goi('kt_pull', { p_token });
    equal('đề được làm cộng đề đã nộp bài', ids(r.exams), ['DE-CHUNG', 'DE-LOP', 'DE-RIENG', 'DE-CU']);
    equal('allowed_students chỉ còn mã của mình', r.exams.map((e) => e.allowed_students), [[], [], ['HS901'], []]);
    check('đáp án: bỏ khi đề không cho xem', r.exams[0].solution_pdf_url === 'a.pdf' && withoutKey(r.exams[1], 'solution_pdf_url') && withoutKey(r.exams[1], 'solution_pdf_name'));
    equal('tài liệu được xem', ids(r.homeworks), ['TL-12', 'BT-LOP', 'BT-GIAO']);
    check('đáp án bài tập: bỏ khi allowViewSolution=false', r.homeworks[0].pdfVariants.length === 2 && withoutKey(r.homeworks[1], 'solutionPdfUrl') && !r.homeworks[1].pdfVariants.length && !r.homeworks[1].allowedStudents.length);
    equal('chỉ có bài của mình', ids(r.submissions), ['SUB-1-HS901']);
    equal('chỉ có mình trong danh sách', ids(r.students), ['HS901']);
    check('không có mật khẩu, ghi chú, tên phụ huynh', ['password', 'notes', 'parentName', 'admins', 'accounts', 'studentUpdates'].every((k) => withoutKey(r, k)));
    equal('số điện thoại được che', [r.me.phone, r.students[0].phone], ['•••••••901', '•••••••901']);
    equal('cài đặt khối: chỉ còn mã của mình', r.settings.curriculumGradeAccess[12].allowedStudents, ['HS901']);
    equal('khối suy từ tên lớp', ids(mc.goi('kt_pull', { p_token: login(['student', 'HS904', 'thu904xyz']).token }).homeworks), ['TL-12', 'BT-KHAC']);

    mc.db.state.settings.allowStudentViewAnswers = false;
    check('tắt xem đáp án chung thì đề nào cũng bỏ đáp án', withoutKey(mc.goi('kt_pull', { p_token }).exams, 'solution_pdf_url'));
    equal('chưa mở bảng so sánh thì không có bạn cùng lớp', mc.goi('kt_pull', { p_token }).students.length, 1);

    Object.assign(mc.db.state.settings, { allowStudentViewClassBoard: true, studentCompareScope: 'class' });
    const board = mc.goi('kt_pull', { p_token });
    const [peer] = board.students.slice(1);
    check('bạn cùng lớp ẩn danh', board.students.length === 2 && /^AN-/.test(peer.studentId) && peer.fullName === '' && peer._peer === true && !JSON.stringify(board).includes('HS902'));
    const peerSubs = board.submissions.filter((s) => s._peer);
    equal('mỗi bạn mỗi đề một bài mới nhất, chỉ có điểm', peerSubs.map(({ id, ...s }) => s), [{ studentId: peer.studentId, examId: 'DE-CHUNG', submittedAt: '', scoreResult: { totalScore: 9, maxTotal: 10, percentage: 90 }, _peer: true }]);
    equal('mã ẩn danh ổn định', mc.goi('kt_pull', { p_token }).students[1].studentId, peer.studentId);
    mc.db.state.settings.studentCompareScope = 'grade';
    equal('phạm vi khối', mc.goi('kt_pull', { p_token }).students.length, 3);
    mc.db.state.settings.anonymizeOtherStudents = false;
    check('tắt ẩn danh thì có tên', mc.goi('kt_pull', { p_token }).students.some((s) => s.fullName === 'Trần Thử Hai'));
    mc.db.state.settings.allowStudentViewOwnScore = false;
    equal('không cho xem điểm thì không có bạn nào', mc.goi('kt_pull', { p_token }).students.length, 1);
  });

  await section('Luật: thông tin công khai', async () => {
    const mc = taoMayChuGia(seed());
    const r = mc.goi('kt_public');
    equal('số lượng', r.counts, { exams: 4, homeworks: 3, documents: 2 });
    equal('cần đăng nhập thì không có tài liệu nào', r.homeworks, []);
    equal('cấu hình khối chỉ còn ba trường', r.settings.curriculumGradeAccess, { 12: { grade: 12, allowPublic: true, allowAllStudents: false } });
    mc.db.state.settings.requireStudentLoginForDocs = false;
    const open = mc.goi('kt_public').homeworks;
    equal('mở tự do: chỉ khối công khai', ids(open), ['TL-12']);
    check('mở tự do: không lộ đáp án, danh sách học sinh', ['solutionPdfUrl', 'part1', 'isAnswerPdf', 'allowedStudents'].every((k) => withoutKey(open, k)) && open[0].pdfVariants.length === 1);
    check('không lộ tên học sinh, giáo viên', !/HS90|Thử|GVTHU/.test(JSON.stringify(mc.goi('kt_public'))));
    check('chưa có nội dung web thì không trả khóa này', !('noiDungWeb' in mc.goi('kt_public').settings));
    mc.db.state.settings.noiDungWeb = {
      v: 1, thuongHieu: { tenLop: 'Lớp bịa' }, trang: [{ id: 'KIN' }], lienKet: [{ id: 'KIN' }], muc: [{ key: 'KIN' }], luyenTap: { an: ['KIN'] },
      thongBao: [{ id: 't1', cho: 'tatca', khoi: [], lop: [] }, { id: 't2', cho: 'khach' }, { id: 'KIN', cho: 'hocsinh' }, { id: 'KIN', cho: 'tatca', khoi: [12] }, { id: 'KIN', cho: 'khach', den: '2020-01-01' }]
    };
    const nd = mc.goi('kt_public').settings.noiDungWeb;
    equal('nội dung web: chỉ thông báo chung', ids(nd.thongBao), ['t1', 't2']);
    check('nội dung web: không lộ phần riêng', !/KIN|"trang"|"muc"/.test(JSON.stringify(nd)) && nd.thuongHieu.tenLop === 'Lớp bịa');
  });

  await section('Luật: chống dò mật khẩu', async () => {
    const mc = taoMayChuGia(seed());
    const login = loginOf(mc);
    const wrong = (id) => login(['student', id, 'sai-mat-khau']);
    for (let i = 0; i < 7; i++) wrong('HS901');
    check('đăng nhập đúng xoá bộ đếm', login(HS1).ok);
    equal('tám lần sai', Array.from({ length: 8 }, () => wrong('HS901').error), Array(8).fill('wrong'));
    const locked = login(HS1);
    check('lần thứ chín bị khóa dù đúng mật khẩu, có số giây chờ', locked.error === 'locked' && locked.retryAfter > 590 && locked.retryAfter <= 600);
    check('tài khoản khác cùng mạng không bị ảnh hưởng', login(HS2).ok);
    mc.doiMang('10.0.0.2');
    check('cùng tài khoản từ mạng khác vẫn vào được', login(HS1).ok);
    mc.doiMang('10.0.0.1');
    mc.tuaGio(10 * MINUTE + 1000);
    check('hết 10 phút thì mở lại', login(HS1).ok);
    for (let i = 0; i < 100; i++) { mc.doiMang(`10.0.1.${i}`); wrong('HS902'); }
    equal('100 lần sai mỗi giờ từ mọi nơi', login(HS2).error, 'locked');
    mc.doiMang('10.0.2.1');
    for (let i = 0; i < 150; i++) wrong(`HS7${i}`);
    equal('150 lần sai từ một mạng', login(HS1).error, 'locked');
  });

  await section('Luật: giáo viên lưu dữ liệu', async () => {
    const mc = taoMayChuGia(seed());
    const login = loginOf(mc);
    const p_token = login(GV).token;
    const push = (change) => {
      const { settings, students, ...rest } = mc.goi('kt_pull', { p_token });
      return mc.goi('kt_push_state', { p_token, p_state: { ...rest, settings, students, ...change({ settings, students }) } });
    };
    const view = mc.goi('kt_pull', { p_token });
    check('giáo viên không nhận mật khẩu nào', withoutKey(view, 'password') && withoutKey(mc.db.state, 'password'));
    equal('tình trạng tài khoản', ['HS901', 'HS903', 'HS906'].map((id) => { const a = view.accounts[`student:${id}`]; return [a.has, a.weak]; }), [[true, false], [true, true], [false, false]]);
    equal('học sinh không lưu được', mc.goi('kt_push_state', { p_token: login(HS1).token, p_state: {} }).error, 'forbidden');
    equal('danh sách học sinh rỗng', push(() => ({ students: [] })), { ok: false, error: 'invalid', reason: 'empty' });

    const newcomers = Array.from({ length: 27 }, (_, i) => ({ studentId: `HS${700 + i}`, fullName: 'Em Mới', password: `moi${700 + i}xyz`, status: 'active' }));
    const r = push(({ students }) => ({ students: [...students.map((s) => (s.studentId === 'HS901' ? { ...s, password: 'doi-lau-xyz' } : s)), ...newcomers] }));
    equal('nhận mật khẩu cho tài khoản mới, tối đa 25', r.noPassword, ['HS906', 'HS725', 'HS726']);
    check('em mới đăng nhập được, mật khẩu của em cũ không bị đổi', login(['student', 'HS700', 'moi700xyz']).ok && login(HS1).ok);
    check('không lưu mật khẩu chữ thường', !JSON.stringify([mc.db.state, mc.db.history, Array.from(mc.db.accounts)]).includes('moi700xyz'));

    const [t1, t2] = [login(HS1).token, login(HS2).token];
    push(({ students }) => ({ deletedIds: ['HS901', 'DE-XOA'], students: students.filter((s) => s.studentId !== 'HS901').map((s) => (s.studentId === 'HS902' ? { ...s, status: 'locked' } : s)) }));
    equal('xoá hoặc khóa học sinh thì thu hồi phiên', [t1, t2].map((t) => mc.goi('kt_pull', { p_token: t }).error), ['session', 'session']);
    check('em bị xoá mất luôn mật khẩu', !mc.db.accounts.has('student:HS901') && mc.db.accounts.has('student:HS902'));
    equal('deletedIds gửi học sinh không có mã học sinh', mc.goi('kt_pull', { p_token: login(['student', 'HS903', '123456']).token }).deletedIds, ['DE-XOA']);

    push(({ settings }) => ({ settings: { ...settings, admins: [...settings.admins, { username: 'GVHAI', password: 'gv-hai-1234', fullName: 'Hai' }] } }));
    const second = login(['admin', 'GVHAI', 'gv-hai-1234']);
    check('thêm giáo viên kèm mật khẩu', second.ok && second.user.role === 'admin');
    push(({ settings }) => ({ settings: { ...settings, admins: [{ username: 'GVBA' }] } }));
    check('bỏ giáo viên thì mất phiên, nhưng không bao giờ mất tài khoản đang gọi', mc.goi('kt_pull', { p_token: second.token }).error === 'session' && !mc.db.accounts.has('admin:GVHAI') && mc.goi('kt_pull', { p_token }).ok);
    push(({ settings }) => ({ settings: { ...settings, admins: [] } }));
    equal('thiếu danh sách giáo viên thì giữ danh sách cũ', mc.db.state.settings.admins.map((a) => a.username), ['GVBA', 'GVTHU']);
    equal('lịch sử: mỗi 10 phút một bản', mc.db.history.length, 1);
    mc.tuaGio(11 * MINUTE);
    push(() => ({}));
    equal('lịch sử: quá 10 phút thêm một bản', mc.db.history.length, 2);
  });

  await section('Luật: nộp bài và chấm bài', async () => {
    const mc = taoMayChuGia(seed());
    const login = loginOf(mc);
    const student = login(HS1).token;
    const teacher = login(GV).token;
    const send = (p_token, p_submission) => mc.goi('kt_submit', { p_token, p_submission });
    const row = (id) => mc.db.submissions.get(id).payload;

    send(student, submission('SUB-A', 'HS902', { studentName: 'Giả Mạo', teacherScore: 10, gradedAt: T0, teacherComment: 'tự khen', answers: { part1: {}, part4Scores: { 1: 1 } } }));
    equal('ghi theo người đang đăng nhập', [row('SUB-A').studentId, row('SUB-A').studentName], ['HS901', 'Nguyễn Thử Một']);
    check('gỡ phần của giáo viên', ['teacherScore', 'gradedAt', 'teacherComment', 'part4Scores'].every((k) => withoutKey(row('SUB-A'), k)));
    equal('trùng id với bài của người khác', send(student, submission('SUB-1-HS902', 'HS901')).error, 'forbidden');
    check('giáo viên chấm bài của bất kỳ ai', send(teacher, { ...row('SUB-A'), teacherScore: 9, teacherComment: 'Tốt', gradedAt: T0 }).ok);
    check('bài đã chấm không bị ghi đè', send(student, submission('SUB-A', 'HS901')).kept === true && row('SUB-A').teacherScore === 9);
    send(student, submission('SUB-B', 'HS901', { teacherComment: 'Tốt' }));
    equal('giữ lời phê có thật ở bài trước', row('SUB-B').teacherComment, 'Tốt');
    equal('thiếu id', send(student, { examId: 'DE-CHUNG' }).error, 'invalid');
    for (let i = 0; i < 298; i++) send(student, submission('SUB-B', 'HS901'));
    equal('quá 300 lần mỗi ngày', send(student, submission('SUB-B', 'HS901')), { ok: false, error: 'invalid', reason: 'limit' });
    mc.tuaGio(DAY + 1000);
    check('hôm sau nộp lại được', send(student, submission('SUB-B', 'HS901')).ok);
  });

  await section('Luật: học sinh sửa hồ sơ, đổi thưởng', async () => {
    const mc = taoMayChuGia(seed());
    const login = loginOf(mc);
    const p_token = login(HS1).token;
    const teacher = login(GV).token;
    const update = (p_payload) => mc.goi('kt_student_update', { p_token, p_payload }).student;
    const wish = (id, cost, extra) => ({ id, rewardId: 'R1', rewardTitle: 'Bút', cost, ...extra });

    let me = update({ nickname: 'x'.repeat(50), phone: '•••••••901', bonusPoints: 9999, status: 'locked', className: '12VIP', studentId: 'HS902', redemptions: [{ id: 'RDM-1', cost: 1, status: 'pending' }, wish('RDM-2', 20, { status: 'fulfilled' }), wish('RDM-3', -5), wish('RDM-4', 1.5), wish('RDM-5', 100001)] });
    equal('biệt danh cắt còn 40 ký tự, số che thì bỏ qua', [me.nickname.length, me.phone], [40, '•••••••901']);
    equal('không tự sửa được điểm thưởng, trạng thái, lớp, mã', [me.bonusPoints, me.status, me.className, me.studentId], [undefined, 'active', '12A1', 'HS901']);
    equal('chỉ nhận yêu cầu đổi thưởng mới và hợp lệ, luôn ở trạng thái chờ', me.redemptions.map((r) => [r.id, r.status, r.cost]), [['RDM-2', 'pending', 20], ['RDM-1', 'fulfilled', 10]]);
    me = update({ phone: '0911222333', redemptions: Array.from({ length: 30 }, (_, i) => wish(`RDM-N${i}`, 5)) });
    equal('đổi số điện thoại, tối đa 20 yêu cầu đang chờ', [me.phone, me.redemptions.filter((r) => r.status === 'pending').length], ['•••••••333', 20]);

    const full = mc.goi('kt_pull', { p_token: teacher });
    equal('giáo viên thấy số thật trong bản cập nhật', full.studentUpdates.map((u) => [u.student_id, u.payload.phone]), [['HS901', '0911222333']]);
    mc.tuaGio(1000);
    const later = new Date(Date.now() + 5000).toISOString();
    const done = mc.goi('kt_student_update', { p_token: teacher, p_payload: { studentId: 'HS901', password: 'lo-ra', bonusPoints: 7, updatedAt: later, redemptions: [wish('RDM-2', 20, { status: 'fulfilled', updatedAt: later })] } });
    check('giáo viên ghi nguyên bản ghi, gỡ mật khẩu', done.student.bonusPoints === 7 && done.student.notes === 'ghi chú riêng' && withoutKey(done, 'password'));
    equal('yêu cầu đã duyệt thắng bản còn chờ', done.student.redemptions.find((r) => r.id === 'RDM-2').status, 'fulfilled');
    equal('học sinh không xoá được bản cập nhật', mc.goi('kt_delete_student_update', { p_token, p_student_id: 'HS901' }).error, 'forbidden');
    check('giáo viên xoá được', mc.goi('kt_delete_student_update', { p_token: teacher, p_student_id: 'hs901' }).ok && mc.db.studentUpdates.size === 0);
  });

  await section('Luật: đổi mật khẩu, thu hồi phiên, tải tệp', async () => {
    const mc = taoMayChuGia(seed());
    const login = loginOf(mc);
    const [a, b] = [login(HS1).token, login(HS1).token];
    const alive = (p_token) => mc.goi('kt_pull', { p_token }).ok;
    mc.goi('kt_change_password', { p_token: a, p_old: HS1[2], p_new: 'moi901xyz' });
    equal('đổi mật khẩu: phiên khác mất, phiên này còn', [alive(a), alive(b)], [true, false]);
    equal('mật khẩu cũ hết hiệu lực', [login(HS1).error, login(['student', 'HS901', 'moi901xyz']).ok], ['wrong', true]);
    for (let i = 0; i < 8; i++) mc.goi('kt_change_password', { p_token: a, p_old: 'sai', p_new: 'x' });
    equal('dò mật khẩu cũ cũng bị khóa', mc.goi('kt_change_password', { p_token: a, p_old: 'moi901xyz', p_new: 'khac901xyz' }).error, 'locked');

    const teacher = login(GV).token;
    const set = (p_items) => mc.goi('kt_set_passwords', { p_token: teacher, p_items });
    equal('cấp mật khẩu', set([{ role: 'student', id: 'hs901', password: 'cap901xyz' }, { role: 'student', id: 'HS999', password: 'cap999xyz' }, { role: 'admin', id: 'GVTHU', password: 'ngan12' }]), { ok: true, done: 1, failed: [{ role: 'student', id: 'HS999', reason: 'notfound' }, { role: 'admin', id: 'GVTHU', reason: 'short' }] });
    equal('học sinh được cấp mật khẩu mới thì phiên cũ mất', alive(a), false);
    set([{ role: 'admin', id: 'GVTHU', password: 'gv-khac-1234' }]);
    check('giáo viên tự cấp cho mình thì vẫn giữ phiên', alive(teacher));
    equal('quá 20 mục', set(Array(21).fill({})).reason, 'toomany');
    check('phiên học sinh hết hạn sau 30 ngày không dùng', (() => { const t = login(HS2).token; mc.tuaGio(29 * DAY); const ok = alive(t); mc.tuaGio(29 * DAY); const renewed = alive(t); mc.tuaGio(31 * DAY); return ok && renewed && !alive(t); })());

    const p_token = login(['admin', 'GVTHU', 'gv-khac-1234']).token;
    const file = 'https://may-chu.test/storage/v1/object/khao-thi-pdfs/de_thi_1.pdf';
    const upload = (url, init) => mc.fetch(url, { method: 'POST', body: 'PDF', headers: { apikey: 'k', 'x-upsert': 'true' }, ...init });
    equal('chưa có phiếu thì không tải lên được', (await upload(file)).status, 400);
    mc.goi('kt_upload_ticket', { p_token, p_names: ['de_thi_1.pdf'] });
    equal('có phiếu thì tải lên, ghi đè được', [(await upload(file)).status, (await upload(file)).status], [200, 200]);
    equal('ai cũng tải về được từ địa chỉ công khai', await (await mc.fetch(file.replace('/object/', '/object/public/'))).text(), 'PDF');
    equal('phiếu chỉ đúng tên đó, đúng kho đó', [(await upload(file.replace('_1', '_2'))).status, (await upload(file.replace('khao-thi-pdfs', 'kho-khac'))).status], [400, 400]);
    equal('xoá', (await upload(file, { method: 'DELETE', body: undefined })).status, 200);
    mc.tuaGio(21 * MINUTE);
    equal('phiếu hết hạn sau 20 phút', (await upload(file)).status, 400);
    equal('học sinh không xin được phiếu', mc.goi('kt_upload_ticket', { p_token: login(HS2).token, p_names: ['de_thi_1.pdf'] }).error, 'forbidden');
  });
}

async function testMe() {
  await section('Luật: kt_me hỏi phiên là ai', async () => {
    const mc = taoMayChuGia(seed());
    const login = (who) => mc.goi('kt_login', { p_role: who[0], p_id: who[1], p_pass: who[2] });
    const me = (p_token) => mc.goi('kt_me', { p_token });
    const [hs, gv] = [login(HS1), login(GV)];
    equal('học sinh: đúng các trường của hợp đồng, không thừa', me(hs.token), { ok: true, role: 'student', id: 'HS901', name: 'Nguyễn Thử Một', className: '12A1', grade: '12', expiresAt: hs.expiresAt });
    equal('giáo viên: không có lớp, khối', me(gv.token), { ok: true, role: 'admin', id: 'GVTHU', name: 'Giáo Viên Thử', expiresAt: gv.expiresAt });

    const stu = mc.db.state.students[0];
    const gradeFor = (grade, className) => { Object.assign(stu, { grade, className }); return me(hs.token).grade; };
    equal('khối: suy từ tên lớp, không suy được thì để trống', [gradeFor('', 'Lớp 9 chuyên'), gradeFor(6, ''), gradeFor(5, ''), gradeFor(undefined, 'Nhóm A')], ['9', '6', '', '']);

    mc.tuaGio(5 * DAY);
    equal('không gia hạn phiên', me(hs.token).expiresAt, hs.expiresAt);
    check('còn kt_pull thì có gia hạn', mc.goi('kt_pull', { p_token: hs.token }).expiresAt >= hs.expiresAt + 5 * DAY && me(hs.token).expiresAt >= hs.expiresAt + 5 * DAY);
    mc.tuaGio(3 * DAY);
    equal('phiên giáo viên quá 7 ngày, phiên lạ, thiếu phiên', [me(gv.token), me('khong-co'), me(null)], Array(3).fill({ ok: false, error: 'session' }));

    stu.status = 'locked';
    equal('tài khoản bị khóa', me(hs.token), { ok: false, error: 'inactive' });
    stu.status = 'active';
    mc.goi('kt_logout', { p_token: hs.token });
    equal('đã đăng xuất', me(hs.token), { ok: false, error: 'session' });

    const res = await mc.fetch('https://may-chu.test/rest/v1/rpc/kt_me', { method: 'POST', headers: { apikey: 'k' }, body: JSON.stringify({ p_token: login(HS2).token }) });
    equal('gọi qua HTTP', [res.status, (await res.json()).id], [200, 'HS902']);
  });

  await section('Máy chủ giả: sự cố chốt theo từng lượt gọi', async () => {
    const mc = taoMayChuGia(seed());
    const call = () => mc.fetch('https://may-chu.test/rest/v1/rpc/kt_public', { method: 'POST', headers: { apikey: 'k' }, body: '{}' });
    const order = [];
    mc.lamCham(40);
    const slow = call().then(() => order.push('chậm'));
    mc.lamCham(0);
    await call().then(() => order.push('nhanh'));
    await slow;
    equal('lượt gọi lúc đang chậm vẫn chậm dù đã gỡ', order, ['nhanh', 'chậm']);
    mc.matMang('traLoi');
    const lost = call().then(() => 'có', () => 'mất');
    mc.matMang(false);
    equal('mất câu trả lời cũng vậy', await lost, 'mất');
  });
}

// ============================================================================
// KTAccounts: PHẦN KHÔNG CẦN DOM
// ============================================================================
async function testAccounts() {
  const { escapeHtml, toRows, filterRows, csvCell, buildCsv, buildText, pageAddress, slipsHtml, reasonText, issuePasswords } = helpers;
  const rowsOf = (mc, KT) => KT.pull({ force: true }).then((r) => toRows(r.students, r.accounts));

  await section('Lọc học sinh', async () => {
    useStorage(memoryStorage());
    const mc = taoMayChuGia(seed());
    const { KT } = openTab(mc);
    await KT.login(...GV);
    const rows = await rowsOf(mc, KT);
    const find = (filter) => ids(filterRows(rows, filter));
    equal('xếp theo khối, lớp, mã', ids(rows), ['HS901', 'HS902', 'HS903', 'HS904', 'HS905', 'HS906']);
    equal('mật khẩu yếu', find({ state: 'weak' }), ['HS903']);
    equal('chưa có mật khẩu', find({ state: 'none' }), ['HS906']);
    equal('theo khối, kể cả khối suy từ tên lớp', [find({ grade: '11' }), find({ grade: '9' })], [['HS904', 'HS905'], ['HS906']]);
    equal('theo lớp, không phân biệt hoa thường và khoảng trắng', find({ classKey: '12A1' }), ['HS901', 'HS902']);
    equal('tìm không cần dấu', [find({ query: 'nguyen thu' }), find({ query: ' hs903 ' }), find({ query: 'lớp 11a' }), find({ query: 'không có' })], [['HS901'], ['HS903'], ['HS904', 'HS905'], []]);
    equal('ghép nhiều điều kiện', find({ grade: '12', state: 'weak', query: 'ba' }), ['HS903']);
    equal('đánh dấu em đang bị khóa', rows.filter((r) => r.locked).map((r) => r.id), ['HS905']);
    equal('bỏ bản ghi hỏng, trùng, bạn ẩn danh', ids(toRows([null, {}, { studentId: 'HS1' }, { studentId: 'hs1' }, { studentId: 'AN-1', _peer: true }], {})), ['HS1']);
    equal('chưa có dữ liệu tài khoản thì không đoán bừa', toRows([{ studentId: 'HS1' }], null)[0].state, 'unknown');
  });

  await section('Tệp CSV, sao chép, phiếu in', async () => {
    const rows = [
      { id: 'HS901', name: 'Nguyễn "Bé" Một', className: '12A1', password: 'abc2defg' },
      { id: '=1+1', name: '<img src=x onerror=alert(1)>', className: '@lop', password: '+xyz2345' }
    ];
    equal('ô thường', [csvCell('a,b'), csvCell('a"b'), csvCell(null)], ['"a,b"', '"a""b"', '""']);
    equal('chống công thức', ['=A1', '+1', '-1', '@x', ' =A1', '\t=A1', '\r=A1', '＝A1'].map((v) => csvCell(v).startsWith('"\'')), Array(8).fill(true));
    equal('chữ thường không bị thêm dấu nháy', ['HS-01', 'a=b', '12A1'].map((v) => csvCell(v)), ['"HS-01"', '"a=b"', '"12A1"']);
    equal('tệp CSV', buildCsv(rows), '\uFEFF"Mã HS","Họ tên","Lớp","Mật khẩu mới"\r\n"HS901","Nguyễn ""Bé"" Một","12A1","abc2defg"\r\n"\'=1+1","<img src=x onerror=alert(1)>","\'@lop","\'+xyz2345"\r\n');
    equal('chữ sao chép: mỗi em một dòng, cách nhau bằng tab', buildText([{ id: 'HS901', name: 'A\tB\nC', className: '=x', password: 'abc2defg' }]).split('\n'), ['Mã HS\tHọ tên\tLớp\tMật khẩu mới', "HS901\tA B C\t'=x\tabc2defg"]);
    equal('thoát HTML', escapeHtml(`<a b="c" d='e'>&`), '&lt;a b=&quot;c&quot; d=&#39;e&#39;&gt;&amp;');

    const html = slipsHtml(rows, 'vi-du.test/thi');
    check('phiếu có tên, lớp, mã, mật khẩu, địa chỉ trang', ['Nguyễn &quot;Bé&quot; Một', 'Lớp 12A1', 'HS901', 'abc2defg', 'vi-du.test/thi'].every((s) => html.includes(s)));
    check('phiếu không chèn được mã HTML', !html.includes('<img'));
    const count = (text, piece) => text.split(piece).length - 1;
    const many = slipsHtml(Array.from({ length: 25 }, () => rows[0]), 'x');
    equal('25 phiếu nằm trên 3 trang A4', [count(many, 'class="kta-page"'), count(many, 'class="kta-slip"')], [3, 25]);

    const at = (href) => pageAddress(new URL(href));
    equal('địa chỉ trang bỏ phần thừa', at('https://vi-du.test/thi/index.html?tab=a#b'), 'vi-du.test/thi');
    equal('đang mở thử trên máy thì in địa chỉ công khai', ['http://localhost:8000/', 'http://192.168.1.5/', 'file:///D:/thi/index.html'].map(at), Array(3).fill('thanhchi113.github.io/thi-thu-toan'));
  });

  await section('Cấp mật khẩu hàng loạt', async () => {
    useStorage(memoryStorage());
    const many = Array.from({ length: 25 }, (_, i) => ({ studentId: `HS${800 + i}`, fullName: `Em Thử ${i}`, grade: 12, className: '12C', status: 'active' }));
    const mc = taoMayChuGia(seed({ students: many }));
    const { KT, expired } = openTab(mc);
    await KT.login(...GV);
    const rows = await rowsOf(mc, KT);
    const login = (r) => mc.goi('kt_login', { p_role: 'student', p_id: r.id, p_pass: r.password });
    const steps = [];

    let out = await issuePasswords(rows, { setPasswords: KT.setPasswords, onProgress: (now, total) => steps.push(`${now}/${total}`) });
    equal('đổi hết, báo tiến độ từng lô', [out.done.length, out.failed.length, steps], [25, 0, ['10/25', '20/25', '25/25']]);
    check('mật khẩu hiện ra đăng nhập được thật, không bị coi là yếu', out.done.every((r) => { const s = login(r); return s.ok && !s.mustChange; }));
    equal('mỗi em một mật khẩu khác nhau', new Set(out.done.map((r) => r.password)).size, 25);

    // Máy chủ đã nhận lô đầu nhưng mất câu trả lời: làm lại phải dùng đúng mật khẩu đó
    mc.matMang('traLoi');
    out = await issuePasswords(rows.slice(0, 10), { setPasswords: KT.setPasswords });
    mc.matMang(false);
    equal('mất câu trả lời thì không nhận là đã xong', [out.done.length, out.failed.length, out.failed[0].reason], [0, 10, 'network']);
    const first = out.failed.map((r) => r.password);
    out = await issuePasswords(out.failed, { setPasswords: KT.setPasswords });
    check('làm lại giữ nguyên mật khẩu đã gửi', out.done.length === 10 && out.done.every((r, i) => r.password === first[i] && !('reason' in r) && login(r).ok));

    let n = 0;
    out = await issuePasswords(rows.slice(0, 2), { setPasswords: KT.setPasswords, newPassword: () => (++n === 1 ? '123456' : 'tot234xyz') });
    equal('mục bị từ chối nêu đúng em, đúng lý do', [out.done.map((r) => r.id), out.failed.map((r) => [r.id, r.reason])], [['HS801'], [['HS800', 'weak']]]);
    out = await issuePasswords(out.failed, { setPasswords: KT.setPasswords });
    check('mật khẩu bị chê yếu thì làm lại bằng mật khẩu khác', out.done.length === 1 && out.done[0].password !== '123456');

    const everyone = mc.db.state.students;
    mc.db.state.students = everyone.filter((s) => s.studentId !== 'HS805');
    out = await issuePasswords(rows.slice(4, 7), { setPasswords: KT.setPasswords });
    equal('em không còn trên máy chủ', out.failed.map((r) => [r.id, r.reason]), [['HS805', 'notfound']]);
    mc.db.state.students = everyone; // trả em đó lại, kẻo lượt thử dưới có thêm một mục notfound

    let calls = 0;
    out = await issuePasswords(rows, { setPasswords: (items) => { if (++calls === 2) mc.hetPhien(); return KT.setPasswords(items); } });
    equal('hết phiên giữa chừng: dừng, phần đã đổi vẫn còn để in', [out.done.length, out.failed.length, out.failed.every((r) => r.reason === 'session'), calls, expired], [10, 15, true, 2, ['admin']]);
    out = await issuePasswords(rows.slice(0, 2), { setPasswords: () => { throw new Error('hỏng'); } });
    equal('hàm gửi ném lỗi thì coi như mất mạng', out.failed.map((r) => r.reason), ['network', 'network']);
    const names = ['network', 'session', 'forbidden', 'short', 'weak', 'same', 'notfound', 'ma-la'];
    equal('lý do nào cũng có câu tiếng Việt riêng', new Set(names.map(reasonText)).size, names.length);
  });
}

// ============================================================================
async function main() {
  await testSession();
  await testCalls();
  await testServer();
  await testMe();
  await testAccounts();

  await section('Tệp nguồn', async () => {
    ['../js/kt_api.js', '../js/kt_accounts.js', './may_chu_gia.js', './kt_api_test.js'].forEach((name) => {
      const bytes = fs.readFileSync(path.join(__dirname, name));
      check(`${name}: UTF-8 không BOM, xuống dòng LF`, bytes[0] !== 0xEF && !bytes.includes(13));
    });
    ['kt_api.js', 'kt_accounts.js'].forEach((name) => {
      const text = fs.readFileSync(path.join(__dirname, '../js', name), 'utf8');
      check(`${name}: không ghi nhật ký, không có emoji`, !/console\s*\./.test(text) && !/\p{Extended_Pictographic}/u.test(text));
    });
  });

  console.log(`\nKẾT QUẢ: ${passed} đúng, ${failures.length} sai`);
  if (failures.length) {
    failures.forEach((f) => console.log(`- ${f}`));
    process.exitCode = 1;
  }
}

main();
