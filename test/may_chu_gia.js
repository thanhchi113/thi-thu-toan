/**
 * Máy chủ giả trong RAM cho bài thử, làm đúng HOP_DONG.md mục 2, 3, 4. Không gọi mạng, không cần Postgres.
 *
 *   const mc = taoMayChuGia({ students, admins, exams, homeworks, submissions, studentUpdates, settings, now });
 *   KT.configure({ url: 'https://may-chu.test', key: 'khoa-thu', fetchImpl: mc.fetch });
 *
 *   mc.fetch   thay cho fetch: …/rest/v1/rpc/<hàm> và …/storage/v1/object/…; đọc/ghi thẳng bảng nhận 401
 *   mc.goi     gọi thẳng một hàm (tên, tham số), trả object kết quả; sai tên hàm/tham số thì ném lỗi
 *   mc.db      dữ liệu đang có trên "máy chủ", bài thử xem hoặc sửa trực tiếp được
 *
 * Giả lập sự cố:
 *   mc.matMang(true)      không tới được máy chủ; 'traLoi': máy chủ đã làm xong nhưng mất câu trả lời; false: có mạng lại
 *   mc.loiHttp(503, 2)    hai lượt gọi tới nhận mã HTTP 503
 *   mc.lamCham(ms)        câu trả lời của các lượt gọi từ đây về trễ ms (lượt đang chạy không đổi)
 *   mc.hetPhien('HS901')  phiên của tài khoản này hết hạn ngay (bỏ trống: mọi tài khoản)
 *   mc.tuaGio(ms)         cho đồng hồ máy chủ chạy thêm ms
 *   mc.doiMang(ip)        gọi từ địa chỉ mạng khác, để thử luật chống dò
 *   mc.nhatKy             [{ ham, ok, error }] các lượt gọi hàm, không kèm tham số
 *   mc.docThang           [{ method, url }] các lượt chạm thẳng vào bảng đã bị chặn
 */
'use strict';

const crypto = require('crypto');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const BUCKET = 'khao-thi-pdfs';
const SESSION_TTL = { student: 30 * DAY, admin: 7 * DAY };
const MIN_PASS = { student: 6, admin: 8 };
const MAX_SUBMISSION_BYTES = 12 * 1024 * 1024;
const MAX_WRITES_PER_DAY = 300;
const COMMON_PASSWORDS = new Set([
  '123456', '1234567', '12345678', '123456789', '1234567890', '111111', '11111111', '000000', '123123', '654321',
  'password', 'matkhau', 'abc123', 'abcd1234', 'qwerty', 'qwerty123', 'iloveyou', 'admin123', 'hocsinh', 'giaovien'
]);

// Tên tham số của từng hàm; dấu ? là có giá trị mặc định. PostgREST trả 404 khi gọi sai tên tham số.
const PARAMS = {
  kt_public: [],
  kt_login: ['p_role', 'p_id', 'p_pass'],
  kt_logout: ['p_token'],
  kt_pull: ['p_token', 'p_state_only?', 'p_since?'],
  kt_push_state: ['p_token', 'p_state'],
  kt_submit: ['p_token', 'p_submission'],
  kt_student_update: ['p_token', 'p_payload'],
  kt_delete_student_update: ['p_token', 'p_student_id'],
  kt_change_password: ['p_token', 'p_old', 'p_new'],
  kt_set_passwords: ['p_token', 'p_items'],
  kt_upload_ticket: ['p_token', 'p_names'],
  kt_me: ['p_token']
};
const ADMIN_ONLY = new Set(['kt_push_state', 'kt_delete_student_update', 'kt_set_passwords', 'kt_upload_ticket']);

// --- TIỆN ÍCH ---
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const list = (v) => (Array.isArray(v) ? v : []);
const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const up = (v) => String(v === undefined || v === null ? '' : v).trim().toUpperCase();
const time = (v) => Date.parse(v || '') || 0;
const sha256 = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const no = (error, extra) => ({ ok: false, error, ...extra });
const accountKey = (role, id) => `${role}:${up(id)}`;
const isOpen = (hw) => hw.is_active !== false && hw.isActive !== false;
const isLocked = (person) => Boolean(person.status && person.status !== 'active');

function dropPasswords(v) {
  if (Array.isArray(v)) return v.map(dropPasswords);
  if (!isObj(v)) return v;
  const out = {};
  Object.keys(v).forEach((k) => { if (k !== 'password') out[k] = dropPasswords(v[k]); });
  return out;
}

function maskPhone(v) {
  const s = String(v || '').trim();
  return '•'.repeat(Math.max(0, s.length > 3 ? s.length - 3 : s.length)) + (s.length > 3 ? s.slice(-3) : '');
}

// '' là đạt; 'short' | 'weak' là không
function weakness(role, id, pass) {
  const p = String(pass || '');
  if (p.length < MIN_PASS[role]) return 'short';
  return up(p) === up(id) || COMMON_PASSWORDS.has(p.toLowerCase()) ? 'weak' : '';
}

