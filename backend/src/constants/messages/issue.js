export const ISSUE_MESSAGES = {
  CREATE_SUCCESS: "Tạo phiếu xuất kho thành công",
  GET_ALL_SUCCESS: "Lấy danh sách phiếu xuất kho thành công",
  GET_ONE_SUCCESS: "Lấy thông tin phiếu xuất kho thành công",
  GET_BY_TRIP_SUCCESS: "Lấy danh sách phiếu xuất kho theo chuyến xe thành công",
  UPDATE_SUCCESS: "Cập nhật phiếu xuất kho thành công",
  CANCEL_SUCCESS: "Hủy phiếu xuất kho thành công",
  NOT_FOUND: "Không tìm thấy phiếu xuất kho",
  QTY_GREATER_THAN_ZERO: "Số lượng phải lớn hơn 0",
  STAFF_NOT_ASSIGNED: "Nhân viên kho chưa được phân bổ vào kho nào",
  NOT_AUTHORIZED_WAREHOUSE: "Bạn không có quyền tạo phiếu xuất cho kho này",
  ORDER_NOT_IN_STOCK: "Đơn hàng không có sẵn trong kho để xuất",
  QTY_EXCEEDS_STOCK: (quantity, stock) =>
    `Số lượng xuất (${quantity}) vượt quá số lượng tồn kho (${stock})`,
  CODE_GEN_FAILED: "Không thể tạo mã phiếu xuất duy nhất. Vui lòng thử lại",
  ALREADY_CANCELLED: "Không thể hủy phiếu xuất đã bị hủy trước đó",
  CANCEL_NOT_AUTHORIZED:
    "Bạn không có quyền hủy phiếu xuất này. Chỉ Quản trị viên, Quản lý kho hoặc nhân viên tạo phiếu mới có thể hủy",
  TRIP_STATUS_INVALID: (status) =>
    `Không thể xuất hàng cho chuyến đi có trạng thái '${status}'. Chuyến xe phải ở trạng thái 'planned' hoặc 'in_progress'`,
  ORDER_STATUS_NOT_STORED: (status) =>
    `Không thể xuất đơn hàng có trạng thái '${status}'. Chỉ có thể xuất các đơn hàng đang ở trạng thái 'stored' trong kho`,
  DIRECT_ORDER_NOT_ALLOWED:
    "Đơn hàng chạy thẳng không đi qua kho nên không thể tạo phiếu xuất kho",
  ORDER_NOT_ASSIGNED_TRIP:
    "Đơn hàng chưa được phân công vào chuyến xe nào bởi điều phối viên. Vui lòng phân công đơn hàng vào chuyến xe này trước",
  ORDER_ASSIGNED_DIFFERENT_TRIP:
    "Đơn hàng đã được phân công vào một chuyến xe khác",
  ISSUED_BY_REQUIRED: "Mã người xuất hàng là bắt buộc",
  INVENTORY_NOT_FOUND:
    "Không tìm thấy mặt hàng tồn kho cho đơn hàng này trong kho được chỉ định",
  INVENTORY_NOT_IN_STOCK: "Hàng tồn kho không còn trong kho để xuất",
  CANNOT_ISSUE_DAMAGED:
    "Không thể xuất hàng hóa bị hư hỏng. Vui lòng kiểm tra và xử lý hư hỏng trước",
  QTY_MISMATCH: (qty) =>
    `Số lượng xuất phải khớp với số lượng tồn kho (${qty}). Hệ thống chưa hỗ trợ xuất một phần`,
  CATEGORY_MISMATCH: "Danh mục hàng hóa không khớp với hàng tồn kho",
  CANNOT_CANCEL_ORDER_STATUS: (status) =>
    `Không thể hủy phiếu xuất kho vì trạng thái đơn hàng hiện tại là '${status}'`,
  CANNOT_CANCEL_TRIP_STATUS: (status) =>
    `Không thể hủy phiếu xuất kho vì trạng thái chuyến xe hiện tại là '${status}'. Chỉ được phép hủy khi chuyến xe ở trạng thái 'planned'`,
  CANCEL_FAILED_INVENTORY_NOT_FOUND:
    "Không thể hủy xuất kho: Không tìm thấy mặt hàng tồn kho của đơn hàng này trong kho",
  CANCEL_FAILED_MODIFIED:
    "Hủy phiếu xuất kho thất bại: Phiếu xuất đã bị hủy hoặc đã qua chỉnh sửa",
  CANCEL_FAILED_NOT_ISSUED:
    "Hủy phiếu xuất kho thất bại: Hàng tồn kho không còn ở trạng thái đã xuất",
  CANNOT_UPDATE_CANCELLED:
    "Không thể cập nhật ghi chú cho phiếu xuất kho đã bị hủy",
};
