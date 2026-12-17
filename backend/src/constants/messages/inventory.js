export const INVENTORY_MESSAGES = {
  GET_ALL_SUCCESS: "Lấy danh sách tồn kho thành công",
  GET_ONE_SUCCESS: "Lấy thông tin tồn kho thành công",
  UPDATE_SUCCESS: "Cập nhật tồn kho thành công",
  GET_SUMMARY_SUCCESS: "Lấy tổng quan tồn kho thành công",
  NOT_FOUND: "Không tìm thấy thông tin tồn kho",
  ALREADY_DELETED: "Hàng tồn kho đã bị xóa trước đó",
  QTY_MUST_BE_GREATER_THAN_ZERO: "Số lượng phải lớn hơn 0",
  ALREADY_IN_STOCK:
    "Đơn hàng đã có trong kho này. Cần phải xuất kho trước khi nhập lại",
  RECORD_NOT_FOUND: "Không tìm thấy thông tin tồn kho cho đơn hàng này",
  WAREHOUSE_AND_ORDER_REQUIRED: "Mã kho và mã đơn hàng là bắt buộc",
  INVALID_CONDITION:
    "Tình trạng hàng hóa không hợp lệ. Phải là 'good' hoặc 'damaged'",
  LOCATION_EMPTY: "Vị trí lưu kho không được để trống",
  CANNOT_UPDATE_NOT_IN_STOCK:
    "Không thể cập nhật cho hàng hóa không còn trong kho",
  CONCURRENT_MODIFICATION:
    "Không thể cập nhật vì dữ liệu tồn kho vừa thay đổi. Vui lòng tải lại và thử lại",
  INVALID_STATUS:
    "Trạng thái tồn kho không hợp lệ. Phải là 'in_stock' hoặc 'issued'",
  QTY_MUST_BE_NON_NEGATIVE: "Số lượng phải lớn hơn hoặc bằng 0",
  ALREADY_ISSUED: "Hàng hóa của đơn hàng này đã được xuất kho",
  CONCURRENT_UPDATE_ERROR:
    "Xuất kho thất bại do có thao tác cập nhật đồng thời. Vui lòng thử lại",
  UNAUTHORIZED_VIEW_DIFFERENT_WAREHOUSE:
    "Bạn không có quyền xem tồn kho của kho khác",
  UNAUTHORIZED_UPDATE_DIFFERENT_WAREHOUSE:
    "Bạn không có quyền cập nhật tồn kho của kho khác",
  UNAUTHORIZED_DELETE_DIFFERENT_WAREHOUSE:
    "Bạn không có quyền xóa tồn kho của kho khác",
};