// --- LUẬT QUYỀN XEM (mục 4) ---
// 0 khi không suy ra được
function knownGrade(stu) {
  const g = Number(stu.grade);
  if (Number.isInteger(g) && g >= 6 && g <= 12) return g;
  const m = String(stu.className || '').match(/(^|\D)(1[0-2]|[6-9])(\D|$)/);
  return m ? Number(m[2]) : 0;
}

const gradeOf = (stu) => knownGrade(stu) || 12;

function classIn(classes, name) {
  const key = (v) => up(v).replace(/\s+/g, ' ');
  return Boolean(key(name)) && list(classes).some((c) => key(c) === key(name));
}

function canTakeExam(ex, stu) {
  if (!ex.is_active) return false;
  if (ex.allowed_all || ex.access_type === 'all') return true;
  if (ex.access_type === 'class') return classIn(ex.allowed_classes, stu.className);
  if (ex.access_type === 'grade') return list(ex.allowed_grades).map(Number).includes(gradeOf(stu));
  return list(ex.allowed_students).includes(stu.studentId);
}

function canSeeGrade(g, stu, settings) {
  const cfg = (settings.curriculumGradeAccess || {})[g] || {};
  return Boolean(cfg.allowAllStudents) ||
    gradeOf(stu) === g ||
    list(stu.extraAllowedGrades).map(Number).includes(g) ||
    list(cfg.allowedStudents).includes(stu.studentId) ||
    classIn(cfg.allowedClasses, stu.className);
}

function canSeeHomework(hw, stu, settings) {
  if (!isOpen(hw)) return false;
  if (list(hw.allowedStudents).includes(stu.studentId)) return true;
  if (list(stu.allowedHomeworks).includes(hw.id)) return true;
  if (classIn(hw.allowedClasses, stu.className)) return true;
  if (['class', 'selected', 'student'].includes(hw.accessType)) return false;
  const grades = list(hw.allowedGrades).length ? hw.allowedGrades : [hw.grade || 12];
  return grades.some((g) => canSeeGrade(Number(g), stu, settings));
}

function withoutSolution(hw) {
  const { solutionPdfUrl, solutionFileName, ...rest } = hw;
  if (Array.isArray(rest.pdfVariants)) rest.pdfVariants = rest.pdfVariants.filter((v) => !(v && v.isAnswerPdf));
  return rest;
}

// Bản có updatedAt mới hơn (bằng nhau: bản cập nhật) đè lên bản kia, riêng redemptions gộp theo id
function mergeRecord(base, upd) {
  const updWins = time(upd.updatedAt) >= time(base.updatedAt);
  const out = updWins ? { ...base, ...upd } : { ...upd, ...base };
  const byId = new Map();
  [...list(base.redemptions), ...list(upd.redemptions)].forEach((r) => {
    if (!r || !r.id) return;
    const cur = byId.get(r.id);
    const settled = (x) => x.status !== 'pending';
    const wins = !cur || (settled(r) === settled(cur)
      ? time(r.updatedAt || r.createdAt) > time(cur.updatedAt || cur.createdAt)
      : settled(r));
    if (wins) byId.set(r.id, r);
  });
  out.redemptions = Array.from(byId.values()).sort((a, b) => time(b.createdAt) - time(a.createdAt));
  return out;
}

// Bản ghi của chính mình trả về cho học sinh
function ownRecord(stu) {
  const { password, notes, parentName, ...rest } = stu;
  return { ...rest, phone: maskPhone(stu.phone) };
}

function adminUser(a) {
  return { role: 'admin', username: a.username, fullName: a.fullName, email: a.email, ...(a.id ? { id: a.id } : {}) };
}

function isGraded(sub) {
  const p4 = sub.answers && sub.answers.part4Scores;
  return Boolean(sub.gradedAt || (sub.teacherScore !== undefined && sub.teacherScore !== null) || (isObj(p4) && Object.keys(p4).length));
}

