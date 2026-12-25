/**
 * Dữ liệu ban đầu của trang, dùng khi máy chưa đồng bộ được với máy chủ.
 * Tệp này ai cũng tải về xem được: không bao giờ ghi vào đây tài khoản, mật khẩu hay danh sách học sinh.
 * Tài khoản, học sinh, đề thi đều do máy chủ trả về sau khi đăng nhập (js/kt_api.js).
 */
const INITIAL_SEED_DATA = {
  admin: {
    username: '',
    fullName: '',
    role: 'admin',
    email: ''
  },
  students: [],
  exams: [],
  homeworks: [],
  submissions: []
};

if (typeof module !== 'undefined') {
  module.exports = INITIAL_SEED_DATA;
}
