export const INVOICE_MESSAGES = {
  CREATE_SUCCESS: "Tạo hóa đơn thành công",
  CONSOLIDATE_SUCCESS: "Tạo hóa đơn gộp thành công",
  GET_ALL_SUCCESS: "Lấy danh sách hóa đơn thành công",
  GET_ONE_SUCCESS: "Lấy thông tin hóa đơn thành công",
  UPDATE_SUCCESS: "Cập nhật hóa đơn thành công",
  ISSUE_SUCCESS: "Phát hành hóa đơn thành công",
  CANCEL_SUCCESS: "Hủy hóa đơn thành công",
  GET_STATS_SUCCESS: "Lấy thống kê hóa đơn thành công",
  PROCESS_OVERDUE_SUCCESS: "Quét và cập nhật hóa đơn quá hạn thành công",
  NOT_FOUND: "Không tìm thấy hóa đơn",
  CUSTOMER_REQUIRED: "Mã khách hàng là bắt buộc để lập hóa đơn",
  ACCESS_DENIED: "Bạn không có quyền truy cập hóa đơn này",
  ALREADY_EXISTS: "Hóa đơn cho đơn hàng này đã tồn tại",
  STATE_CHANGED: "Trạng thái hóa đơn vừa thay đổi. Vui lòng tải lại dữ liệu",
  AMOUNT_MUST_BE_INTEGER: "Các khoản tiền phải là số nguyên",
  AMOUNT_OUT_OF_RANGE: "Số tiền vượt quá giới hạn cho phép",
  CUSTOMER_ORDER_MISMATCH: "Khách hàng trên hóa đơn không khớp với đơn hàng",
  ORDER_MISMATCH: "Hóa đơn không thuộc đơn hàng đã chọn",
  ITEM_AMOUNT_MISMATCH:
    "Thành tiền của từng khoản phải bằng số lượng nhân với đơn giá",
  SUBTOTAL_ITEMS_MISMATCH:
    "Tổng phụ hóa đơn phải khớp với tổng thành tiền các khoản",
  DISCOUNT_EXCEEDS_TOTAL: "Chiết khấu không được lớn hơn tổng phụ cộng thuế",
  CANNOT_PAY_UNISSUED: (status) =>
    `Không thể thanh toán hóa đơn khi chưa phát hành (trạng thái '${status}')`,
  ORDER_NOT_FOUND: "Không tìm thấy đơn hàng tương ứng",
  CANNOT_UPDATE_STATUS: (status) =>
    `Không thể chỉnh sửa hóa đơn khi đã ở trạng thái '${status}'`,
  CANNOT_CANCEL_STATUS: (status) =>
    `Không thể hủy hóa đơn khi đang ở trạng thái '${status}'`,
  ALREADY_PAID: "Hóa đơn đã được thanh toán đầy đủ",
  CANNOT_PAY_CANCELLED: "Không thể thanh toán cho hóa đơn đã bị hủy",
  CODE_GEN_FAILED: "Không thể tạo mã hóa đơn. Vui lòng thử lại",
  NO_ELIGIBLE_ORDERS: "Không có đơn hàng nào hợp lệ để gộp hóa đơn",
  CANNOT_CANCEL_PAID: (paidAmount) =>
    `Không thể hủy hóa đơn đã có khoản thanh toán (${paidAmount}). Vui lòng xử lý hoàn tiền trước.`,
  CANNOT_CANCEL_PENDING:
    "Không thể hủy hóa đơn khi đang có giao dịch thanh toán chờ xác nhận",
};