function taoMayChuGia(options) {
  const o = options || {};
  const baseClock = typeof o.now === 'function' ? o.now : () => (o.now === undefined ? Date.now() : new Date(o.now));
  const secret = crypto.randomBytes(16);
  const nhatKy = [];
  const docThang = [];
  let clockShift = 0;
  let ip = '10.0.0.1';
  let offline = false;
  let httpErrors = [];
  let delayMs = 0;

  const now = () => Number(baseClock()) + clockShift;
  const iso = () => new Date(now()).toISOString();

  const settings = { ...(clone(o.settings) || {}) };
  const seedAdmins = [...list(settings.admins), ...list(clone(o.admins))];
  settings.admins = seedAdmins.map((a) => ({ role: 'admin', ...dropPasswords(a) }));

  const db = {
    state: {
      updatedAt: now(),
      deletedIds: [],
      exams: list(clone(o.exams)),
      homeworks: list(clone(o.homeworks)),
      students: dropPasswords(list(clone(o.students))),
      settings
    },
    submissions: new Map(),    // id → { id, student_id, payload, updated_at }
    studentUpdates: new Map(), // mã HS viết hoa → { student_id, payload, updated_at }
    accounts: new Map(),       // 'student:HS901' → { salt, hash, weak, changedAt, lastLoginAt }
    sessions: new Map(),       // SHA-256 của token → { role, id, expiresAt }
    failures: [],              // { key, ip, at } các lần sai mật khẩu
    writes: [],                // { id, at } các lần học sinh ghi bài
    history: [],               // { at, state } bản cũ trước khi ghi đè
    tickets: new Map(),        // tên tệp → hạn được tải lên
    files: new Map(),          // tên tệp → { type, body }
    studentIds: new Set(),     // mọi mã học sinh từng có, để lọc deletedIds
    rev: 0                     // tăng sau mỗi lần ghi
  };

  // --- TÀI KHOẢN & PHIÊN ---
  function setPassword(role, id, pass) {
    const salt = crypto.randomBytes(8).toString('hex');
    const old = db.accounts.get(accountKey(role, id));
    db.accounts.set(accountKey(role, id), {
      salt,
      hash: sha256(`${salt}:${pass}`),
      weak: Boolean(weakness(role, id, pass)),
      changedAt: now(),
      lastLoginAt: old ? old.lastLoginAt : null
    });
  }

  function checkPassword(key, pass) {
    const acc = db.accounts.get(key) || { salt: 'x', hash: '' }; // không có tài khoản vẫn băm một lần
    return sha256(`${acc.salt}:${pass}`) === acc.hash;
  }

  function dropSessions(role, id, exceptKey) {
    db.sessions.forEach((s, key) => {
      if (key !== exceptKey && accountKey(s.role, s.id) === accountKey(role, id)) db.sessions.delete(key);
    });
  }

  function dropAccount(role, id) {
    db.accounts.delete(accountKey(role, id));
    dropSessions(role, id);
  }

  function studentRecord(id) {
    const base = db.state.students.find((s) => up(s.studentId) === up(id));
    const row = db.studentUpdates.get(up(id));
    return base && row ? mergeRecord(base, row.payload) : base;
  }

  function findPerson(role, id) {
    return role === 'admin' ? db.state.settings.admins.find((a) => up(a.username) === up(id)) : studentRecord(id);
  }

  function sessionOf(token) {
    const key = sha256(token || '');
    const s = db.sessions.get(key);
    if (!s) return null;
    const person = findPerson(s.role, s.id);
    if (s.expiresAt <= now() || !person || isLocked(person)) {
      db.sessions.delete(key);
      return null;
    }
    // Tự gia hạn, nhiều nhất mỗi giờ một lần
    const full = now() + SESSION_TTL[s.role];
    if (s.expiresAt < full - HOUR) s.expiresAt = full;
    return { ...s, key, person };
  }

  // Số giây còn bị khóa vì thử sai quá nhiều, 0 là không bị khóa
  function lockedSeconds(key) {
    const rules = [
      { max: 8, span: 10 * MINUTE, match: (f) => f.key === key && f.ip === ip },
      { max: 100, span: HOUR, match: (f) => f.key === key },
      { max: 150, span: 10 * MINUTE, match: (f) => f.ip === ip }
    ];
    return rules.reduce((wait, { max, span, match }) => {
      const recent = db.failures.filter((f) => match(f) && f.at > now() - span);
      if (recent.length < max) return wait;
      return Math.max(wait, Math.ceil((recent[recent.length - max].at + span - now()) / 1000));
    }, 0);
  }

  function saved() {
    db.rev += 1;
  }

  // Tính từ nội dung, nên bài thử sửa thẳng db.state thì máy khách vẫn thấy có thay đổi
  function version() {
    return sha256(JSON.stringify([
      db.rev,
      db.state,
      Array.from(db.submissions.values(), (r) => [r.id, r.updated_at]),
      Array.from(db.studentUpdates.values()),
      Array.from(db.accounts, ([key, a]) => [key, a.changedAt])
    ])).slice(0, 16);
  }

  // --- DỮ LIỆU TRẢ VỀ THEO VAI TRÒ ---
  function payloads(rows) {
    return rows.map((r) => r.payload).sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')));
  }

  function adminView(me) {
    const { deletedIds, exams, homeworks, students, settings: cfg } = db.state;
    const accounts = {};
    const add = (role, id) => {
      const a = db.accounts.get(accountKey(role, id));
      accounts[accountKey(role, id)] = a
        ? { has: true, weak: a.weak, changedAt: a.changedAt, lastLoginAt: a.lastLoginAt }
        : { has: false, weak: false, changedAt: null, lastLoginAt: null };
    };
    students.forEach((s) => add('student', s.studentId));
    cfg.admins.forEach((a) => add('admin', a.username));
    return dropPasswords({
      deletedIds,
      exams,
      homeworks,
      students,
      settings: cfg,
      submissions: payloads(Array.from(db.submissions.values())),
      studentUpdates: Array.from(db.studentUpdates.values()),
      accounts,
      me: adminUser(me.person)
    });
  }

  function peerCode(...parts) {
    return `AN-${crypto.createHmac('sha256', secret).update(parts.join('|')).digest('hex').slice(0, 16)}`;
  }

  function peerView(stu, exams) {
    const cfg = db.state.settings;
    const out = { students: [], submissions: [] };
    if (cfg.allowStudentViewClassBoard !== true || cfg.allowStudentViewOwnScore === false) return out;
    const showNames = cfg.anonymizeOtherStudents === false;
    const inScope = cfg.studentCompareScope === 'class'
      ? (s) => classIn([s.className], stu.className)
      : (s) => gradeOf(s) === gradeOf(stu);
    db.state.students.filter((s) => up(s.studentId) !== up(stu.studentId) && inScope(s)).forEach(({ studentId }) => {
      const peer = studentRecord(studentId);
      const code = peerCode(up(studentId));
      out.students.push({
        studentId: code,
        fullName: showNames ? peer.fullName || '' : '',
        nickname: showNames ? peer.nickname || '' : '',
        grade: gradeOf(peer),
        className: peer.className || '',
        status: 'active',
        _peer: true
      });
      const subs = payloads(Array.from(db.submissions.values()).filter((r) => up(r.student_id) === up(studentId)));
      exams.forEach((ex) => {
        const latest = subs.find((p) => p.examId === ex.id);
        if (!latest || !latest.scoreResult) return;
        const { totalScore, maxTotal, percentage } = latest.scoreResult;
        out.submissions.push({
          id: peerCode(up(studentId), ex.id),
          studentId: code,
          examId: ex.id,
          submittedAt: '',
          scoreResult: { totalScore, maxTotal, percentage },
          _peer: true
        });
      });
    });
    return out;
  }

  function studentView(me) {
    const { state } = db;
    const stu = me.person;
    const onlyMe = (ids) => list(ids).filter((x) => x === stu.studentId);
    const mine = payloads(Array.from(db.submissions.values()).filter((r) => up(r.student_id) === up(stu.studentId)));
    const submitted = new Set(mine.flatMap((p) => [p.examId, p.homeworkId]).filter(Boolean));

    const exams = state.exams.filter((ex) => canTakeExam(ex, stu) || submitted.has(ex.id)).map((ex) => {
      const { solution_pdf_url, solution_pdf_name, ...rest } = ex;
      const hidden = ex.allow_view_answers === false || state.settings.allowStudentViewAnswers === false;
      return { ...(hidden ? rest : ex), allowed_students: onlyMe(ex.allowed_students) };
    });
    const homeworks = state.homeworks.filter((hw) => canSeeHomework(hw, stu, state.settings) || submitted.has(hw.id))
      .map((hw) => ({ ...(hw.allowViewSolution === false ? withoutSolution(hw) : hw), allowedStudents: onlyMe(hw.allowedStudents) }));

    const { admins, ...cfg } = state.settings;
    if (isObj(cfg.curriculumGradeAccess)) {
      cfg.curriculumGradeAccess = Object.fromEntries(Object.entries(cfg.curriculumGradeAccess)
        .map(([g, c]) => [g, { ...c, allowedStudents: onlyMe(c && c.allowedStudents) }]));
    }

    const isStudentId = (id) => db.studentIds.has(up(id)) || /^HS\d+$/i.test(id);
    const record = ownRecord(stu);
    const peers = peerView(stu, exams);
    return dropPasswords({
      deletedIds: state.deletedIds.filter((id) => !isStudentId(id)),
      exams,
      homeworks,
      students: [record, ...peers.students],
      settings: cfg,
      submissions: [...mine, ...peers.submissions],
      me: record
    });
  }

  // Phần "Nội dung web" người chưa đăng nhập được thấy, giống kt_public trên máy chủ
  function publicContent(nd) {
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const out = {};
    ['v', 'capNhat'].forEach((k) => { if (nd[k] != null) out[k] = nd[k]; });
    ['thuongHieu', 'trangVao', 'lienHe'].forEach((k) => { if (isObj(nd[k])) out[k] = nd[k]; });
    if (Array.isArray(nd.menu)) out.menu = nd.menu.filter((m) => isObj(m) && m.hien !== false);
    out.thongBao = list(nd.thongBao)
      .filter((t) => isObj(t) && t.hien !== false && (t.cho === 'khach' || (t.cho === 'tatca' && !list(t.khoi).length && !list(t.lop).length)))
      .filter((t) => (!t.tu || t.tu <= today) && (!t.den || t.den >= today))
      .map(({ khoi, lop, ...rest }) => rest);
    return dropPasswords(out);
  }

  // --- CÁC HÀM (mục 3) ---
  const rpc = {
    kt_public() {
      const { exams, homeworks, settings: cfg, updatedAt } = db.state;
      const open = homeworks.filter(isOpen);
      const isHomework = (hw) => hw.itemKind === 'homework' || hw.hwMode === 'photo' || hw.hwMode === 'interactive';
      const access = {};
      Object.entries(cfg.curriculumGradeAccess || {}).forEach(([g, c]) => {
        access[g] = { grade: Number(c.grade || g), allowPublic: Boolean(c.allowPublic), allowAllStudents: Boolean(c.allowAllStudents) };
      });
      const homeworkCount = open.filter(isHomework).length;
      return {
        ok: true,
        updatedAt,
        counts: {
          exams: exams.filter((ex) => ex.is_active !== false).length,
          homeworks: homeworkCount,
          documents: open.length - homeworkCount
        },
        settings: {
          requireStudentLoginForDocs: cfg.requireStudentLoginForDocs !== false,
          curriculumGradeAccess: access,
          warnOnExitExam: cfg.warnOnExitExam,
          warnOnScreenshot: cfg.warnOnScreenshot,
          ...(isObj(cfg.noiDungWeb) ? { noiDungWeb: publicContent(cfg.noiDungWeb) } : {})
        },
        homeworks: cfg.requireStudentLoginForDocs !== false ? [] : open
          .filter((hw) => (access[Number(hw.grade || 12)] || {}).allowPublic && (hw.allowedAll || hw.accessType === 'all' || hw.accessType === 'grade'))
          .map((hw) => {
            const { allowedStudents, allowedClasses, part1, part2, part3, part4, ...rest } = withoutSolution(hw);
            return dropPasswords(rest);
          })
      };
    },

    kt_login({ p_role: role, p_id: id, p_pass: pass }) {
      if (!SESSION_TTL[role]) return no('invalid', { reason: 'role' });
      const key = accountKey(role, id);
      const retryAfter = lockedSeconds(key);
      if (retryAfter) return no('locked', { retryAfter });
      const person = findPerson(role, id);
      if (!checkPassword(key, pass) || !person) {
        db.failures.push({ key, ip, at: now() });
        return no('wrong');
      }
      db.failures = db.failures.filter((f) => !(f.key === key && f.ip === ip));
      // Chỉ người biết đúng mật khẩu mới được biết tài khoản đang bị khóa
      if (isLocked(person)) return no('inactive');
      const token = crypto.randomBytes(32).toString('hex');
      const expiresAt = now() + SESSION_TTL[role];
      const account = db.accounts.get(key);
      account.lastLoginAt = now();
      const realId = role === 'admin' ? person.username : person.studentId;
      db.sessions.set(sha256(token), { role, id: realId, expiresAt });
      return {
        ok: true,
        token,
        role,
        expiresAt,
        mustChange: account.weak,
        user: dropPasswords(role === 'admin' ? adminUser(person) : ownRecord(person))
      };
    },

    kt_logout({ p_token: token }) {
      db.sessions.delete(sha256(token || ''));
      return { ok: true };
    },

    kt_pull({ p_state_only: stateOnly, p_since: since }, me) {
      const v = version();
      if (since && since === v) return { ok: true, same: true, version: v };
      const out = {
        ok: true,
        role: me.role,
        version: v,
        updatedAt: db.state.updatedAt,
        ...(me.role === 'admin' ? adminView(me) : studentView(me)),
        expiresAt: me.expiresAt
      };
      if (stateOnly) delete out.submissions;
      return out;
    },

    kt_push_state({ p_state: input }, me) {
      if (!isObj(input)) return no('invalid', { reason: 'state' });
      const old = db.state;
      if (!list(input.students).length && old.students.length > 5) return no('invalid', { reason: 'empty' });
      const pick = (key) => (Array.isArray(input[key]) ? input[key] : old[key]);
      const students = pick('students').filter((s) => s && s.studentId);
      const cfg = isObj(input.settings) ? { ...input.settings } : { ...old.settings };
      cfg.admins = list(cfg.admins).filter((a) => a && a.username);
      if (!cfg.admins.length) cfg.admins = old.settings.admins;
      // Người đang gọi không bao giờ bị mất tài khoản, kể cả khi danh sách gửi lên thiếu mình
      if (!cfg.admins.some((a) => up(a.username) === up(me.id))) cfg.admins = [...cfg.admins, me.person];

      let quota = 25;
      const adopt = (role, id, pass) => {
        if (!pass || quota <= 0 || db.accounts.has(accountKey(role, id))) return;
        quota -= 1;
        setPassword(role, id, pass);
      };
      cfg.admins.forEach((a) => adopt('admin', a.username, a.password));
      students.forEach((s) => adopt('student', s.studentId, s.password));

      const last = db.history[db.history.length - 1];
      if (!last || now() - last.at >= 10 * MINUTE) db.history = [...db.history, { at: now(), state: old }].slice(-30);
      db.state = dropPasswords({
        updatedAt: Number(input.updatedAt) || now(),
        deletedIds: pick('deletedIds').map(String),
        exams: pick('exams'),
        homeworks: pick('homeworks'),
        students,
        settings: cfg
      });

      const kept = new Set(students.map((s) => up(s.studentId)));
      students.forEach((s) => db.studentIds.add(up(s.studentId)));
      db.state.deletedIds.filter((id) => !kept.has(up(id))).forEach((id) => dropAccount('student', id));
      students.filter((s) => isLocked(studentRecord(s.studentId))).forEach((s) => dropSessions('student', s.studentId));
      const adminKept = new Set(cfg.admins.map((a) => up(a.username)));
      list(old.settings.admins).filter((a) => !adminKept.has(up(a.username))).forEach((a) => dropAccount('admin', a.username));
      saved();
      return {
        ok: true,
        updatedAt: db.state.updatedAt,
        version: version(),
        noPassword: students.filter((s) => !db.accounts.has(accountKey('student', s.studentId))).map((s) => s.studentId)
      };
    },

    kt_submit({ p_submission: input }, me) {
      if (!isObj(input) || !input.id || !input.examId) return no('invalid', { reason: 'submission' });
      const id = String(input.id);
      const old = db.submissions.get(id);
      const payload = dropPasswords(input);
      if (me.role === 'student') {
        const sid = me.person.studentId;
        if (Buffer.byteLength(JSON.stringify(input)) > MAX_SUBMISSION_BYTES) return no('toolarge');
        db.writes = db.writes.filter((w) => w.at > now() - DAY);
        if (db.writes.filter((w) => w.id === up(sid)).length >= MAX_WRITES_PER_DAY) return no('invalid', { reason: 'limit' });
        if (old && up(old.student_id) !== up(sid)) return no('forbidden');
        if (old && isGraded(old.payload)) return { ok: true, id, version: version(), kept: true };
        db.writes.push({ id: up(sid), at: now() });

        const realComment = payload.teacherComment && Array.from(db.submissions.values()).some((r) =>
          up(r.student_id) === up(sid) && r.payload.examId === payload.examId && r.payload.teacherComment === payload.teacherComment);
        if (!realComment) delete payload.teacherComment;
        delete payload.teacherScore;
        delete payload.gradedAt;
        if (isObj(payload.answers)) delete payload.answers.part4Scores;
        payload.studentId = sid;
        payload.studentName = me.person.fullName || '';
      } else if (!payload.studentId) {
        return no('invalid', { reason: 'submission' });
      }
      db.submissions.set(id, { id, student_id: payload.studentId, payload, updated_at: payload.updatedAt || iso() });
      saved();
      return { ok: true, id, version: version() };
    },

    kt_student_update({ p_payload: input }, me) {
      if (!isObj(input)) return no('invalid', { reason: 'payload' });
      const reply = (id) => {
        const record = studentRecord(id);
        return { ok: true, student: dropPasswords(me.role === 'admin' ? record : ownRecord(record)), version: version() };
      };
      const save = (id, payload) => {
        db.studentUpdates.set(up(id), { student_id: id, payload, updated_at: payload.updatedAt || iso() });
        saved();
      };
      if (me.role === 'admin') {
        const target = db.state.students.find((s) => up(s.studentId) === up(input.studentId));
        if (!target) return no('invalid', { reason: 'notfound' });
        save(target.studentId, dropPasswords(input));
        return reply(target.studentId);
      }

      const stu = me.person;
      const next = { studentId: stu.studentId, nickname: stu.nickname || '', phone: stu.phone || '', redemptions: list(stu.redemptions) };
      if (typeof input.nickname === 'string') next.nickname = input.nickname.trim().slice(0, 40);
      if (typeof input.phone === 'string' && !input.phone.includes('•')) next.phone = input.phone.trim().slice(0, 20);
      const known = new Set(next.redemptions.map((r) => String(r.id)));
      const added = [];
      let pending = next.redemptions.filter((r) => r.status === 'pending').length;
      list(input.redemptions).forEach((r) => {
        const cost = Number(r && r.cost);
        if (!r || !r.id || known.has(String(r.id)) || !Number.isInteger(cost) || cost < 1 || cost > 100000 || pending >= 20) return;
        known.add(String(r.id));
        pending += 1;
        added.push({ id: String(r.id), rewardId: r.rewardId, rewardTitle: r.rewardTitle, cost, status: 'pending', createdAt: r.createdAt || iso(), updatedAt: iso() });
      });
      const changed = added.length || next.nickname !== (stu.nickname || '') || next.phone !== (stu.phone || '');
      if (changed) save(stu.studentId, clone({ ...next, redemptions: [...added, ...next.redemptions], updatedAt: iso() }));
      return reply(stu.studentId);
    },

    kt_delete_student_update({ p_student_id: id }) {
      if (db.studentUpdates.delete(up(id))) saved();
      return { ok: true };
    },

    kt_change_password({ p_old: oldPass, p_new: newPass }, me) {
      const key = accountKey(me.role, me.id);
      const retryAfter = lockedSeconds(key);
      if (retryAfter) return no('locked', { retryAfter });
      if (!checkPassword(key, oldPass)) {
        db.failures.push({ key, ip, at: now() });
        return no('wrong');
      }
      const bad = weakness(me.role, me.id, newPass);
      const reason = bad === 'short' ? bad : (oldPass === newPass ? 'same' : bad);
      if (reason) return no('invalid', { reason });
      setPassword(me.role, me.id, newPass);
      dropSessions(me.role, me.id, me.key);
      saved();
      return { ok: true };
    },

    kt_set_passwords({ p_items: items }, me) {
      if (!Array.isArray(items)) return no('invalid', { reason: 'items' });
      if (items.length > 20) return no('invalid', { reason: 'toomany' });
      const failed = [];
      items.forEach((it) => {
        const { role, id, password } = it || {};
        const reason = SESSION_TTL[role] && findPerson(role, id) ? weakness(role, id, password) : 'notfound';
        if (reason) {
          failed.push({ role, id, reason });
          return;
        }
        setPassword(role, id, password);
        dropSessions(role, id, me.key);
      });
      const done = items.length - failed.length;
      if (done) saved();
      return { ok: true, done, failed };
    },

    kt_upload_ticket({ p_names: names }) {
      if (!Array.isArray(names) || !names.length) return no('invalid', { reason: 'name' });
      if (names.length > 50) return no('invalid', { reason: 'toomany' });
      if (!names.every((n) => /^[A-Za-z0-9_.-]{5,180}$/.test(n))) return no('invalid', { reason: 'name' });
      const expiresAt = now() + 20 * MINUTE;
      names.forEach((n) => db.tickets.set(n, expiresAt));
      return { ok: true, expiresAt };
    },

    // Tự tra phiên: không gia hạn, và phân biệt tài khoản bị khóa với phiên hỏng
    kt_me({ p_token: token }) {
      const s = db.sessions.get(sha256(token || ''));
      const person = s && s.expiresAt > now() ? findPerson(s.role, s.id) : null;
      if (!person) return no('session');
      if (isLocked(person)) return no('inactive');
      const base = { ok: true, role: s.role, id: s.id, name: person.fullName || '' };
      if (s.role === 'admin') return { ...base, expiresAt: s.expiresAt };
      return { ...base, className: person.className || '', grade: String(knownGrade(person) || ''), expiresAt: s.expiresAt };
    }
  };

  // Tên tham số lạ hoặc thiếu tham số bắt buộc: trả câu mô tả, đúng thì trả ''
  function badCall(name, args) {
    const spec = Object.prototype.hasOwnProperty.call(PARAMS, name) ? PARAMS[name] : null;
    if (!spec) return `không có hàm ${name}`;
    const names = spec.map((p) => p.replace('?', ''));
    const extra = Object.keys(args).filter((k) => !names.includes(k));
    const missing = spec.filter((p) => !p.endsWith('?') && !(p in args));
    return extra.length || missing.length ? `hàm ${name} thừa [${extra}] thiếu [${missing}]` : '';
  }

  function run(name, args) {
    const withToken = PARAMS[name].includes('p_token') && name !== 'kt_logout' && name !== 'kt_me';
    const me = withToken ? sessionOf(args.p_token) : null;
    let result;
    if (withToken && !me) result = no('session');
    else if (ADMIN_ONLY.has(name) && me.role !== 'admin') result = no('forbidden');
    else result = rpc[name](args, me);
    nhatKy.push({ ham: name, ok: result.ok, ...(result.error ? { error: result.error } : {}) });
    return clone(result);
  }

  function goi(name, args) {
    const clean = clone(args || {});
    const problem = badCall(name, clean);
    if (problem) throw new Error(`Máy chủ giả: ${problem}`);
    return run(name, clean);
  }

  // --- HTTP ---
  function reply(status, data) {
    return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  }

  // Supabase Storage trả HTTP 400 cho hầu hết lỗi, mã thật nằm trong thân
  function storageError(code, message) {
    const names = { 403: 'Unauthorized', 404: 'not_found', 409: 'Duplicate' };
    return reply(400, { statusCode: String(code), error: names[code], message });
  }

  async function handleStorage(method, path, body, headers) {
    const denied = () => storageError(403, 'new row violates row-level security policy');
    const allowed = (name) => (db.tickets.get(name) || 0) > now(); // như kt_ticket_ok
    const publicName = path.startsWith(`public/${BUCKET}/`) ? path.slice(`public/${BUCKET}/`.length) : '';
    if (publicName && (method === 'GET' || method === 'HEAD')) {
      const file = db.files.get(publicName);
      return file
        ? new Response(method === 'HEAD' ? null : file.body, { status: 200, headers: { 'Content-Type': file.type } })
        : storageError(404, 'Object not found');
    }
    if (path === BUCKET && method === 'DELETE') {
      const names = list(JSON.parse(body.toString() || '{}').prefixes).filter((n) => allowed(n) && db.files.delete(n));
      return reply(200, names.map((name) => ({ name })));
    }
    if (!path.startsWith(`${BUCKET}/`)) return denied();
    const name = path.slice(BUCKET.length + 1);
    if (method === 'DELETE') {
      return allowed(name) && db.files.delete(name)
        ? reply(200, { message: 'Successfully deleted' })
        : storageError(404, 'Object not found');
    }
    if (method !== 'POST' && method !== 'PUT') return storageError(404, 'Object not found');
    if (!allowed(name)) return denied();
    if (method === 'POST' && db.files.has(name) && headers.get('x-upsert') !== 'true') {
      return storageError(409, 'The resource already exists');
    }
    db.files.set(name, { type: headers.get('content-type') || 'application/octet-stream', body });
    return reply(200, { Key: `${BUCKET}/${name}` });
  }

  async function handle(method, href, body, headers) {
    const url = new URL(href, 'https://may-chu.test');
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith('/storage/v1/object/')) {
      return handleStorage(method, path.slice('/storage/v1/object/'.length), body, headers);
    }
    if (!path.startsWith('/rest/v1/')) return reply(404, { message: 'Not found' });
    if (!headers.get('apikey')) return reply(401, { message: 'No API key found in request' });
    const name = path.slice('/rest/v1/'.length);
    if (!name.startsWith('rpc/')) {
      docThang.push({ method, url: url.pathname + url.search });
      return reply(401, { code: '42501', message: `permission denied for table ${name}` });
    }
    if (method !== 'POST') return reply(405, { message: 'Method not allowed' });
    let args;
    try {
      args = JSON.parse(body.toString() || '{}');
    } catch (_) {
      return reply(400, { code: 'PGRST102', message: 'Empty or invalid json' });
    }
    const problem = badCall(name.slice(4), args);
    return problem ? reply(404, { code: 'PGRST202', message: problem }) : reply(200, run(name.slice(4), args));
  }

  function wait(ms, signal) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener('abort', () => {
          clearTimeout(timer);
          reject(new DOMException('This operation was aborted', 'AbortError'));
        }, { once: true });
      }
    });
  }

  async function fetchGia(input, init) {
    const opt = init || {};
    const signal = opt.signal;
    if (signal && signal.aborted) throw new DOMException('This operation was aborted', 'AbortError');
    if (offline === true) throw new TypeError('Failed to fetch');
    // Chốt sự cố ngay lúc gửi: bài thử đặt lại lamCham/matMang sau đó thì chỉ ảnh hưởng các lượt gọi sau
    const status = httpErrors.shift();
    const lateMs = delayMs;
    const lost = offline === 'traLoi';
    const body = Buffer.from(await new Response(opt.body === undefined ? null : opt.body).arrayBuffer());
    const res = status
      ? reply(status, { message: `HTTP ${status}` })
      : await handle(String(opt.method || 'GET').toUpperCase(), String((input && input.url) || input), body, new Headers(opt.headers || {}));
    if (lateMs) await wait(lateMs, signal);
    if (lost) throw new TypeError('Failed to fetch');
    return res;
  }

  // --- NẠP DỮ LIỆU BAN ĐẦU (mật khẩu chữ thường được băm ngay, không giữ lại) ---
  list(o.students).forEach((s) => {
    db.studentIds.add(up(s.studentId));
    if (s.password) setPassword('student', s.studentId, s.password);
  });
  seedAdmins.forEach((a) => { if (a.password) setPassword('admin', a.username, a.password); });
  list(clone(o.submissions)).forEach((p) => {
    db.submissions.set(String(p.id), { id: String(p.id), student_id: p.studentId, payload: dropPasswords(p), updated_at: p.updatedAt || p.submittedAt || iso() });
  });
  list(clone(o.studentUpdates)).forEach((row) => {
    const payload = dropPasswords(row.payload || row);
    const id = row.student_id || payload.studentId;
    db.studentUpdates.set(up(id), { student_id: id, payload, updated_at: row.updated_at || payload.updatedAt || iso() });
  });

  return {
    fetch: fetchGia,
    db,
    goi,
    nhatKy,
    docThang,
    matMang(kind = true) { offline = kind; },
    loiHttp(status, times = 1) { httpErrors = Array(times).fill(status); },
    lamCham(ms) { delayMs = Number(ms) || 0; },
    tuaGio(ms) { clockShift += Number(ms) || 0; },
    doiMang(address) { ip = String(address); },
    hetPhien(id) {
      db.sessions.forEach((s) => {
        if (id === undefined || up(s.id) === up(id) || accountKey(s.role, s.id).toUpperCase() === up(id)) s.expiresAt = now() - 1;
      });
    }
  };
}

module.exports = { taoMayChuGia };
