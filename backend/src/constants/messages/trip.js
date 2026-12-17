export const TRIP_MESSAGES = {
  CREATE_SUCCESS: "Tạo chuyến xe thành công",
  GET_ALL_SUCCESS: "Lấy danh sách chuyến xe thành công",
  GET_ONE_SUCCESS: "Lấy thông tin chuyến xe thành công",
  GET_BY_CODE_SUCCESS: "Lấy thông tin chuyến xe theo mã thành công",
  UPDATE_SUCCESS: "Cập nhật chuyến xe thành công",
  DELETE_SUCCESS: "Xóa chuyến xe thành công",
  RESTORE_SUCCESS: "Khôi phục chuyến xe thành công",
  ASSIGN_FLEET_SUCCESS:
    "Điều động tài xế và phương tiện cho chuyến xe thành công",
  REASSIGN_SUCCESS: "Điều phối lại tài xế và phương tiện thành công",
  GET_ASSIGNMENTS_SUCCESS: "Lấy lịch sử điều phối chuyến xe thành công",
  GET_AUDIT_LOGS_SUCCESS: "Lấy lịch sử thay đổi chuyến xe thành công",
  START_SUCCESS: "Bắt đầu chuyến xe thành công",
  COMPLETE_SUCCESS: "Hoàn thành chuyến xe thành công",
  CANCEL_SUCCESS: "Hủy chuyến xe thành công",
  ADD_LOG_SUCCESS: "Thêm nhật ký hành trình thành công",
  GET_LOGS_SUCCESS: "Lấy nhật ký hành trình thành công",
  GET_LATEST_LOG_SUCCESS: "Lấy nhật ký hành trình mới nhất thành công",
  ADD_EXPENSE_SUCCESS: "Thêm chi phí chuyến xe thành công",
  GET_EXPENSES_SUCCESS: "Lấy danh sách chi phí chuyến xe thành công",
  GET_TOTAL_EXPENSES_SUCCESS: "Lấy tổng chi phí chuyến xe thành công",
  UPDATE_EXPENSE_SUCCESS: "Cập nhật chi phí chuyến xe thành công",
  DELETE_EXPENSE_SUCCESS: "Xóa chi phí chuyến xe thành công",
  NOT_FOUND: "Không tìm thấy chuyến xe",
  ALREADY_DELETED: "Chuyến xe đã bị xóa trước đó",
  VEHICLE_BUSY: (tripCode) =>
    `Phương tiện đã được lên lịch cho chuyến ${tripCode} trong khoảng thời gian này`,
  DRIVER_BUSY: (tripCode) =>
    `Tài xế đã được lên lịch cho chuyến ${tripCode} trong khoảng thời gian này`,
  START_BEFORE_END:
    "Thời gian bắt đầu dự kiến phải sớm hơn thời gian kết thúc dự kiến",
  DRIVER_NOT_ACTIVE: "Tài xế hiện không ở trạng thái hoạt động",
  VEHICLE_STATUS_INVALID: (status) =>
    `Không thể gán phương tiện vì trạng thái là '${status}'`,
  CODE_GEN_FAILED: "Không thể tạo mã chuyến xe duy nhất. Vui lòng thử lại",
  SCHEDULE_RESOURCE_UNAVAILABLE:
    "Phương tiện hoặc tài xế không còn khả dụng để lên lịch chuyến xe",
  TRIP_CHANGED_RETRY:
    "Chuyến xe vừa được cập nhật. Vui lòng tải lại và thử lại thao tác",
  CANNOT_DELETE_IN_PROGRESS:
    "Không thể xóa chuyến xe đang trong quá trình thực hiện",
  CANNOT_DELETE_ACTIVE_ORDERS: (count) =>
    `Không thể xóa chuyến xe: Hiện đang liên kết với ${count} đơn hàng`,
  TRIP_TYPE_HAS_ORDERS:
    "Không thể đổi loại chuyến khi chuyến đang có đơn hàng được gán",
  NOT_DELETED: "Chuyến xe chưa bị xóa",
  CANNOT_REASSIGN_STATUS: (status) =>
    `Không thể phân công lại tài xế hoặc phương tiện cho chuyến xe ở trạng thái '${status}'`,
  CANNOT_REASSIGN_PENDING_ASSIGNMENT:
    "Chuyến xe chưa được điều động tài xế và phương tiện. Vui lòng sử dụng chức năng điều động đội xe trước.",
  CANNOT_ASSIGN_FLEET_STATUS: (status) =>
    `Chỉ có thể điều động tài xế và phương tiện cho chuyến đang chờ điều phối. Trạng thái hiện tại: '${status}'`,
  FLEET_BOTH_REQUIRED:
    "Vui lòng cung cấp đầy đủ cả tài xế và phương tiện khi điều động đội xe",
  FLEET_ASSIGNMENT_NOT_ALLOWED:
    "Không được gán trực tiếp tài xế hoặc phương tiện khi tạo chuyến. Vui lòng sử dụng chức năng điều động đội xe sau khi tạo chuyến.",
  FLEET_NOT_ASSIGNED_FOR_DEPARTURE:
    "Chuyến xe chưa được gán đủ tài xế và phương tiện nên chưa thể khởi hành",
  WAREHOUSE_REQUIRED: "Không xác định được kho vận hành của chuyến xe",
  CANNOT_REASSIGN_IN_PROGRESS:
    "Không thể đổi tài xế hoặc phương tiện khi chuyến đang diễn ra. Vui lòng thực hiện trước khi khởi hành hoặc tạo chuyến chuyển tiếp riêng.",
  REASSIGN_PARAMS_REQUIRED:
    "Vui lòng cung cấp newDriverId hoặc newVehicleId để phân công lại",
  REASSIGN_NO_CHANGE:
    "Tài xế hoặc phương tiện mới phải khác với phân công hiện tại",
  REASSIGN_ENDPOINT_REQUIRED:
    "Vui lòng sử dụng chức năng phân công lại để thay đổi tài xế hoặc phương tiện",
  NEW_DRIVER_NOT_ACTIVE: "Tài xế mới không ở trạng thái hoạt động",
  NEW_VEHICLE_NOT_AVAILABLE: (status) =>
    `Phương tiện mới không khả dụng (trạng thái: ${status})`,
  DRIVER_REQUIRED_FOR_WAREHOUSE_SCOPE:
    "Không xác định được kho của chuyến đi vì chuyến chưa được gán tài xế",
  DRIVER_WAREHOUSE_MISMATCH: "Tài xế phải thuộc cùng kho với chuyến đi",
  VEHICLE_WAREHOUSE_MISMATCH: "Phương tiện phải thuộc cùng kho với chuyến đi",
  ROUTE_ORIGIN_WAREHOUSE_MISMATCH:
    "Kho vận hành của chuyến phải là kho đi của tuyến",
  ROUTE_WAREHOUSE_MISMATCH:
    "Kho phụ trách tuyến đường phải trùng với kho vận hành của chuyến",
  ROUTE_TYPE_MISMATCH: (tripType) =>
    `Tuyến đường không phù hợp với loại chuyến '${tripType}'`,
  ROUTE_INACTIVE: "Tuyến đường đã ngừng sử dụng, không thể gán vào chuyến xe",
  ROUTE_REQUIRED: "Chuyến xe phải có tuyến đường",
  ROUTE_HAS_ORDERS: "Không thể đổi tuyến vì chuyến đã có đơn hàng khác tuyến",
  TOTAL_ORDER_SYSTEM_MANAGED: "Tổng số đơn của chuyến được hệ thống tự tính",
  CANNOT_COMPLETE_ACTIVE_ORDERS: (count) =>
    `Không thể hoàn thành chuyến xe: Còn ${count} đơn hàng chưa được cập nhật kết quả`,
  CANNOT_LOG_STATUS: (status) =>
    `Không thể thêm nhật ký cho chuyến xe đã ở trạng thái ${status}`,
  INVALID_TRACKING_STATUS_TRANSITION: (currentStatus, nextStatus) =>
    `Không thể chuyển trạng thái hành trình từ '${currentStatus}' sang '${nextStatus}' qua nhật ký theo dõi`,
  CANNOT_LOG_PLANNED_STATUS:
    "Không thể tạo nhật ký hành trình với trạng thái đã lên kế hoạch",
  NOT_ASSIGNED_DRIVER: "Bạn không phải là tài xế được phân công cho chuyến này",
  CANNOT_COMPLETE_STATUS:
    "Không thể hoàn thành chuyến xe chưa khởi hành hoặc chưa chuyển sang trạng thái đang thực hiện",
  LOG_NOT_FOUND: "Không tìm thấy nhật ký hành trình cho chuyến xe này",
  EXPENSE_AMOUNT_POSITIVE: "Số tiền chi phí phải lớn hơn 0",
  EXPENSE_NOT_FOUND: "Không tìm thấy chi phí chuyến xe",
  EXPENSE_DELETE_OWN_ONLY: "Bạn chỉ có thể xóa chi phí do chính mình tạo",
};
