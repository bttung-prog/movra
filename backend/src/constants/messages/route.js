export const ROUTE_MESSAGES = {
  CREATE_SUCCESS: "Tạo tuyến đường thành công",
  GET_ALL_SUCCESS: "Lấy danh sách tuyến đường thành công",
  GET_ONE_SUCCESS: "Lấy thông tin tuyến đường thành công",
  UPDATE_SUCCESS: "Cập nhật tuyến đường thành công",
  DELETE_SUCCESS: "Xóa tuyến đường thành công",
  RESTORE_SUCCESS: "Khôi phục tuyến đường thành công",
  ORIGIN_REQUIRED: "Điểm xuất phát là bắt buộc",
  DESTINATION_REQUIRED: "Điểm đến là bắt buộc",
  DISTANCE_REQUIRED: "Khoảng cách là bắt buộc",
  DURATION_REQUIRED: "Thời gian dự kiến là bắt buộc",
  IDENTICAL_ORIGIN_DEST: "Điểm xuất phát và điểm đến không thể giống nhau",
  DISTANCE_MUST_POSITIVE: "Khoảng cách phải là số dương lớn hơn 0",
  DURATION_MUST_POSITIVE: "Thời gian dự kiến phải là số dương lớn hơn 0",
  NOT_FOUND: "Không tìm thấy tuyến đường",
  ALREADY_DELETED: "Tuyến đường đã bị xóa",
  ALREADY_EXISTS: (origin, destination) =>
    `Tuyến đường từ '${origin}' đến '${destination}' đã tồn tại`,
  RESPONSIBLE_WAREHOUSE_REQUIRED: "Kho phụ trách tuyến đường là bắt buộc",
  WAREHOUSE_COORDINATES_REQUIRED: (warehouseName) =>
    `Kho '${warehouseName}' chưa có toạ độ. Vui lòng cập nhật toạ độ kho trước khi tạo tuyến đường`,
  ENDPOINT_COORDINATES_REQUIRED: (position) =>
    `Điểm ${position} phải có toạ độ hợp lệ`,
  ENDPOINT_NOT_IDENTICAL: "Điểm xuất phát và điểm đến không thể trùng nhau",
  CANNOT_UPDATE_USED_ROUTE:
    "Không thể cập nhật tuyến đường đã được sử dụng. Vui lòng tạo tuyến đường mới",
  CANNOT_DELETE_USED_ROUTE:
    "Không thể xóa tuyến đường đã được sử dụng. Vui lòng chuyển tuyến sang trạng thái ngừng sử dụng",
  INVALID_STATUS: "Trạng thái tuyến đường không hợp lệ",
  STATUS_UPDATE_SUCCESS: "Cập nhật trạng thái tuyến đường thành công",
  DISPATCHER_INTER_WAREHOUSE_FORBIDDEN:
    "Điều phối viên không có quyền tạo hoặc thay đổi tuyến trung chuyển giữa các kho. Vui lòng liên hệ quản trị viên",
  CANNOT_CHANGE_ORIGIN_WITH_TRIPS:
    "Không thể đổi kho đi vì chuyến gắn với tuyến không khớp kho đi mới",
  CANNOT_DELETE_ACTIVE_TRIPS: (count) =>
    `Không thể xóa tuyến đường: Hiện đang liên kết với ${count} chuyến đi đang hoạt động`,
  CANNOT_DELETE_ACTIVE_ORDERS: (count) =>
    `Không thể xóa tuyến đường: Hiện đang liên kết với ${count} đơn hàng đang hoạt động`,
  NOT_DELETED: "Tuyến đường chưa bị xóa",
};
