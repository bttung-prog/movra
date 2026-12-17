export const WAREHOUSE_MESSAGES = {
  CREATE_SUCCESS: "Tạo kho thành công",
  GET_ALL_SUCCESS: "Lấy danh sách kho thành công",
  GET_ONE_SUCCESS: "Lấy thông tin kho thành công",
  UPDATE_SUCCESS: "Cập nhật kho thành công",
  CHANGE_STATUS_SUCCESS: "Thay đổi trạng thái kho thành công",
  DELETE_SUCCESS: "Xóa kho thành công",
  RESTORE_SUCCESS: "Khôi phục kho thành công",
  GET_STATS_SUCCESS: "Lấy thống kê kho thành công",
  GET_STAFF_SUCCESS: "Lấy danh sách nhân viên kho thành công",
  NOT_FOUND: "Không tìm thấy kho",
  ALREADY_DELETED: "Kho đã bị xóa trước đó",
  NOT_ACTIVE: "Kho hiện không hoạt động",
  NO_ACTIVE_WAREHOUSES: "Không có kho đang hoạt động để nhận đơn",
  COORDINATES_NOT_CONFIGURED:
    "Cần cấu hình tọa độ cho tất cả kho đang hoạt động trước khi tự động phân kho",
  ALREADY_EXISTS: "Kho đã tồn tại",
  NAME_EXISTS: "Tên kho đã tồn tại",
  INVALID_STATUS: "Trạng thái kho không hợp lệ",
  CANNOT_DELETE_HAS_STOCK: (count) =>
    `Không thể xóa kho: Kho vẫn còn ${count} mặt hàng tồn kho. Vui lòng chuyển hoặc xuất hết hàng trước.`,
  CANNOT_DEACTIVATE_HAS_STOCK: (count) =>
    `Không thể ngừng hoạt động kho: Kho vẫn còn ${count} mặt hàng tồn kho. Vui lòng chuyển hoặc xuất hết hàng trước.`,
  CANNOT_DEACTIVATE_HAS_ACTIVE_PERSONNEL: (dispatcherCount, staffCount) =>
    `Không thể ngừng hoạt động hoặc xóa kho: Kho đang được gán cho ${dispatcherCount} điều phối viên và ${staffCount} nhân viên kho đang hoạt động. Vui lòng điều chuyển hoặc cho nghỉ họ trước.`,
  NOT_DELETED: "Kho chưa bị xóa",
  CANNOT_RESTORE_NAME_EXISTS:
    "Không thể khôi phục: Đã tồn tại một kho đang hoạt động có cùng tên này",
  ACCESS_DENIED: "Bạn không có quyền truy cập tài nguyên của kho khác",
  DISPATCHER_NOT_ASSIGNED: "Điều phối viên chưa được phân bổ vào kho nào",
  STAFF_NOT_ASSIGNED: "Nhân viên kho chưa được phân bổ vào kho nào",
  INVALID_WAREHOUSE_REF:
    "Tham chiếu kho không hợp lệ: Tài nguyên chưa được gán vào kho hợp lệ",
};
