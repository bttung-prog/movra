export const VEHICLE_MESSAGES = {
  CREATE_TYPE_SUCCESS: "Tạo loại phương tiện thành công",
  GET_ALL_TYPES_SUCCESS: "Lấy danh sách loại phương tiện thành công",
  GET_DELETED_TYPES_SUCCESS: "Lấy danh sách loại phương tiện đã xóa thành công",
  GET_TYPE_SUCCESS: "Lấy thông tin loại phương tiện thành công",
  UPDATE_TYPE_SUCCESS: "Cập nhật loại phương tiện thành công",
  DELETE_TYPE_SUCCESS: "Xóa loại phương tiện thành công",
  RESTORE_TYPE_SUCCESS: "Khôi phục loại phương tiện thành công",
  TYPE_EXISTS: "Loại phương tiện đã tồn tại",
  TYPE_NOT_FOUND: "Không tìm thấy loại phương tiện",
  TYPE_ALREADY_DELETED: "Loại phương tiện đã bị xóa",
  TYPE_NAME_EXISTS: "Tên loại phương tiện đã tồn tại",
  TYPE_CANNOT_DELETE_ASSIGNED: (count) =>
    `Không thể xóa loại phương tiện: Hiện đang được gán cho ${count} phương tiện`,
  TYPE_NOT_DELETED: "Loại phương tiện chưa bị xóa",

  CREATE_SUCCESS: "Tạo phương tiện thành công",
  GET_ALL_SUCCESS: "Lấy danh sách phương tiện thành công",
  GET_ONE_SUCCESS: "Lấy thông tin phương tiện thành công",
  GET_EXPIRED_REGISTRATION_SUCCESS:
    "Lấy danh sách phương tiện hết hạn đăng kiểm thành công",
  GET_EXPIRED_INSURANCE_SUCCESS:
    "Lấy danh sách phương tiện hết hạn bảo hiểm thành công",
  UPDATE_SUCCESS: "Cập nhật thông tin phương tiện thành công",
  CHANGE_STATUS_SUCCESS: "Thay đổi trạng thái phương tiện thành công",
  DELETE_SUCCESS: "Xóa phương tiện thành công",
  RESTORE_SUCCESS: "Khôi phục phương tiện thành công",
  UPDATE_ODOMETER_SUCCESS: "Cập nhật chỉ số công-tơ-mét thành công",
  RENEW_REGISTRATION_SUCCESS: "Gia hạn đăng kiểm phương tiện thành công",
  RENEW_INSURANCE_SUCCESS: "Gia hạn bảo hiểm phương tiện thành công",
  PLATE_EXISTS: "Biển số xe đã tồn tại",
  NOT_FOUND: "Không tìm thấy phương tiện",
  UPDATE_ODO_ONLY_ASSIGNED:
    "Bạn chỉ có thể cập nhật chỉ số công-tơ-mét cho xe được gán cho mình",
  ODO_LESS_THAN_CURRENT:
    "Chỉ số công-tơ-mét mới không được nhỏ hơn chỉ số hiện tại",
  VEHICLE_NOT_MATCH_TRIP:
    "Phương tiện không khớp với phương tiện được gán cho chuyến đi này",
  DRIVER_NOT_MATCH_TRIP:
    "Tài xế không khớp với tài xế được gán cho chuyến đi này",
  VEHICLE_IN_USE:
    "Phương tiện không thể sử dụng vì đang trong quá trình vận hành",
  VEHICLE_STATUS_INVALID: (status) =>
    `Phương tiện không thể sử dụng vì trạng thái là '${status}'`,
  START_ODO_LESS_THAN_CURRENT: (startOdo, current) =>
    `Số km ban đầu (${startOdo}) không được nhỏ hơn chỉ số công-tơ-mét hiện tại (${current || 0})`,

  CHECK_IN_SUCCESS: "Nhận phương tiện (check-in) thành công",
  CHECK_OUT_SUCCESS: "Trả phương tiện (check-out) thành công",
  GET_ALL_LOGS_SUCCESS: "Lấy danh sách nhật ký sử dụng xe thành công",
  GET_LOG_SUCCESS: "Lấy thông tin nhật ký sử dụng xe thành công",
  GET_LOGS_BY_VEHICLE_SUCCESS:
    "Lấy danh sách nhật ký theo phương tiện thành công",
  GET_LOGS_BY_DRIVER_SUCCESS: "Lấy danh sách nhật ký theo tài xế thành công",
  GET_LOGS_BY_TRIP_SUCCESS: "Lấy danh sách nhật ký theo chuyến xe thành công",
  GET_STATS_SUCCESS: "Lấy thống kê sử dụng phương tiện thành công",
  UPDATE_LOG_SUCCESS: "Cập nhật nhật ký sử dụng xe thành công",
  DELETE_LOG_SUCCESS: "Xóa nhật ký sử dụng xe thành công",
  RESTORE_LOG_SUCCESS: "Khôi phục nhật ký sử dụng xe thành công",
  LOG_NOT_FOUND: "Không tìm thấy nhật ký sử dụng xe",
  LOG_ACCESS_DENIED: "Bạn không có quyền truy cập nhật ký sử dụng xe này",
  END_ODO_LESS_THAN_START: (endOdo, startOdo) =>
    `Chỉ số kết thúc (${endOdo}) không được nhỏ hơn chỉ số ban đầu (${startOdo})`,
  START_TIME_MUST_BEFORE_END:
    "Thời gian bắt đầu phải trước hoặc bằng thời gian kết thúc",
  END_TIME_MUST_AFTER_START:
    "Thời gian kết thúc phải sau hoặc bằng thời gian bắt đầu",
  FUEL_CONSUMED_INVALID: "Lượng nhiên liệu tiêu thụ phải lớn hơn hoặc bằng 0",
  LOG_ALREADY_CHECKED_OUT: "Nhật ký sử dụng xe này đã được check-out trước đó",
  LOG_NOT_DELETED: "Nhật ký sử dụng xe chưa bị xóa",
};
