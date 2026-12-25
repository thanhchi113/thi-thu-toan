/**
 * KT — cổng gọi máy chủ qua các hàm RPC (thay cho đọc/ghi thẳng bảng) và giữ phiên đăng nhập trên máy.
 * Mọi hàm mạng trả Promise và không bao giờ ném lỗi: hỏng mạng/HTTP thì nhận { ok:false, error:'network', status }.
 * Biến toàn cục KT (trình duyệt) và module.exports (Node). Không ghi mật khẩu hay mã phiên ra nhật ký.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.KT = factory(root);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const SESSION_KEY = 'thpt_session';
  const DAY_MS = 24 * 60 * 60 * 1000;
  const SESSION_TTL = { student: 30 * DAY_MS, admin: 7 * DAY_MS };
  const PASSWORD_BATCH = 20;
  const TICKET_BATCH = 50;

  const cfg = { url: '', key: '', fetchImpl: null, timeoutMs: 20000, bigTimeoutMs: 60000 };

  function configure(options) {
    const o = options || {};
    if (o.url !== undefined) cfg.url = String(o.url || '').replace(/\/+$/, '');
    if (o.key !== undefined) cfg.key = String(o.key || '');
    if ('fetchImpl' in o) cfg.fetchImpl = typeof o.fetchImpl === 'function' ? o.fetchImpl : null;
    if (Number(o.timeoutMs) > 0) cfg.timeoutMs = Number(o.timeoutMs);
    if (Number(o.bigTimeoutMs) > 0) cfg.bigTimeoutMs = Number(o.bigTimeoutMs);
  }

  // --- PHIÊN ĐĂNG NHẬP ---
  let memSession = null;   // bản trong RAM, dùng khi localStorage không có hoặc không ghi được
  let memOnly = false;     // lần ghi gần nhất không vào được localStorage
  let tabSession = null;   // phiên mà chính trang (tab) này đang dùng; null khi đã hết hạn hoặc đăng xuất
  let tabUser = null;      // người mà tab này phục vụ, giữ cả sau khi hết phiên, chỉ đổi khi đăng nhập ngay tại tab này
  let versions = { token: '', full: null, state: null };
  const expiredListeners = new Set();

  function getStorage() {
    try {
      return (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null;
    } catch (_) {
      return null; // trình duyệt chặn bộ nhớ
    }
  }

  function parseSession(text) {
    try {
      const s = JSON.parse(text || 'null');
      const valid = s && typeof s.token === 'string' && s.token && (s.role === 'student' || s.role === 'admin');
      return valid ? { token: s.token, role: s.role, id: String(s.id || ''), expiresAt: Number(s.expiresAt) } : null;
    } catch (_) {
      return null;
    }
  }

  // Bản ghi đang lưu, chưa xét hạn
  function readSession() {
    const store = memOnly ? null : getStorage();
    if (!store) return memSession;
    try {
      return parseSession(store.getItem(SESSION_KEY));
    } catch (_) {
      return memSession;
    }
  }

  function writeSession(s) {
    memSession = s;
    memOnly = true;
    const store = getStorage();
    if (!store) return;
    const text = JSON.stringify(s);
    try {
      store.setItem(SESSION_KEY, text);
      memOnly = false;
    } catch (_) {
      // Bộ nhớ đầy: bỏ bản cũ kẻo lần mở sau đọc nhầm phiên khác, rồi thử lại một lần
      try {
        store.removeItem(SESSION_KEY);
        store.setItem(SESSION_KEY, text);
        memOnly = false;
      } catch (_) {}
    }
  }

  // Có token: chỉ xoá đúng phiên đó (tab khác có thể đã lưu phiên mới). Không có: xoá hết.
  function removeSession(token) {
    if (!token || (memSession && memSession.token === token)) {
      memSession = null;
      memOnly = false;
    }
    const store = getStorage();
    if (!store) return;
    try {
      const saved = parseSession(store.getItem(SESSION_KEY));
      if (!token || !saved || saved.token === token) store.removeItem(SESSION_KEY);
    } catch (_) {}
  }

  // Tab khác đăng nhập tài khoản khác thì phiên đang lưu không phải của tab này: coi như không có, cả đọc lẫn ghi,
  // kẻo dữ liệu hai người trộn vào nhau trên máy dùng chung. Mở lại trang thì nhận phiên đó bình thường.
  function isMine(s) {
    return !tabUser || samePerson(s, tabUser);
  }

  function session() {
    const s = readSession();
    if (!s || !(s.expiresAt > Date.now()) || !isMine(s)) return null;
    if (!tabUser) tabUser = tabSession = s;
    return { ...s };
  }

  function clearSession() {
    const s = readSession();
    if (!s || isMine(s)) removeSession();
    tabSession = null;
    versions = { token: '', full: null, state: null };
  }

  function onExpired(fn) {
    if (typeof fn === 'function') expiredListeners.add(fn);
    return () => expiredListeners.delete(fn);
  }

  function sameId(a, b) {
    return String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase();
  }

  function samePerson(a, b) {
    return a.role === b.role && sameId(a.id, b.id);
  }

  function announceExpired(s) {
    removeSession(s.token);
    tabUser = s;
    tabSession = null;
    versions = { token: '', full: null, state: null };
    Array.from(expiredListeners).forEach((fn) => {
      try { fn(s.role); } catch (_) {}
    });
  }

  // Phiên dùng cho một lượt gọi. Trả null khi chưa đăng nhập, đã quá hạn, hoặc tab khác đã đổi sang tài khoản khác
  function acquireSession() {
    const s = session();
    if (s) {
      tabSession = s;
      if (versions.token !== s.token) versions = { token: s.token, full: null, state: null };
      return s;
    }
    const saved = readSession();
    const lapsed = tabSession || (saved && isMine(saved) ? saved : null);
    if (lapsed) announceExpired(lapsed);
    return null;
  }

  // Máy chủ từ chối phiên s: báo một lần, trừ khi đã báo, đã chủ động đăng xuất, hoặc đã có phiên mới hơn
  function rejectSession(s) {
    const saved = readSession();
    if (saved && saved.token !== s.token) return;
    if (!tabSession || tabSession.token !== s.token) return;
    announceExpired(s);
  }

  // Máy chủ vừa nhận phiên mà theo đồng hồ máy thì đã quá hạn: đồng hồ máy chạy nhanh, tính lại hạn theo giờ máy
  function localExpiry(role, expiresAt) {
    const t = Number(expiresAt);
    return t > Date.now() ? t : Date.now() + SESSION_TTL[role];
  }

  function renewSession(token, expiresAt) {
    const s = readSession();
    if (!s || s.token !== token) return;
    const next = localExpiry(s.role, expiresAt);
    if (next === s.expiresAt) return;
    writeSession({ ...s, expiresAt: next });
    if (tabSession && tabSession.token === token) tabSession = { ...s, expiresAt: next };
  }

  // --- GỌI MÁY CHỦ ---
  // Dữ liệu của giáo viên có thể tới vài chục MB: còn nhận được từng đoạn thì chưa tính là hết giờ
  async function readJson(res, keepAlive) {
    if (res.body && typeof res.body.getReader === 'function' && typeof TextDecoder === 'function') {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let text = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += decoder.decode(value, { stream: true });
        keepAlive();
      }
      return JSON.parse(text + decoder.decode());
    }
    return typeof res.json === 'function' ? res.json() : JSON.parse(await res.text());
  }

  function rpc(name, args, big) {
    let body = '';
    try {
      body = JSON.stringify(args || {});
    } catch (_) {
      return Promise.resolve({ ok: false, error: 'invalid', reason: 'json' });
    }
    // Bài có ảnh gửi qua mạng yếu: cứ 50 KB cho thêm 1 giây
    const limit = big ? cfg.bigTimeoutMs + Math.floor(body.length / 50000) * 1000 : cfg.timeoutMs;

    return new Promise((resolve) => {
      let status = 0;
      let timer = null;
      let settled = false;
      const finish = (result) => {
        settled = true;
        clearTimeout(timer);
        resolve(result);
      };
      const fail = (extra) => finish({ ok: false, error: 'network', status, ...extra });

      const doFetch = cfg.fetchImpl || (typeof fetch === 'function' ? fetch : null);
      if (!doFetch || !cfg.url) {
        fail();
        return;
      }
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const startTimer = () => {
        clearTimeout(timer);
        if (settled) return;
        timer = setTimeout(() => {
          fail({ timeout: true });
          if (ctrl) ctrl.abort();
        }, limit);
      };
      startTimer();

      (async () => {
        try {
          const res = await doFetch(`${cfg.url}/rest/v1/rpc/${name}`, {
            method: 'POST',
            headers: {
              apikey: cfg.key,
              Authorization: `Bearer ${cfg.key}`,
              'Content-Type': 'application/json'
            },
            body,
            cache: 'no-store',
            credentials: 'omit',
            signal: ctrl ? ctrl.signal : undefined
          });
          status = Number(res && res.status) || 0;
          if (!res || !res.ok) {
            fail();
            return;
          }
          const data = await readJson(res, startTimer);
          // Trang đăng nhập Wi-Fi công cộng hay trả HTML/JSON lạ kèm mã 200
          if (!data || typeof data !== 'object' || typeof data.ok !== 'boolean' || (!data.ok && !data.error)) {
            fail();
            return;
          }
          finish(data);
        } catch (_) {
          fail();
        }
      })();
    });
  }

  async function callAs(s, name, args, big) {
    const r = await rpc(name, { p_token: s.token, ...args }, big);
    if (r.error === 'session') rejectSession(s);
    return r;
  }

  async function authCall(name, args, big) {
    const s = acquireSession();
    return s ? callAs(s, name, args, big) : { ok: false, error: 'session' };
  }

  // --- CÁC HÀM CHO TRANG WEB ---
  async function login(role, id, pass) {
    const typedId = String(id === undefined || id === null ? '' : id).trim();
    const r = await rpc('kt_login', {
      p_role: String(role || ''),
      p_id: typedId,
      p_pass: String(pass === undefined || pass === null ? '' : pass)
    });
    if (!r.ok) return r;
    const realRole = r.role === 'admin' || r.role === 'student' ? r.role : role;
    const user = r.user || {};
    const s = {
      token: r.token,
      role: realRole,
      id: String((realRole === 'admin' ? user.username : user.studentId) || typedId),
      expiresAt: localExpiry(realRole, r.expiresAt)
    };
    if (!parseSession(JSON.stringify(s))) return { ok: false, error: 'network', status: 200 };
    writeSession(s);
    tabUser = tabSession = s;
    versions = { token: s.token, full: null, state: null };
    return r;
  }

  // Xoá phiên trên máy trước, mất mạng vẫn đăng xuất được
  async function logout() {
    const s = tabSession || readSession();
    if (!s || !isMine(s)) return { ok: true };
    removeSession(s.token);
    tabUser = s;
    tabSession = null;
    versions = { token: '', full: null, state: null };
    const r = await rpc('kt_logout', { p_token: s.token });
    return r.error === 'session' ? { ok: true } : r;
  }

  function publicInfo() {
    return rpc('kt_public', {});
  }

  const runningPulls = new Map();

  function pull(options) {
    const o = options || {};
    const s = acquireSession();
    if (!s) return Promise.resolve({ ok: false, error: 'session' });
    const kind = o.stateOnly ? 'state' : 'full';
    const force = Boolean(o.force);
    const key = `${s.token}|${kind}|${force}`;
    let task = runningPulls.get(key);
    if (!task) {
      task = runPull(s, kind, force).finally(() => runningPulls.delete(key));
      runningPulls.set(key, task);
    }
    return task;
  }

  async function runPull(s, kind, force) {
    const since = force || versions.token !== s.token ? null : versions[kind];
    const r = await rpc('kt_pull', { p_token: s.token, p_state_only: kind === 'state', p_since: since });
    if (r.error === 'session') rejectSession(s);

    // Trong lúc chờ đã đăng nhập lại: dữ liệu vừa về là của phiên cũ, kéo lại theo phiên mới
    const now = session();
    const replaced = tabSession && now && now.token !== s.token && samePerson(now, tabSession);
    if (replaced && (r.error === 'session' || !samePerson(now, s))) {
      return pull({ stateOnly: kind === 'state', force });
    }
    // Đã đăng xuất trong lúc chờ: không trả dữ liệu của người vừa rời máy
    if (!tabSession) return { ok: false, error: 'session' };

    // Chỉ nhớ version của chính kt_pull. Version do kt_submit/kt_push_state trả về có thể đã gồm
    // thay đổi của người khác mà máy này chưa tải, nhớ nó là bỏ sót.
    if (r.ok && r.version && versions.token === s.token) versions[kind] = r.version;
    if (r.ok && r.expiresAt) renewSession(s.token, r.expiresAt);
    return r;
  }

  function pushState(state) {
    return authCall('kt_push_state', { p_state: state }, true);
  }

  async function submit(submission) {
    const s = acquireSession();
    if (!s) return { ok: false, error: 'session' };
    // Máy chủ ghi bài theo người đang đăng nhập, nên bài chờ gửi của em khác phải đợi đúng em đó đăng nhập
    if (s.role === 'student' && submission && submission.studentId && !sameId(submission.studentId, s.id)) {
      return { ok: false, error: 'session', reason: 'other_student' };
    }
    return callAs(s, 'kt_submit', { p_submission: submission }, true);
  }

  async function studentUpdate(payload) {
    const s = acquireSession();
    if (!s) return { ok: false, error: 'session' };
    // Như nộp bài: máy chủ ghi vào hồ sơ của người đang đăng nhập, không theo studentId gửi kèm
    if (s.role === 'student' && payload && payload.studentId && !sameId(payload.studentId, s.id)) {
      return { ok: false, error: 'session', reason: 'other_student' };
    }
    const r = await callAs(s, 'kt_student_update', { p_payload: payload });
    // Trong lúc chờ máy đã đổi người: không trả hồ sơ của người trước
    return r.ok && !(tabSession && samePerson(tabSession, s)) ? { ok: false, error: 'session' } : r;
  }

  function deleteStudentUpdate(id) {
    return authCall('kt_delete_student_update', { p_student_id: String(id || '') });
  }

  async function changePassword(oldPass, newPass) {
    const r = await authCall('kt_change_password', { p_old: String(oldPass || ''), p_new: String(newPass || '') });
    return r.error === 'wrong' && !r.reason ? { ...r, reason: 'old' } : r;
  }

  // done là SỐ tài khoản đã đổi. Mục chưa xong luôn nằm trong failed, kể cả khi mất mạng hay hết phiên giữa chừng.
  async function setPasswords(items) {
    const list = (Array.isArray(items) ? items : []).filter(Boolean)
      .map((it) => ({ role: it.role || 'student', id: it.id, password: it.password }));
    const out = { ok: true, done: 0, failed: [] };
    let misses = 0;
    for (let i = 0; i < list.length; i += PASSWORD_BATCH) {
      const batch = list.slice(i, i + PASSWORD_BATCH);
      const r = await authCall('kt_set_passwords', { p_items: batch });
      if (r.ok) {
        misses = 0;
        const failed = Array.isArray(r.failed) ? r.failed : [];
        out.failed.push(...failed);
        out.done += Array.isArray(r.done) ? r.done.length
          : (typeof r.done === 'number' ? r.done : batch.length - failed.length);
        continue;
      }
      if (out.ok || r.error === 'session') Object.assign(out, r, { done: out.done, failed: out.failed });
      // Hết phiên, không có quyền, hoặc hỏng mạng hai lô liền: gửi tiếp cũng vô ích
      const stop = r.error === 'session' || r.error === 'forbidden' || (r.error === 'network' && ++misses >= 2);
      (stop ? list.slice(i) : batch).forEach(({ role, id }) => {
        out.failed.push({ role, id, reason: r.reason || r.error });
      });
      if (stop) break;
    }
    return out;
  }

  async function uploadTicket(names) {
    const list = Array.from(new Set((Array.isArray(names) ? names : [names]).filter(Boolean).map(String)));
    let out = null;
    for (let i = 0; i === 0 || i < list.length; i += TICKET_BATCH) {
      const r = await authCall('kt_upload_ticket', { p_names: list.slice(i, i + TICKET_BATCH) });
      if (!r.ok) return r;
      if (!out || Number(r.expiresAt) < Number(out.expiresAt)) out = r;
    }
    return out;
  }

  // --- MẬT KHẨU NGẪU NHIÊN ---
  // Bỏ ký tự dễ nhầm (0 o 1 l i q), bỏ chữ hoa cho dễ gõ trên điện thoại, bỏ nguyên âm để không ghép thành từ
  const PASS_LETTERS = 'bcdfghjkmnprstvwxz';
  const PASS_DIGITS = '23456789';
  const PASS_CHARS = PASS_LETTERS + PASS_DIGITS;

  function getCrypto() {
    if (root && root.crypto && typeof root.crypto.getRandomValues === 'function') return root.crypto;
    if (typeof require === 'function') {
      try { return require('crypto').webcrypto || null; } catch (_) {}
    }
    return null;
  }

  // Trả '' khi máy không có bộ sinh ngẫu nhiên an toàn, tuyệt đối không dùng Math.random
  function randomPassword(len) {
    const size = Math.min(64, Math.max(6, Math.floor(Number(len)) || 8));
    const source = getCrypto();
    if (!source) return '';
    // Bỏ byte lẻ ở cuối dải để ký tự nào cũng có xác suất như nhau
    const cap = 256 - (256 % PASS_CHARS.length);
    const buf = new Uint8Array(size * 2);
    for (;;) {
      let out = '';
      while (out.length < size) {
        source.getRandomValues(buf);
        for (let i = 0; i < buf.length && out.length < size; i++) {
          if (buf[i] < cap) out += PASS_CHARS[buf[i] % PASS_CHARS.length];
        }
      }
      if (/[a-z]/.test(out) && /[0-9]/.test(out)) return out;
    }
  }

  // --- CÂU BÁO LỖI ---
  const REASON_TEXT = {
    short: 'Mật khẩu quá ngắn: học sinh cần ít nhất 6 ký tự, giáo viên cần ít nhất 8 ký tự.',
    same: 'Mật khẩu mới trùng với mật khẩu đang dùng. Vui lòng chọn mật khẩu khác.',
    weak: 'Mật khẩu này quá dễ đoán. Vui lòng chọn mật khẩu khác, nên có cả chữ và số.',
    empty: 'Danh sách học sinh gửi lên đang trống nên máy chủ không lưu, để tránh mất dữ liệu. Vui lòng tải lại trang rồi thử lại.',
    limit: 'Hôm nay đã gửi quá nhiều lần. Vui lòng thử lại vào ngày mai hoặc báo giáo viên.',
    toomany: 'Gửi quá nhiều mục trong một lần. Vui lòng chia nhỏ rồi thử lại.',
    name: 'Tên tệp không hợp lệ. Vui lòng đổi tên tệp rồi thử lại.',
    notfound: 'Không tìm thấy tài khoản này trên máy chủ.'
  };

  function networkText(r) {
    const status = Number(r.status) || 0;
    if (status === 413) return 'Dữ liệu gửi đi quá lớn. Vui lòng giảm bớt ảnh hoặc chụp ảnh nhỏ hơn.';
    if (status === 429) return 'Máy chủ đang có quá nhiều lượt truy cập. Vui lòng chờ một phút rồi thử lại.';
    if (status >= 500) return 'Máy chủ đang bận. Vui lòng thử lại sau ít phút.';
    if (status >= 300) return `Máy chủ chưa nhận yêu cầu này (mã ${status}). Vui lòng tải lại trang; nếu vẫn lỗi hãy báo giáo viên.`;
    if (r.timeout) return 'Máy chủ trả lời quá lâu. Vui lòng kiểm tra mạng Internet rồi thử lại.';
    return 'Không thể kết nối máy chủ. Vui lòng kiểm tra mạng Internet rồi thử lại.';
  }

  function lockedText(r) {
    const seconds = Number(r.retryAfter);
    const wait = seconds > 0 ? `khoảng ${Math.ceil(seconds / 60)} phút` : 'ít phút';
    return `Đã nhập sai quá nhiều lần. Vui lòng chờ ${wait} rồi thử lại.`;
  }

  function errorText(result) {
    const r = typeof result === 'string' ? { error: result } : (result || { error: 'network' });
    if (r.ok) return '';
    switch (r.error) {
      case 'wrong':
        return r.reason === 'old'
          ? 'Mật khẩu hiện tại không đúng. Vui lòng nhập lại.'
          : 'Mã đăng nhập hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.';
      case 'locked':
        return lockedText(r);
      case 'inactive':
        return 'Tài khoản này đang bị khóa. Vui lòng liên hệ giáo viên để được mở lại.';
      case 'session':
        return r.reason === 'other_student'
          ? 'Bài này của một học sinh khác. Vui lòng đăng nhập đúng tài khoản của em đó để gửi bài.'
          : 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      case 'forbidden':
        return 'Tài khoản này không có quyền thực hiện thao tác vừa rồi.';
      case 'toolarge':
        return 'Bài gửi quá lớn (tối đa 12 MB). Vui lòng giảm bớt ảnh hoặc chụp ảnh nhỏ hơn.';
      case 'invalid':
        return REASON_TEXT[r.reason] || 'Dữ liệu gửi đi chưa hợp lệ. Vui lòng kiểm tra lại.';
      case 'network':
        return networkText(r);
      default:
        return 'Có lỗi xảy ra. Vui lòng thử lại sau ít phút.';
    }
  }

  return {
    configure,
    session,
    clearSession,
    onExpired,
    login,
    logout,
    publicInfo,
    pull,
    pushState,
    submit,
    studentUpdate,
    deleteStudentUpdate,
    changePassword,
    setPasswords,
    uploadTicket,
    randomPassword,
    errorText
  };
}));
