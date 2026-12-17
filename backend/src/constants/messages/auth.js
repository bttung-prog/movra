export const AUTH_MESSAGES = {
  REGISTER_SUCCESS: "Đăng ký tài khoản thành công",
  REGISTER_OTP_SENT: "Mã OTP xác nhận đăng ký đã được gửi đến email",
  REGISTER_OTP_VERIFIED: "Xác thực OTP đăng ký thành công",
  PASSWORD_RESET_OTP_SENT:
    "Nếu email đã đăng ký, mã OTP đặt lại mật khẩu đã được gửi",
  PASSWORD_RESET_SUCCESS: "Đặt lại mật khẩu thành công",
  CHANGE_PASSWORD_SUCCESS: "Đổi mật khẩu thành công",
  INVALID_OR_EXPIRED_OTP:
    "Mã OTP không hợp lệ, đã hết hạn hoặc vượt quá số lần thử",
  OTP_RESEND_TOO_SOON: (seconds) =>
    `Vui lòng chờ ${seconds} giây trước khi yêu cầu mã OTP mới`,
  TOO_MANY_REQUESTS: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
  LOGIN_SUCCESS: "Đăng nhập thành công",
  REFRESH_TOKEN_SUCCESS: "Làm mới mã truy cập thành công",
  LOGOUT_SUCCESS: "Đăng xuất thành công",
  INVALID_CREDENTIALS: "Email hoặc mật khẩu không chính xác",
  ACCOUNT_INACTIVE_OR_LOCKED: "Tài khoản chưa được kích hoạt hoặc đã bị khóa",
  INVALID_OR_EXPIRED_REFRESH_TOKEN: "Mã làm mới không hợp lệ hoặc đã hết hạn",
  TOKEN_EXPIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  INVALID_ACCESS_TOKEN: "Mã truy cập không hợp lệ",
  USER_NOT_FOUND: "Không tìm thấy người dùng",
  CUSTOMER_PROFILE_MISSING:
    "Tài khoản khách hàng chưa được thiết lập hồ sơ. Vui lòng liên hệ Quản trị viên.",
  DRIVER_PROFILE_MISSING:
    "Tài khoản tài xế chưa được thiết lập hồ sơ. Vui lòng liên hệ Quản trị viên.",
  DRIVER_NO_WAREHOUSE:
    "Tài khoản tài xế chưa được phân bổ vào kho nào. Vui lòng liên hệ Quản trị viên.",
  STAFF_PROFILE_MISSING:
    "Tài khoản nhân viên kho chưa được thiết lập hồ sơ. Vui lòng liên hệ Quản trị viên.",
  STAFF_NO_WAREHOUSE:
    "Tài khoản nhân viên kho chưa được phân bổ vào kho nào. Vui lòng liên hệ Quản trị viên.",
  DISPATCHER_PROFILE_MISSING:
    "Tài khoản điều phối viên chưa được thiết lập hồ sơ. Vui lòng liên hệ Quản trị viên.",
  DISPATCHER_NO_WAREHOUSE:
    "Tài khoản điều phối viên chưa được phân bổ vào kho nào. Vui lòng liên hệ Quản trị viên.",
  ACCOUNTANT_PROFILE_MISSING:
    "Tài khoản kế toán chưa được thiết lập hồ sơ. Vui lòng liên hệ Quản trị viên.",
  FLEET_MANAGER_PROFILE_MISSING:
    "Tài khoản quản lý đội xe chưa được thiết lập hồ sơ. Vui lòng liên hệ Quản trị viên.",
};
