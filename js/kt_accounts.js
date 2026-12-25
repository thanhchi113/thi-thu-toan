/**
 * KTAccounts — hộp thoại cho giáo viên cấp mật khẩu mới hàng loạt cho học sinh.
 * Biến toàn cục KTAccounts (trình duyệt) và module.exports (Node, chỉ phần không cần DOM trong helpers).
 *
 * KTAccounts.open({ students, accounts, setPasswords, notify, confirm, onDone })
 *   students      hồ sơ học sinh (studentId, fullName, grade, className, status…)
 *   accounts      { "student:HS001": { has, weak } } do KT.pull của giáo viên trả về
 *   setPasswords  (items) => Promise, cùng dạng vào/ra với KT.setPasswords
 *   notify        (câu, kiểu, tiêu đề), như App.notify
 *   confirm       (câu, khiĐồngÝ, { type, title, confirmText, cancelText }), như App.confirmDialog;
 *                 hàm trả boolean hoặc Promise<boolean> cũng được
 *   onDone        ({ done: [mã HS], failed: [{ id, reason }] }), gọi sau mỗi lượt có em đổi được; không kèm mật khẩu
 *
 * Mật khẩu mới chỉ nằm trong RAM của hộp thoại, đóng là mất: không lưu, không ghi nhật ký.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.KTAccounts = factory(root);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const MODAL_ID = 'ktAccountsModal';
  const STYLE_ID = 'ktAccountsStyle';
  const PUBLIC_URL = 'https://thanhchi113.github.io/thi-thu-toan/';
  const BATCH = 10; // máy chủ nhận tối đa 20 mục mỗi lần; chia nhỏ hơn để thanh tiến độ chạy đều
  const SLIPS_PER_PAGE = 12;

  // ==========================================================================
  // PHẦN KHÔNG CẦN DOM
  // ==========================================================================
  function clean(v) {
    return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim();
  }

  function idKey(id) {
    return clean(id).toUpperCase();
  }

  function escapeHtml(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Tìm không phân biệt dấu và hoa thường
  function foldText(v) {
    return clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  }

  function gradeOf(student) {
    const g = Number(student && student.grade);
    if (Number.isInteger(g) && g >= 6 && g <= 12) return g;
    const m = clean(student && student.className).match(/(?:^|\D)(1[0-2]|[6-9])(?=\D|$)/);
    return m ? parseInt(m[1], 10) : 12;
  }

  // state: 'none' chưa có mật khẩu · 'weak' yếu · 'ok' · 'unknown' chưa có dữ liệu tài khoản
  function toRows(students, accounts) {
    const known = Boolean(accounts && typeof accounts === 'object');
    const info = new Map();
    if (known) Object.keys(accounts).forEach((k) => info.set(idKey(k), accounts[k] || {}));
    const seen = new Set();
    const rows = [];
    (Array.isArray(students) ? students : []).forEach((s) => {
      const id = clean(s && s.studentId);
      if (!id || s._peer || seen.has(idKey(id))) return;
      seen.add(idKey(id));
      const acc = info.get('STUDENT:' + idKey(id));
      const className = clean(s.className);
      const grade = gradeOf(s);
      rows.push({
        id,
        name: clean(s.fullName),
        className,
        classKey: className.toUpperCase(),
        grade,
        state: !known ? 'unknown' : (!acc || !acc.has ? 'none' : (acc.weak ? 'weak' : 'ok')),
        locked: Boolean(s.status && s.status !== 'active'),
        search: foldText(`${id} ${s.fullName || ''} ${s.nickname || ''} lop ${className} khoi ${grade}`)
      });
    });
    return rows.sort((a, b) =>
      b.grade - a.grade ||
      a.classKey.localeCompare(b.classKey, 'vi', { numeric: true }) ||
      a.id.localeCompare(b.id, 'vi', { numeric: true })
    );
  }

  function filterRows(rows, filter) {
    const f = filter || {};
    const words = foldText(f.query).split(' ').filter(Boolean);
    return rows.filter((r) =>
      (!f.grade || f.grade === 'ALL' || r.grade === Number(f.grade)) &&
      (!f.classKey || f.classKey === 'ALL' || r.classKey === f.classKey) &&
      (!f.state || f.state === 'ALL' || r.state === f.state) &&
      words.every((w) => r.search.includes(w))
    );
  }

  // Excel coi ô bắt đầu bằng = + - @ là công thức: thêm dấu nháy đơn để giữ là chữ
  function guardFormula(v) {
    const s = String(v === undefined || v === null ? '' : v);
    return /^[\s\u00a0]*[=+\-@\uff1d\uff0b\uff0d\uff20]|^[\t\r\n]/.test(s) ? `'${s}` : s;
  }

  function csvCell(v) {
    return `"${guardFormula(v).replace(/"/g, '""')}"`;
  }

  const COLUMNS = ['Mã HS', 'Họ tên', 'Lớp', 'Mật khẩu mới'];
  const cellsOf = (r) => [r.id, r.name, r.className, r.password];

  function buildCsv(rows) {
    return '\uFEFF' + [COLUMNS].concat(rows.map(cellsOf)).map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  // Cột cách nhau bằng tab: dán được vào Excel, Google Trang tính lẫn tin nhắn
  function buildText(rows) {
    return [COLUMNS].concat(rows.map((r) => cellsOf(r).map((v) => guardFormula(clean(v)))))
      .map((line) => line.join('\t')).join('\n');
  }

  // Địa chỉ in trên phiếu: đúng trang đang mở; đang mở thử trên máy thì dùng địa chỉ công khai
  function pageAddress(loc) {
    const l = loc || root.location;
    const local = !l || !/^https?:$/.test(l.protocol || '') || /^(localhost$|127\.|0\.0\.0\.0|\[::1\]|192\.168\.)/.test(l.hostname || '');
    const url = local ? ((root.App && root.App.PUBLIC_APP_URL) || PUBLIC_URL) : l.origin + l.pathname;
    return url.replace(/[?#].*$/, '').replace(/index\.html$/i, '').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }

  function slipsHtml(rows, address) {
    const pages = [];
    for (let i = 0; i < rows.length; i += SLIPS_PER_PAGE) pages.push(rows.slice(i, i + SLIPS_PER_PAGE));
    return pages.map((page) => `
      <div class="kta-page">
        ${page.map((r) => `
          <div class="kta-slip">
            <div class="kta-slip-top"><b>${escapeHtml(r.name || r.id)}</b>${r.className ? `<span>Lớp ${escapeHtml(r.className)}</span>` : ''}</div>
            <div class="kta-slip-line"><span>Mã học sinh</span><strong>${escapeHtml(r.id)}</strong></div>
            <div class="kta-slip-line"><span>Mật khẩu</span><strong>${escapeHtml(r.password)}</strong></div>
            <div class="kta-slip-url">Phòng thi Toán: <b>${escapeHtml(address)}</b></div>
            <div class="kta-slip-note">Đăng nhập xong nên đổi mật khẩu. Không đưa phiếu này cho người khác.</div>
          </div>`).join('')}
      </div>`).join('');
  }

  const REASON_TEXT = {
    network: 'mất kết nối giữa chừng, chưa rõ mật khẩu đã đổi hay chưa',
    session: 'phiên đăng nhập của giáo viên đã hết hạn',
    forbidden: 'tài khoản đang dùng không có quyền cấp mật khẩu',
    short: 'mật khẩu quá ngắn',
    weak: 'mật khẩu quá dễ đoán',
    same: 'mật khẩu trùng với mật khẩu đang dùng',
    notfound: 'máy chủ chưa có học sinh này, hãy đồng bộ danh sách rồi làm lại'
  };

  function reasonText(reason) {
    return REASON_TEXT[reason] || `máy chủ từ chối (mã: ${clean(reason) || 'không rõ'})`;
  }

  function newPassword() {
    const api = root.KT || (typeof require === 'function' ? require('./kt_api.js') : null);
    return api && typeof api.randomPassword === 'function' ? api.randomPassword(8) : '';
  }

  // Gửi từng lô, trả { done, failed }; mỗi phần tử là dòng cũ kèm password, phần tử lỗi kèm reason.
  // Làm lại sau khi mất mạng phải gửi ĐÚNG mật khẩu cũ: có thể máy chủ đã nhận mà máy này không biết.
  async function issuePasswords(rows, options) {
    const o = options || {};
    const makePassword = o.newPassword || newPassword;
    const size = Math.max(1, Math.min(20, o.batchSize || BATCH));
    const items = rows.map((r) => {
      const keep = r.password && !['short', 'weak', 'same'].includes(r.reason);
      const { reason, ...row } = r;
      return { ...row, password: keep ? r.password : makePassword() };
    });
    const done = [];
    const failed = [];
    let stop = '';
    for (let i = 0; i < items.length; i += size) {
      const batch = items.slice(i, i + size);
      if (stop) {
        batch.forEach((r) => failed.push({ ...r, reason: stop }));
        continue;
      }
      let res = null;
      try {
        res = await o.setPasswords(batch.map((r) => ({ role: 'student', id: r.id, password: r.password })));
      } catch (_) {}
      res = res || { ok: false, error: 'network' };
      const reasons = new Map();
      (Array.isArray(res.failed) ? res.failed : []).forEach((f) => {
        if (f) reasons.set(idKey(f.id), f.reason || res.error || 'unknown');
      });
      // Lô hỏng: chỉ tin là "đã đổi" khi máy chủ đếm đủ số em, còn lại coi như chưa xong
      const count = Array.isArray(res.done) ? res.done.length : Number(res.done);
      const complete = res.ok || (count > 0 && count + reasons.size >= batch.length);
      batch.forEach((r) => {
        const reason = reasons.get(idKey(r.id)) || (complete ? '' : res.reason || res.error || 'network');
        if (reason) failed.push({ ...r, reason });
        else done.push(r);
      });
      if (!res.ok && (res.error === 'session' || res.error === 'forbidden')) stop = res.error;
      if (typeof o.onProgress === 'function') o.onProgress(Math.min(items.length, i + size), items.length);
    }
    return { done, failed };
  }

  // ==========================================================================
  // GIAO DIỆN
  // ==========================================================================
  // Tự mang CSS (tiền tố kta-), chỉ mượn biến màu của css/app.css để theo đúng nền sáng / dịu mắt / tối
  const CSS = `
.kta-overlay{--kta-bg:#fff;--kta-bg2:#f8fbfa;--kta-text:var(--text,#132623);--kta-muted:var(--muted,#4b635f);--kta-line:var(--line,#cde0da);--kta-acc:rgb(var(--accent-600,10 81 73));--kta-acc-d:rgb(var(--accent-700,8 66 59));--kta-acc-t:rgb(var(--accent-700,8 66 59));--kta-acc-s:rgb(var(--accent-50,238 248 246));--kta-warn-bg:#fffbeb;--kta-warn-line:#fcd34d;--kta-warn-text:#854d0e;--kta-bad-bg:#fef2f2;--kta-bad-line:#fecaca;--kta-bad-text:#991b1b;--kta-ok-bg:#ecfdf5;--kta-ok-line:#a7f3d0;--kta-ok-text:#065f46;position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;padding:.75rem;background:rgba(0,0,0,.6);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);color:var(--kta-text);font-size:.8125rem;line-height:1.5}
body[data-theme="sepia"] .kta-overlay{--kta-bg:#fdf9f0;--kta-bg2:#f6efe0;--kta-text:#241b10;--kta-muted:#6b563c;--kta-line:#d8c6a8}
body[data-theme="dark"] .kta-overlay{--kta-bg:#131c31;--kta-bg2:#18233c;--kta-text:#f8fafc;--kta-muted:#a3b1c6;--kta-line:#334466;--kta-acc-d:rgb(var(--accent-400,66 159 146)/.6);--kta-acc-t:rgb(var(--accent-300,125 194 182));--kta-acc-s:rgb(var(--accent-500,25 133 120)/.18);--kta-warn-bg:rgba(245,158,11,.16);--kta-warn-line:rgba(251,191,36,.35);--kta-warn-text:#fcd34d;--kta-bad-bg:rgba(244,63,94,.16);--kta-bad-line:rgba(251,113,133,.35);--kta-bad-text:#fda4af;--kta-ok-bg:rgba(16,185,129,.16);--kta-ok-line:rgba(52,211,153,.35);--kta-ok-text:#6ee7b7}
.kta-overlay *,.kta-overlay *::before,.kta-overlay *::after{box-sizing:border-box}
.kta-card{display:flex;flex-direction:column;width:100%;max-width:42rem;max-height:calc(100vh - 1.5rem);max-height:calc(100dvh - 1.5rem);overflow:hidden;background:var(--kta-bg);border:1px solid var(--kta-line);border-radius:1.5rem;outline:none}
.kta-head{display:flex;align-items:center;gap:.75rem;padding:.875rem 1rem;border-bottom:1px solid var(--kta-line);background:linear-gradient(to right,var(--kta-acc-s),transparent)}
.kta-logo{display:flex;align-items:center;justify-content:center;width:2.5rem;height:2.5rem;border-radius:.75rem;background:var(--kta-acc);color:#fff;font-size:1rem;flex-shrink:0}
.kta-titles{flex:1;min-width:0}
.kta-titles h3{margin:0;font-size:.875rem;line-height:1.35;font-weight:800;color:var(--kta-text)}
.kta-titles p{margin:.125rem 0 0;font-size:.75rem;line-height:1.4;color:var(--kta-muted)}
.kta-x{display:flex;align-items:center;justify-content:center;width:2.5rem;height:2.5rem;border:0;border-radius:999px;background:transparent;color:var(--kta-muted);font-size:1rem;flex-shrink:0}
.kta-x:hover{background:var(--kta-acc-s);color:var(--kta-text)}
.kta-body{display:flex;flex-direction:column;gap:.625rem;flex:1 1 auto;min-height:0;padding:.875rem 1rem;overflow-y:auto;overscroll-behavior:contain}
.kta-foot{display:flex;gap:.625rem;padding:.75rem 1rem;border-top:1px solid var(--kta-line);background:var(--kta-bg2)}
.kta-foot:empty{display:none}
.kta-filters{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;flex-shrink:0}
.kta-filters input{grid-column:1/-1}
.kta-filters input,.kta-filters select{width:100%;min-width:0;min-height:2.625rem;padding:.5rem .75rem;border:1px solid var(--kta-line);border-radius:.75rem;background-color:var(--kta-bg);color:var(--kta-text);font:inherit;font-weight:600;text-overflow:ellipsis}
.kta-chips{display:flex;gap:.375rem;flex-shrink:0;overflow-x:auto;scrollbar-width:none}
.kta-chips::-webkit-scrollbar{display:none}
.kta-chip{min-height:2.25rem;padding:.25rem .75rem;border:1px solid var(--kta-line);border-radius:.75rem;background:var(--kta-bg);color:var(--kta-text);font:inherit;font-size:.75rem;font-weight:700;white-space:nowrap;flex-shrink:0}
.kta-chip[aria-pressed="true"]{background:var(--kta-acc);border-color:var(--kta-acc-d);color:#fff}
.kta-listbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:.25rem .75rem;flex-shrink:0;font-size:.75rem}
.kta-all{display:inline-flex;align-items:center;gap:.5rem;padding:.375rem .625rem;border:1px solid var(--kta-line);border-radius:.625rem;font-weight:700}
.kta-count{color:var(--kta-muted);font-weight:600}
.kta-count b{color:var(--kta-acc-t);font-weight:800}
.kta-link{padding:.375rem;border:0;background:transparent;color:var(--kta-acc-t);font:inherit;font-weight:700;text-decoration:underline;text-underline-offset:2px}
.kta-list{flex:1 1 15rem;min-height:11rem;overflow-y:auto;overscroll-behavior:contain;border:1px solid var(--kta-line);border-radius:1rem;background:var(--kta-bg)}
.kta-row{display:flex;align-items:center;gap:.75rem;min-height:2.875rem;padding:.4375rem .75rem}
.kta-row+.kta-row{border-top:1px solid var(--kta-line)}
.kta-row:hover{background:var(--kta-bg2)}
.kta-who{flex:1;min-width:0;overflow-wrap:anywhere;line-height:1.35}
.kta-who b{display:block;font-weight:700}
.kta-who small{font-size:.75rem;color:var(--kta-muted)}
.kta-mono{font-family:var(--font-mono,'JetBrains Mono',Consolas,monospace);font-weight:700}
.kta-who .kta-mono{color:var(--kta-acc-t)}
.kta-tags{display:flex;flex-direction:column;align-items:flex-end;gap:.1875rem;flex-shrink:0}
.kta-tag{padding:.125rem .5rem;border:1px solid var(--kta-line);border-radius:999px;font-size:.6875rem;font-weight:700;white-space:nowrap;color:var(--kta-muted)}
.kta-tag-weak{background:var(--kta-warn-bg);border-color:var(--kta-warn-line);color:var(--kta-warn-text)}
.kta-tag-none{background:var(--kta-bad-bg);border-color:var(--kta-bad-line);color:var(--kta-bad-text)}
.kta-tag-ok{background:var(--kta-ok-bg);border-color:var(--kta-ok-line);color:var(--kta-ok-text)}
.kta-empty{margin:0;padding:2rem 1rem;text-align:center;color:var(--kta-muted)}
.kta-btn{display:inline-flex;align-items:center;justify-content:center;gap:.4375rem;min-height:2.625rem;padding:.5rem 1rem;border:1px solid var(--kta-line);border-radius:.75rem;background:var(--kta-bg);color:var(--kta-text);font:inherit;font-size:.75rem;line-height:1.25;font-weight:700;text-align:center}
.kta-btn:hover:not(:disabled){border-color:rgb(var(--accent-500,25 133 120))}
.kta-btn:disabled{opacity:.5}
.kta-primary{background:var(--kta-acc);border-color:var(--kta-acc-d);color:#fff}
.kta-foot .kta-btn{flex:1}
.kta-overlay button:focus-visible{outline:2px solid rgb(var(--accent-500,25 133 120));outline-offset:2px}
.kta-note{display:flex;gap:.5rem;flex-shrink:0;margin:0;padding:.625rem .75rem;border:1px solid var(--kta-warn-line);border-radius:.75rem;background:var(--kta-warn-bg);color:var(--kta-warn-text);font-size:.75rem;font-weight:600}
.kta-note i{margin-top:.1875rem}
.kta-bad{flex-shrink:0;padding:.625rem .75rem;border:1px solid var(--kta-bad-line);border-radius:.75rem;background:var(--kta-bad-bg);color:var(--kta-bad-text);font-size:.75rem}
.kta-bad ul{max-height:8.5rem;margin:.25rem 0 .5rem;padding:0 0 0 1.125rem;overflow-y:auto;list-style:disc}
.kta-bad li{overflow-wrap:anywhere}
.kta-tools{display:grid;grid-template-columns:1fr 1fr;gap:.5rem;flex-shrink:0}
.kta-tools .kta-primary{grid-column:1/-1}
.kta-msg{min-height:1.125rem;margin:0;flex-shrink:0;font-size:.75rem;font-weight:600;color:var(--kta-ok-text)}
.kta-msg:empty{display:none}
.kta-msg.kta-msg-bad{color:var(--kta-bad-text)}
.kta-table{flex:1 1 12rem;min-height:9rem;overflow:auto;overscroll-behavior:contain;border:1px solid var(--kta-line);border-radius:1rem}
.kta-table table{width:100%;border-collapse:collapse;font-size:.75rem}
.kta-table th{position:sticky;top:0;padding:.5rem;background:var(--kta-bg2);color:var(--kta-muted);font-weight:700;text-align:left;white-space:nowrap}
.kta-table td{padding:.4375rem .5rem;border-top:1px solid var(--kta-line);overflow-wrap:anywhere;vertical-align:top}
.kta-table .kta-class{min-width:3.75rem}
.kta-table .kta-pass{white-space:nowrap;font-size:.8125rem;color:var(--kta-acc-t);-webkit-user-select:all;user-select:all}
.kta-table .kta-nowrap{white-space:nowrap}
.kta-run{padding:2rem .5rem;text-align:center}
.kta-run p{margin:.25rem 0 0;color:var(--kta-muted)}
.kta-run strong{font-size:.9375rem}
.kta-bar{height:.625rem;margin:1rem 0 .75rem;border-radius:999px;background:var(--kta-line);overflow:hidden}
.kta-bar span{display:block;width:0;height:100%;border-radius:999px;background:rgb(var(--accent-500,25 133 120));transition:width .25s ease}
.kta-sr{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.kta-print{display:none}
@media (min-width:640px){
.kta-overlay{padding:1rem}
.kta-head{padding:1rem 1.5rem}
.kta-titles h3{font-size:1rem}
.kta-body{padding:1rem 1.5rem}
.kta-foot{justify-content:flex-end;padding:.875rem 1.5rem}
.kta-foot .kta-btn{flex:none;padding:.5rem 1.25rem}
.kta-filters{grid-template-columns:9rem 11rem 1fr}
.kta-filters input{grid-column:auto}
.kta-tags{flex-direction:row}
.kta-tools{display:flex}
.kta-table th,.kta-table td{padding-left:.875rem;padding-right:.875rem}
}`;

  // Chỉ có mặt khi đang hiện kết quả: in từ nút của hộp thoại hay bằng Ctrl+P đều ra phiếu
  const PRINT_CSS = `
@page{size:A4;margin:10mm}
@media print{
html:root:root:root,html:root:root body:not(#kta){height:auto!important;min-height:0!important;overflow:visible!important;background:#fff!important;color-scheme:light!important}
body::before,body::after{display:none!important}
body>*:not(.kta-print){display:none!important}
.kta-print{display:block!important;background:#fff!important;color:#000!important;font-family:'Be Vietnam Pro','Segoe UI',Arial,sans-serif}
.kta-page{display:flex;flex-wrap:wrap;align-content:flex-start;break-after:page;page-break-after:always}
.kta-page:last-child{break-after:auto;page-break-after:auto}
.kta-slip{box-sizing:border-box;width:50%;height:42mm;padding:4mm 5mm;border:.3mm dashed #777;overflow:hidden;break-inside:avoid;page-break-inside:avoid;font-size:10pt;line-height:1.35}
.kta-slip-top{display:flex;justify-content:space-between;gap:3mm;max-height:10mm;overflow:hidden;margin-bottom:1.5mm;font-size:11pt;line-height:1.2}
.kta-slip-top b{overflow-wrap:anywhere}
.kta-slip-top span{flex-shrink:0;max-width:45%;overflow-wrap:anywhere;font-size:9.5pt}
.kta-slip-line{display:flex;align-items:baseline;gap:2mm}
.kta-slip-line span{width:24mm;flex-shrink:0;font-size:9pt}
.kta-slip-line strong{font-family:'JetBrains Mono',Consolas,'Courier New',monospace;font-size:13pt;line-height:1.3;letter-spacing:.2mm;overflow-wrap:anywhere}
.kta-slip-url{margin-top:1.5mm;font-size:8.5pt;overflow-wrap:anywhere}
.kta-slip-note{margin-top:.5mm;font-size:7.5pt;line-height:1.25}
}`;

  let active = null; // hộp thoại đang mở

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  function icon(name) {
    return `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
  }

  function open(options) {
    if (typeof document === 'undefined') return null;
    if (active) {
      active.focus();
      return active;
    }
    const o = options || {};
    const app = root.App;
    const send = typeof o.setPasswords === 'function' ? o.setPasswords : (root.KT && root.KT.setPasswords);
    if (typeof send !== 'function') return null;

    const rows = toRows(o.students, o.accounts);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const filter = { grade: 'ALL', classKey: 'ALL', state: 'ALL', query: '' };
    const selected = new Set();
    const opener = document.activeElement;
    let step = 'pick'; // pick → running → result
    let visible = rows;
    let done = [];
    let failed = [];
    let saved = true; // false: có mật khẩu mới chưa in/lưu/sao chép
    let asking = false;
    let printBox = null;
    let pressedBackdrop = false;

    injectStyle();
    const modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.className = 'kta-overlay fixed inset-0';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'ktaTitle');
    modal.setAttribute('data-backdrop-bound', '1');
    modal.innerHTML = `
      <div class="kta-card" tabindex="-1">
        <div class="kta-head">
          <div class="kta-logo">${icon('fa-key')}</div>
          <div class="kta-titles">
            <h3 id="ktaTitle">Cấp Mật Khẩu Mới Hàng Loạt</h3>
            <p>Mật khẩu mới chỉ hiện một lần, in hoặc lưu ngay khi cấp xong</p>
          </div>
          <button type="button" class="kta-x" data-act="close" aria-label="Đóng">${icon('fa-xmark')}</button>
        </div>
        <div class="kta-body"></div>
        <div class="kta-foot"></div>
        <div class="kta-sr" role="status" aria-live="polite"></div>
      </div>`;
    const card = modal.querySelector('.kta-card');
    const body = modal.querySelector('.kta-body');
    const foot = modal.querySelector('.kta-foot');
    const live = modal.querySelector('.kta-sr');
    const $ = (sel) => modal.querySelector(sel);

    function say(text) {
      live.textContent = text;
    }

    function tellError(text, title) {
      if (typeof o.notify === 'function') o.notify(text, 'error', title);
      else say(text);
    }

    function ask(text, extra) {
      return new Promise((resolve) => {
        const fn = typeof o.confirm === 'function' ? o.confirm : (t) => root.confirm(t);
        let answer;
        try {
          answer = fn(text, () => resolve(true), extra);
        } catch (_) {
          answer = false;
        }
        if (answer && typeof answer.then === 'function') answer.then((v) => resolve(Boolean(v)), () => resolve(false));
        else if (typeof answer === 'boolean') resolve(answer);
      });
    }

    // --- Bước 1: chọn học sinh ---
    function gradeOptions() {
      const count = new Map();
      rows.forEach((r) => count.set(r.grade, (count.get(r.grade) || 0) + 1));
      return `<option value="ALL">Mọi khối (${rows.length})</option>` + Array.from(count.keys()).sort((a, b) => b - a)
        .map((g) => `<option value="${g}">Khối ${g} (${count.get(g)})</option>`).join('');
    }

    function classOptions() {
      const inGrade = filterRows(rows, { grade: filter.grade });
      const groups = new Map();
      inGrade.forEach((r) => {
        const g = groups.get(r.classKey) || { name: r.className, count: 0 };
        g.count += 1;
        groups.set(r.classKey, g);
      });
      if (!groups.has(filter.classKey)) filter.classKey = 'ALL';
      return `<option value="ALL">Mọi lớp (${inGrade.length})</option>` + Array.from(groups.entries()).filter(([key]) => key)
        .map(([key, g]) => `<option value="${escapeHtml(key)}" ${key === filter.classKey ? 'selected' : ''}>${escapeHtml(g.name)} (${g.count})</option>`).join('');
    }

    function chipsHtml() {
      const scope = filterRows(rows, { ...filter, state: 'ALL' });
      const chip = (state, label) => {
        const n = state === 'ALL' ? scope.length : scope.filter((r) => r.state === state).length;
        return `<button type="button" class="kta-chip" data-state="${state}" aria-pressed="${filter.state === state}">${label} (${n})</button>`;
      };
      return chip('ALL', 'Tất cả') + chip('weak', 'Mật khẩu yếu') + chip('none', 'Chưa có mật khẩu');
    }

    const TAGS = { weak: 'Yếu', none: 'Chưa có', ok: 'Ổn' };

    function rowHtml(r) {
      return `
        <label class="kta-row">
          <input type="checkbox" data-id="${escapeHtml(r.id)}" ${selected.has(r.id) ? 'checked' : ''}>
          <span class="kta-who">
            <b>${escapeHtml(r.name || 'Chưa có tên')}</b>
            <small><span class="kta-mono">${escapeHtml(r.id)}</span> · ${r.className ? `Lớp ${escapeHtml(r.className)}` : `Khối ${r.grade}, chưa xếp lớp`}</small>
          </span>
          <span class="kta-tags">
            ${r.locked ? '<span class="kta-tag">Đã khóa</span>' : ''}
            ${TAGS[r.state] ? `<span class="kta-tag kta-tag-${r.state}"><span class="kta-sr">Mật khẩu: </span>${TAGS[r.state]}</span>` : ''}
          </span>
        </label>`;
    }

    function refreshCounts() {
      const shown = visible.filter((r) => selected.has(r.id)).length;
      const hidden = selected.size - shown;
      const all = $('[data-all]');
      all.checked = visible.length > 0 && shown === visible.length;
      all.indeterminate = shown > 0 && shown < visible.length;
      all.disabled = visible.length === 0;
      $('.kta-count').innerHTML = `Đang chọn <b>${selected.size}</b> em${hidden ? ` (${hidden} em ngoài bộ lọc)` : ''}`;
      $('[data-act="clear"]').hidden = selected.size === 0;
      const go = $('[data-act="issue"]');
      go.disabled = selected.size === 0;
      go.lastElementChild.textContent = selected.size ? `Cấp mật khẩu mới cho ${selected.size} em` : 'Cấp mật khẩu mới';
    }

    function refreshList() {
      visible = filterRows(rows, filter);
      $('.kta-chips').innerHTML = chipsHtml();
      $('.kta-list').innerHTML = visible.length
        ? visible.map(rowHtml).join('')
        : `<p class="kta-empty">${rows.length ? 'Không có học sinh nào khớp bộ lọc.' : 'Chưa có học sinh nào trong danh sách.'}</p>`;
      $('.kta-all').lastElementChild.textContent = `Chọn cả ${visible.length} em đang hiện`;
      refreshCounts();
    }

    function renderPick() {
      body.innerHTML = `
        <div class="kta-filters">
          <select data-filter="grade" aria-label="Lọc theo khối">${gradeOptions()}</select>
          <select data-filter="classKey" aria-label="Lọc theo lớp">${classOptions()}</select>
          <input type="text" data-filter="query" aria-label="Tìm học sinh" placeholder="Tìm tên, mã HS, lớp..." autocomplete="off" spellcheck="false" enterkeyhint="search">
        </div>
        <div class="kta-chips" role="group" aria-label="Lọc theo tình trạng mật khẩu"></div>
        <div class="kta-listbar">
          <label class="kta-all"><input type="checkbox" data-all><span></span></label>
          <span><span class="kta-count" role="status"></span><button type="button" class="kta-link" data-act="clear">Bỏ chọn</button></span>
        </div>
        <div class="kta-list" role="group" aria-label="Danh sách học sinh"></div>`;
      foot.innerHTML = `
        <button type="button" class="kta-btn" data-act="close">Hủy</button>
        <button type="button" class="kta-btn kta-primary" data-act="issue">${icon('fa-key')}<span></span></button>`;
      refreshList();
    }

    // --- Bước 2: gửi lên máy chủ ---
    function renderRunning(total) {
      body.innerHTML = `
        <div class="kta-run">
          <strong>Đang đổi mật khẩu <span data-now>0</span>/${total} em</strong>
          <div class="kta-bar" role="progressbar" aria-label="Tiến độ đổi mật khẩu" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="0"><span></span></div>
          <p>Vui lòng giữ nguyên trang này cho tới khi xong.</p>
        </div>`;
      foot.innerHTML = '';
      card.focus();
      say(`Đang đổi mật khẩu cho ${total} em`);
    }

    function showProgress(now, total) {
      const bar = $('.kta-bar');
      if (!bar) return;
      $('[data-now]').textContent = String(now);
      bar.setAttribute('aria-valuenow', String(now));
      bar.firstElementChild.style.width = `${Math.round((now / total) * 100)}%`;
    }

    async function run(targets) {
      step = 'running';
      renderRunning(targets.length);
      const result = await issuePasswords(targets, { setPasswords: send, onProgress: showProgress });
      done = done.concat(result.done);
      failed = result.failed;
      if (result.done.length) saved = false;
      step = 'result';
      renderResult();
      if (result.done.length && typeof o.onDone === 'function') {
        try {
          o.onDone({ done: result.done.map((r) => r.id), failed: failed.map((r) => ({ id: r.id, reason: r.reason })) });
        } catch (_) {}
      }
    }

    async function askAndRun() {
      if (step !== 'pick' || asking || !selected.size) return;
      if (!newPassword()) {
        tellError('Trình duyệt này không tạo được mật khẩu ngẫu nhiên an toàn. Vui lòng dùng bản Chrome, Edge hoặc Safari mới.', 'Trình duyệt quá cũ');
        return;
      }
      asking = true;
      const yes = await ask(
        `Đổi mật khẩu cho ${selected.size} học sinh?\nMật khẩu cũ hết hiệu lực ngay và em nào đang mở trang sẽ bị thoát ra, nên đừng làm khi các em đang thi.`,
        { type: 'warning', title: 'Cấp mật khẩu mới', confirmText: 'Đổi mật khẩu', cancelText: 'Hủy' }
      );
      asking = false;
      if (yes && step === 'pick') await run(rows.filter((r) => selected.has(r.id)));
    }

    // --- Bước 3: kết quả, chỉ hiện một lần ---
    function failedHtml() {
      if (!failed.length) return '';
      const expired = failed.some((r) => r.reason === 'session');
      return `
        <div class="kta-bad" role="alert">
          <b>${failed.length} em chưa đổi xong:</b>
          <ul>${failed.map((r) => `<li><b>${escapeHtml(r.name || r.id)}</b> (${escapeHtml(r.id)}): ${escapeHtml(reasonText(r.reason))}</li>`).join('')}</ul>
          ${expired
            ? `<span>${done.length ? 'Hãy in hoặc lưu danh sách bên dưới trước, rồi đóng' : 'Hãy đóng'} hộp này, đăng nhập lại và cấp tiếp cho các em trên.</span>`
            : `<button type="button" class="kta-btn" data-act="retry">${icon('fa-rotate-right')}<span>Làm lại ${failed.length} em</span></button>`}
        </div>`;
    }

    function renderResult() {
      body.innerHTML = `
        ${done.length ? `
          <p class="kta-note">${icon('fa-triangle-exclamation')}<span>Đã đổi mật khẩu cho ${done.length} em. Danh sách dưới đây chỉ hiện một lần: hãy in, lưu hoặc sao chép trước khi đóng.</span></p>
          <div class="kta-tools">
            <button type="button" class="kta-btn kta-primary" data-act="print">${icon('fa-print')}<span>In phiếu phát cho học sinh</span></button>
            <button type="button" class="kta-btn" data-act="csv">${icon('fa-file-csv')}<span>Lưu CSV</span></button>
            <button type="button" class="kta-btn" data-act="copy">${icon('fa-copy')}<span>Sao chép</span></button>
          </div>
          <p class="kta-msg" role="status"></p>` : ''}
        ${failedHtml()}
        ${done.length ? `
          <div class="kta-table" tabindex="0" role="region" aria-label="Danh sách mật khẩu mới">
            <table>
              <thead><tr>${COLUMNS.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead>
              <tbody>${done.map((r) => `
                <tr>
                  <td class="kta-mono kta-nowrap">${escapeHtml(r.id)}</td>
                  <td>${escapeHtml(r.name)}</td>
                  <td class="kta-class">${escapeHtml(r.className)}</td>
                  <td class="kta-mono kta-pass">${escapeHtml(r.password)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>` : ''}`;
      foot.innerHTML = '<button type="button" class="kta-btn" data-act="close">Đóng</button>';
      if (printBox) printBox.remove();
      printBox = null;
      if (done.length) {
        printBox = document.createElement('div');
        printBox.className = 'kta-print';
        printBox.setAttribute('aria-hidden', 'true');
        printBox.innerHTML = `<style>${PRINT_CSS}</style>${slipsHtml(done, pageAddress())}`;
        document.body.appendChild(printBox);
      }
      const first = $('[data-act="print"]') || $('[data-act="retry"]') || $('.kta-foot .kta-btn');
      first.focus();
    }

    function showMessage(text, bad) {
      const el = $('.kta-msg');
      if (!el) return;
      el.className = bad ? 'kta-msg kta-msg-bad' : 'kta-msg';
      el.textContent = text;
    }

    function printSlips() {
      if (typeof root.print !== 'function') {
        showMessage('Trình duyệt này không in được. Hãy dùng Lưu CSV hoặc Sao chép.', true);
        return;
      }
      root.print();
    }

    function saveCsv() {
      try {
        const now = new Date();
        const two = (n) => String(n).padStart(2, '0');
        const stamp = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}_${two(now.getHours())}${two(now.getMinutes())}`;
        const url = URL.createObjectURL(new Blob([buildCsv(done)], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `Mat_Khau_Moi_${stamp}.csv`;
        modal.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        saved = true;
        showMessage(`Đã lưu tệp ${link.download}. Phát xong nên xoá tệp này khỏi máy.`);
      } catch (_) {
        showMessage('Không lưu được tệp. Hãy dùng Sao chép hoặc In phiếu.', true);
      }
    }

    function copyByTextarea(text) {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      modal.appendChild(area);
      area.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) {}
      area.remove();
      return ok;
    }

    async function copyList() {
      const text = buildText(done);
      let ok = false;
      try {
        await root.navigator.clipboard.writeText(text);
        ok = true;
      } catch (_) {
        ok = copyByTextarea(text);
      }
      if (ok) saved = true;
      showMessage(ok ? `Đã sao chép ${done.length} dòng, dán được vào Excel hoặc tin nhắn.` : 'Trình duyệt chặn sao chép. Hãy dùng Lưu CSV hoặc In phiếu.', !ok);
      const btn = $('[data-act="copy"]');
      if (btn) btn.focus();
    }

    // --- Đóng hộp thoại ---
    // Trang đóng mọi hộp thoại (nút Back, Esc, đăng xuất) bằng cách gọi thẳng modal.remove(),
    // nên hàm đó phải đi qua bước hỏi lại, nếu không danh sách mật khẩu mất mà chưa ai kịp lưu.
    modal.remove = () => { requestClose(); };

    async function requestClose() {
      if (asking) return;
      const unsure = failed.filter((r) => r.reason === 'network').length;
      if (step === 'running' || !saved || unsure) {
        // Nút Back vừa dùng mất một mục lịch sử: trả lại để lần bấm sau không rời khỏi trang
        if (app && app._handlingPopState && root.history && root.history.pushState) {
          setTimeout(() => root.history.pushState({ khaoThiSub: Date.now() }, ''), 0);
        }
        if (step === 'running') {
          say('Đang đổi mật khẩu, vui lòng chờ xong rồi hãy đóng.');
          return;
        }
        asking = true;
        const leave = await ask(
          !saved
            ? `Mật khẩu mới của ${done.length} em chưa được in, lưu hay sao chép. Đóng bây giờ là không xem lại được nữa.`
            : `Còn ${unsure} em mất kết nối giữa chừng, chưa rõ mật khẩu đã đổi hay chưa. Nên bấm Làm lại trước khi đóng.`,
          { type: 'warning', title: !saved ? 'Chưa lưu danh sách mật khẩu' : 'Chưa xong hết', confirmText: 'Vẫn đóng', cancelText: 'Quay lại' }
        );
        asking = false;
        if (!leave) {
          const back = $(!saved ? '[data-act="print"]' : '[data-act="retry"]');
          if (back) back.focus();
          return;
        }
      }
      destroy();
    }

    function destroy() {
      document.removeEventListener('keydown', onKey, true);
      root.removeEventListener('beforeunload', onUnload);
      root.removeEventListener('beforeprint', onPrint);
      if (printBox) printBox.remove();
      done = [];
      failed = [];
      body.innerHTML = '';
      Element.prototype.remove.call(modal);
      active = null;
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    }

    // --- Sự kiện ---
    function onUnload(e) {
      if (step !== 'running' && saved) return;
      e.preventDefault();
      e.returnValue = '';
    }

    function onPrint() {
      if (step !== 'result' || !done.length) return;
      saved = true;
      showMessage('Đã mở cửa sổ in. Hãy kiểm tra đủ phiếu rồi mới đóng hộp này.');
    }

    function focusables() {
      return Array.from(modal.querySelectorAll('button, select, input, [tabindex="0"]'))
        .filter((el) => !el.disabled && el.offsetParent !== null);
    }

    function onKey(e) {
      // Hộp xác nhận, bảng chọn của trang hoặc một hộp thoại khác đang nằm trên: để chúng tự xử lý
      if (e.isComposing || document.getElementById('appSystemDialog') || document.getElementById('appCustomSelectMenu')) return;
      if (Array.from(document.querySelectorAll('[id$="Modal"]')).pop() !== modal) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        requestClose();
        return;
      }
      if (e.key === 'Tab') {
        const list = focusables();
        const first = list[0];
        const last = list[list.length - 1];
        const at = document.activeElement;
        const outside = !modal.contains(at) || at === card;
        if (e.shiftKey ? (outside || at === first) : (at === last || !modal.contains(at))) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
        return;
      }
      if (!modal.contains(e.target)) return;
      // Bảng chọn riêng của trang không đi được bằng phím mũi tên: với bàn phím, dùng <select> gốc của trình duyệt
      if (e.target.tagName === 'SELECT') {
        e.stopPropagation();
        return;
      }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.hasAttribute('data-id')) {
        const row = e.target.closest('.kta-row');
        const next = e.key === 'ArrowDown' ? row.nextElementSibling : row.previousElementSibling;
        if (next) {
          e.preventDefault();
          next.querySelector('input').focus();
        }
      }
    }

    modal.addEventListener('pointerdown', (e) => { pressedBackdrop = e.target === modal; });

    modal.addEventListener('click', (e) => {
      // Kéo chọn chữ rồi thả chuột ra ngoài không tính là bấm nền
      if (e.target === modal) {
        if (pressedBackdrop) requestClose();
        return;
      }
      const chip = e.target.closest('[data-state]');
      if (chip) {
        filter.state = chip.getAttribute('data-state');
        refreshList();
        $(`[data-state="${filter.state}"]`).focus();
        return;
      }
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      if (act === 'close') requestClose();
      else if (act === 'issue') askAndRun();
      else if (act === 'print') printSlips();
      else if (act === 'csv') saveCsv();
      else if (act === 'copy') copyList();
      else if (act === 'retry' && step === 'result' && !asking) run(failed);
      else if (act === 'clear') {
        selected.clear();
        refreshList();
        $('[data-all]').focus();
      }
    });

    modal.addEventListener('change', (e) => {
      const el = e.target;
      const id = el.getAttribute('data-id');
      if (id !== null && byId.has(id)) {
        if (el.checked) selected.add(id);
        else selected.delete(id);
        refreshCounts();
      } else if (el.hasAttribute('data-all')) {
        visible.forEach((r) => { if (el.checked) selected.add(r.id); else selected.delete(r.id); });
        refreshList();
      } else if (el.tagName === 'SELECT') {
        filter[el.getAttribute('data-filter')] = el.value;
        if (el.getAttribute('data-filter') === 'grade') $('[data-filter="classKey"]').innerHTML = classOptions();
        refreshList();
      }
    });

    modal.addEventListener('input', (e) => {
      if (e.target.getAttribute('data-filter') !== 'query') return;
      filter.query = e.target.value;
      refreshList();
    });

    document.addEventListener('keydown', onKey, true);
    root.addEventListener('beforeunload', onUnload);
    root.addEventListener('beforeprint', onPrint);

    active = {
      close: requestClose,
      focus: () => card.focus()
    };
    if (app && typeof app.openModalElement === 'function') app.openModalElement(modal);
    else document.body.appendChild(modal);
    renderPick();
    card.focus();
    return active;
  }

  return {
    open,
    helpers: {
      escapeHtml,
      toRows,
      filterRows,
      csvCell,
      buildCsv,
      buildText,
      pageAddress,
      slipsHtml,
      reasonText,
      issuePasswords
    }
  };
}));
