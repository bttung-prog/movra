export const ADDRESS_MESSAGES = {
  CREATE_SUCCESS: "Tạo địa chỉ thành công",
  GET_ALL_SUCCESS: "Lấy danh sách địa chỉ thành công",
  GET_ONE_SUCCESS: "Lấy thông tin địa chỉ thành công",
  UPDATE_SUCCESS: "Cập nhật địa chỉ thành công",
  DELETE_SUCCESS: "Xóa địa chỉ thành công",
  SET_DEFAULT_SUCCESS: "Đặt địa chỉ mặc định thành công",
  NOT_FOUND: "Không tìm thấy địa chỉ",
  NO_PERMISSION: (action = "truy cập") =>
    `Bạn không có quyền ${action} địa chỉ này`,
  CANNOT_UNSET_DEFAULT:
    "Không thể bỏ chọn địa chỉ mặc định. Vui lòng đặt địa chỉ khác làm mặc định thay thế.",
  CANNOT_DELETE_DEFAULT:
    "Không thể xóa địa chỉ mặc định. Vui lòng đặt địa chỉ khác làm mặc định trước khi xóa.",
};
