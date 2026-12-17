export const GOODS_CATEGORY_MESSAGES = {
  CREATE_SUCCESS: "Tạo danh mục hàng hóa thành công",
  GET_ALL_SUCCESS: "Lấy danh sách danh mục hàng hóa thành công",
  GET_ONE_SUCCESS: "Lấy thông tin danh mục hàng hóa thành công",
  UPDATE_SUCCESS: "Cập nhật danh mục hàng hóa thành công",
  DELETE_SUCCESS: "Xóa danh mục hàng hóa thành công",
  RESTORE_SUCCESS: "Khôi phục danh mục hàng hóa thành công",
  NOT_FOUND: "Không tìm thấy danh mục hàng hóa",
  ALREADY_DELETED: "Danh mục hàng hóa đã bị xóa",
  NAME_EXISTS: "Tên danh mục hàng hóa đã tồn tại",
  PREVIOUSLY_DELETED:
    "Danh mục hàng hóa với tên này đã bị xóa trước đó. Vui lòng khôi phục thay vì tạo mới.",
  CANNOT_DELETE_HAS_STOCK: (count) =>
    `Không thể xóa danh mục hàng hóa: Hiện đang có ${count} mặt hàng trong kho`,
  CANNOT_DELETE_ACTIVE_ORDERS: (count) =>
    `Không thể xóa danh mục hàng hóa: Hiện đang được liên kết với ${count} đơn hàng đang xử lý`,
  NOT_DELETED: "Danh mục hàng hóa chưa bị xóa",
  CANNOT_RESTORE_NAME_EXISTS:
    "Không thể khôi phục: Đã tồn tại một danh mục hàng hóa đang hoạt động có cùng tên",
};
