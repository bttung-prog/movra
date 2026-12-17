export const CUSTOMER_MESSAGES = {
  CREATE_SUCCESS: "Tạo khách hàng thành công",
  GET_ALL_SUCCESS: "Lấy danh sách khách hàng thành công",
  GET_ONE_SUCCESS: "Lấy thông tin khách hàng thành công",
  GET_PROFILE_SUCCESS: "Lấy thông tin cá nhân thành công",
  GET_CREDIT_HISTORY_SUCCESS: "Lấy lịch sử thay đổi hạn mức công nợ thành công",
  UPDATE_SUCCESS: "Cập nhật thông tin khách hàng thành công",
  UPDATE_PROFILE_SUCCESS: "Cập nhật thông tin cá nhân thành công",
  DELETE_SUCCESS: "Xóa khách hàng thành công",
  NOT_FOUND: "Không tìm thấy thông tin khách hàng",
  ALREADY_EXISTS: "Hồ sơ khách hàng đã tồn tại",
  TAX_CODE_EXISTS: "Mã số thuế đã được sử dụng",
  INVALID_WALLET_DEBIT_AMOUNT: "Số tiền trừ ví không hợp lệ",
  INVALID_WALLET_ADJUSTMENT_AMOUNT: "Số tiền điều chỉnh ví không hợp lệ",
  CODE_GEN_FAILED: "Không thể tạo mã khách hàng duy nhất. Vui lòng thử lại.",
  CREDIT_LIMIT_NOT_APPROVED:
    "Khách hàng chưa được cấp hạn mức công nợ cho thanh toán trả sau",
  CREDIT_LIMIT_EXCEEDED: (availableCredit, requiredAmount) =>
    `Hạn mức công nợ không đủ: còn ${Number(availableCredit).toLocaleString("vi-VN")}đ, cần ${Number(requiredAmount).toLocaleString("vi-VN")}đ cho đơn hàng mới`,
};
