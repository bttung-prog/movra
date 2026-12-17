export const PAYMENT_MESSAGES = {
  CREATE_SUCCESS: "Tạo giao dịch thanh toán thành công",
  DRIVER_REMIT_SUCCESS:
    "Tài xế nộp tiền COD/cước thành công, chờ đối soát duyệt",
  VERIFY_SUCCESS: "Duyệt giao dịch thanh toán thành công",
  REFUND_SUCCESS: "Hoàn tiền giao dịch thành công",
  GET_ALL_SUCCESS: "Lấy danh sách thanh toán thành công",
  GET_ONE_SUCCESS: "Lấy thông tin giao dịch thanh toán thành công",
  GET_STATS_SUCCESS: "Lấy thống kê dòng tiền thanh toán thành công",
  NOT_FOUND: "Không tìm thấy giao dịch thanh toán",
  INSUFFICIENT_WALLET_BALANCE: "Số dư ví không đủ để thực hiện thanh toán",
  VIETQR_CONFIGURATION_MISSING: "Cấu hình tài khoản nhận VietQR chưa đầy đủ",
  CUSTOMER_REQUIRED_FOR_WALLET: "Không xác định được khách hàng để trừ tiền ví",
  DUPLICATE_COD_ORDER: "Không thể khai báo trùng đơn hàng nộp COD",
  PENDING_REMITTANCE_EXISTS: (paymentCode) =>
    paymentCode
      ? `Đã tồn tại phiếu nộp COD đang chờ duyệt (${paymentCode}) cho đơn hàng này`
      : "Đã tồn tại phiếu nộp COD đang chờ duyệt cho đơn hàng này",
  COD_ORDER_NOT_DELIVERED: "Chỉ có thể nộp COD của đơn đã giao thành công",
  COD_ALREADY_REMITTED: "Tiền COD của đơn hàng này đã được nộp đủ trước đó",
  REMITTANCE_AMOUNT_MISMATCH: (expected) =>
    `Số tiền nộp phải bằng đúng tổng tiền COD của các đơn hàng (${expected})`,
  COD_ALREADY_SETTLED: "COD của đơn hàng đã được đối soát",
  ORDER_INVOICE_REQUIRED:
    "Đơn hàng cần có hóa đơn hợp lệ trước khi tạo thanh toán",
  DRIVER_NOT_ASSIGNED_TO_COD_ORDER:
    "Tài xế không được phép nộp COD của đơn này",
  COD_ORDER_TRIP_MISMATCH: "Đơn hàng không thuộc chuyến xe đã chọn",
  ORDER_HAS_NO_COD: "Đơn hàng không có COD cần nộp",
  INVALID_COD_COLLECTED_AMOUNT: "Số COD đã thu không hợp lệ cho đơn hàng",
  ORDER_NOT_DELIVERED: "Đơn hàng không còn ở trạng thái đã giao",
  COD_AMOUNT_CHANGED: "Số tiền COD đã thay đổi, vui lòng tạo lại phiếu nộp",
  REFUND_EXCEEDS_PAYMENT:
    "Số tiền hoàn không được vượt quá số tiền đã thanh toán",
  REFUND_EXCEEDS_REMAINING: "Số tiền hoàn vượt quá số tiền còn có thể hoàn",
  REFUND_STATE_CHANGED:
    "Trạng thái hoàn tiền vừa thay đổi. Vui lòng tải lại dữ liệu",
  ACCESS_DENIED: "Bạn không có quyền truy cập thanh toán này",
  EXCEEDS_REMAINING_AMOUNT: (remaining) =>
    `Số tiền thanh toán vượt quá số tiền còn lại của hóa đơn (${remaining})`,
  CUSTOMER_PAYER_TYPE_ONLY:
    "Khách hàng chỉ có thể tạo thanh toán với vai trò khách hàng",
  EXCEEDS_ORDER_SHIPPING_BALANCE: (remaining) =>
    `Số tiền thanh toán vượt quá phí vận chuyển còn phải trả (${remaining})`,
  ORDER_PAYMENT_CHANGED:
    "Trạng thái thanh toán đơn hàng vừa thay đổi. Vui lòng thử lại",
  ALREADY_VERIFIED: "Giao dịch này đã được duyệt hoặc xử lý trước đó",
  CANNOT_REFUND_STATUS: (status) =>
    `Chỉ có thể hoàn tiền các giao dịch đã hoàn tất. Trạng thái hiện tại là '${status}'`,
  CODE_GEN_FAILED: "Không thể tạo mã thanh toán. Vui lòng thử lại",
  TOPUP_WALLET_SUCCESS: "Nạp tiền vào ví thành công",
  INVALID_TOPUP_REFERENCE: "Mã giao dịch nạp tiền là bắt buộc",
  DUPLICATE_TOPUP_REFERENCE: "Mã giao dịch nạp tiền này đã được sử dụng",
  GET_WALLET_TRANSACTIONS_SUCCESS: "Lấy lịch sử giao dịch ví thành công",
};
