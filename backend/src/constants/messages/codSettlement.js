export const COD_SETTLEMENT_MESSAGES = {
  CREATE_SUCCESS: "Tạo phiếu đối soát COD thành công",
  CONFIRM_SUCCESS: "Xác nhận phiếu đối soát COD thành công",
  COMPLETE_SUCCESS: "Hoàn tất chi trả tiền COD thành công",
  CANCEL_SUCCESS: "Hủy phiếu đối soát thành công",
  GET_ALL_SUCCESS: "Lấy danh sách phiếu đối soát thành công",
  GET_MY_SUCCESS: "Lấy danh sách đối soát COD của bạn thành công",
  GET_ONE_SUCCESS: "Lấy chi tiết phiếu đối soát thành công",
  INVALID_ID: "Định dạng ID không hợp lệ",
  ID_REQUIRED: "ID là bắt buộc",
  CODE_REQUIRED: "Mã phiếu đối soát là bắt buộc",
  CODE_EMPTY: "Mã phiếu đối soát không được để trống",
  CODE_GEN_FAILED: "Không thể tạo mã phiếu đối soát duy nhất. Vui lòng thử lại",
  ORDER_ID_REQUIRED: "ID đơn hàng là bắt buộc",
  CANCEL_REASON_REQUIRED: "Lý do hủy là bắt buộc",
  CANCEL_REASON_EMPTY: "Lý do hủy không được để trống",
  ORDER_NOT_DELIVERED: "Đơn hàng chưa được giao thành công, không thể đối soát",
  COD_NOT_COLLECTED: "Tiền COD của đơn hàng chưa được thu, không thể đối soát",
  COD_NOT_FULLY_REMITTED: "COD chưa được thu và nộp đủ, không thể đối soát",
  COD_AMOUNT_ZERO: "Đơn hàng không có tiền COD cần đối soát",
  SHIPPING_FEE_NOT_PAID:
    "Phí vận chuyển phải được thanh toán trước khi đối soát COD",
  ORDER_ALREADY_SETTLED: "Đơn hàng này đã được đưa vào phiếu đối soát khác",
  ORDER_CLAIM_CONFLICT:
    "Đơn hàng vừa được đưa vào phiếu đối soát khác. Vui lòng tải lại dữ liệu",
  NOT_FOUND: "Không tìm thấy phiếu đối soát",
  CONFIRM_ONLY_DRAFT: (status) =>
    `Chỉ có thể xác nhận phiếu đối soát ở trạng thái draft. Trạng thái hiện tại: ${status}`,
  COMPLETE_INVALID_STATUS: (status) =>
    `Không thể hoàn tất phiếu đối soát ở trạng thái '${status}'`,
  BANK_TRANSFER_REFERENCE_REQUIRED:
    "Mã tham chiếu chuyển khoản là bắt buộc để hoàn tất phiếu đối soát",
  BANK_DETAILS_INCOMPLETE:
    "Phiếu chuyển khoản thiếu thông tin tài khoản ngân hàng",
  STATUS_CHANGED:
    "Phiếu đối soát vừa thay đổi trạng thái. Vui lòng tải lại dữ liệu",
  CANNOT_CANCEL_COMPLETED: "Không thể hủy phiếu đối soát đã hoàn tất chi trả",
  ALREADY_CANCELLED: "Phiếu đối soát đã được hủy trước đó",
  ACCESS_DENIED: "Bạn không có quyền truy cập phiếu đối soát này",
  CANCEL_REASON: (reason) => `Lý do hủy: ${reason}`,
  COMPLETION_NOTE: (notes) => `Hoàn tất: ${notes}`,
  WALLET_PAYOUT_REASON: "Chi trả COD cho khách hàng",
};
