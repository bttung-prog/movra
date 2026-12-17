export const RECEIPT_MESSAGES = {
  CREATE_SUCCESS: "Tạo phiếu nhập kho thành công",
  GET_ALL_SUCCESS: "Lấy danh sách phiếu nhập kho thành công",
  GET_ONE_SUCCESS: "Lấy thông tin phiếu nhập kho thành công",
  UPDATE_SUCCESS: "Cập nhật phiếu nhập kho thành công",
  CANCEL_SUCCESS: "Hủy phiếu nhập kho thành công",
  NOT_FOUND: "Không tìm thấy phiếu nhập kho",
  QTY_GREATER_THAN_ZERO: "Số lượng phải lớn hơn 0",
  STAFF_NOT_ASSIGNED: "Nhân viên kho chưa được phân bổ vào kho nào",
  NOT_AUTHORIZED_WAREHOUSE: "Bạn không có quyền tạo phiếu nhập cho kho này",
  ORDER_STATUS_INVALID: (status) =>
    `Không thể tạo phiếu nhập cho đơn hàng có trạng thái '${status}'`,
  DIRECT_ORDER_NOT_ALLOWED:
    "Đơn hàng chạy thẳng không đi qua kho nên không thể tạo phiếu nhập kho",
  QTY_MISMATCH: (quantity, orderQuantity) =>
    `Số lượng nhập (${quantity}) phải khớp với số lượng đơn hàng (${orderQuantity}). Hệ thống chưa hỗ trợ nhập một phần`,
  CATEGORY_MISMATCH: "Danh mục hàng hóa không khớp với danh mục của đơn hàng",
  CATEGORY_REQUIRED: "Mã danh mục hàng hóa là bắt buộc",
  RECEIVED_BY_REQUIRED: "Mã người nhận hàng là bắt buộc",
  ORDER_ALREADY_IN_STOCK:
    "Đơn hàng đã có trong kho này. Cần phải xuất kho trước khi nhập lại",
  ORDER_IN_ANOTHER_WAREHOUSE:
    "Đơn hàng hiện đang ở kho khác. Cần xuất kho từ kho đó trước khi nhập vào đây",
  CODE_GEN_FAILED: "Không thể tạo mã phiếu nhập duy nhất. Vui lòng thử lại",
  DESTINATION_WAREHOUSE_MISMATCH:
    "Kho nhập hàng không khớp với kho đích của đơn hàng trung chuyển",
  SAME_WAREHOUSE_TRANSFER:
    "Không thể nhập kho trung chuyển vào chính kho vừa xuất đi",
  ORDER_PROCESSING: "Đơn hàng đang được xử lý hoặc đang được nhập vào kho này",
  ALREADY_CANCELLED: "Không thể hủy phiếu nhập đã bị hủy trước đó",
  CANCEL_NOT_AUTHORIZED:
    "Bạn không có quyền hủy phiếu nhập này. Chỉ Quản trị viên, Quản lý kho hoặc nhân viên tạo phiếu mới có thể hủy",
  CANCEL_FAILED_MODIFIED:
    "Hủy phiếu nhập thất bại: Phiếu nhập đã bị hủy hoặc đã qua chỉnh sửa",
  CANNOT_CANCEL_NOT_IN_STOCK:
    "Không thể hủy phiếu nhập kho vì hàng hóa không còn tồn trong kho (hoặc đã được xuất đi)",
  CANNOT_RESTORE_ORDER_STATUS:
    "Không thể hủy phiếu nhập kho vì không xác định được trạng thái đơn hàng trước đó",
  CANNOT_UPDATE_CANCELLED:
    "Không thể cập nhật phiếu nhập đã hủy. Vui lòng tạo phiếu nhập mới",
  CANNOT_MODIFY_CORE:
    "Không thể sửa các thông tin cốt lõi (kho, đơn hàng, số lượng). Vui lòng hủy phiếu và tạo mới",
  CANNOT_MODIFY_NOT_IN_STOCK:
    "Không thể sửa tình trạng phiếu nhập vì hàng hóa không còn tồn trong kho",
};
