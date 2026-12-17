export const ORDER_MESSAGES = {
  CREATE_SUCCESS: "Tạo đơn hàng thành công",
  GET_ALL_SUCCESS: "Lấy danh sách đơn hàng thành công",
  GET_MY_ORDERS_SUCCESS: "Lấy danh sách đơn hàng của tôi thành công",
  GET_ONE_SUCCESS: "Lấy thông tin đơn hàng thành công",
  GET_BY_TRIP_SUCCESS: "Lấy danh sách đơn hàng theo chuyến xe thành công",
  UPDATE_SUCCESS: "Cập nhật thông tin đơn hàng thành công",
  DELETE_SUCCESS: "Xóa đơn hàng thành công",
  CANCEL_SUCCESS: "Hủy đơn hàng thành công",
  UPDATE_STATUS_SUCCESS: "Cập nhật trạng thái đơn hàng thành công",
  PICKUP_CONFIRMATION_SUCCESS: "Ghi nhận kết quả lấy hàng thành công",
  MARK_DELIVERED_SUCCESS: "Đánh dấu đơn hàng đã giao thành công",
  ASSIGN_TO_TRIP_SUCCESS: "Gán đơn hàng vào chuyến xe thành công",
  UNASSIGN_FROM_TRIP_SUCCESS: "Gỡ đơn hàng khỏi chuyến xe thành công",
  GET_STATS_SUCCESS: "Lấy thống kê đơn hàng thành công",
  ADD_TRACKING_SUCCESS: "Thêm nhật ký theo dõi đơn hàng thành công",
  GET_TRACKING_SUCCESS: "Lấy lịch sử theo dõi đơn hàng thành công",
  GET_LATEST_TRACKING_SUCCESS:
    "Lấy nhật ký theo dõi đơn hàng mới nhất thành công",
  NOT_FOUND: "Không tìm thấy đơn hàng",
  ALREADY_DELETED: "Đơn hàng đã bị xóa",
  ACCESS_DENIED:
    "Truy cập bị từ chối. Bạn không phải là chủ sở hữu của đơn hàng này",
  CATEGORY_REQUIRED: "Danh mục hàng hóa là bắt buộc",
  CUSTOMER_REQUIRED: "Thông tin khách hàng là bắt buộc",
  CUSTOMER_ROUTE_NOT_ALLOWED: "Khách hàng không cần chọn tuyến khi tạo đơn",
  WAREHOUSE_REQUIRED:
    "Vui lòng chọn kho phụ trách hoặc cung cấp tọa độ điểm lấy hàng để tự động chọn kho",
  PICKUP_LOCATION_REQUIRED:
    "Cần tọa độ điểm lấy hàng để tự động chọn kho gần nhất",
  DELIVERY_LOCATION_REQUIRED:
    "Cần tọa độ điểm giao hàng để xác định kho đích và tính khoảng cách vận chuyển",
  ROUTE_NOT_SUPPORTED:
    "Chưa hỗ trợ tuyến vận chuyển giữa kho lấy hàng và kho giao hàng",
  DIRECT_ROUTE_NOT_ALLOWED:
    "Đơn hàng chạy thẳng nguyên chuyến không sử dụng tuyến trung chuyển",
  TRANSFER_REQUIRED_BEFORE_DELIVERY:
    "Đơn hàng cần được trung chuyển tới kho đích trước khi gán vào chuyến giao hàng",
  CODE_GEN_FAILED: "Không thể tạo mã đơn hàng duy nhất. Vui lòng thử lại",
  INVALID_SHIPPING_FEE: "Không thể xác định phí vận chuyển hợp lệ",
  SHIPPING_FEE_ALREADY_PAID:
    "Phí vận chuyển của đơn hàng này đã được thanh toán",
  CANCELLED_ORDER_CANNOT_BE_BILLED:
    "Không thể tạo khoản thanh toán cho đơn hàng đã hủy",
  CANNOT_MODIFY_CORE: (status) =>
    `Không thể sửa đổi thông tin vận chuyển cốt lõi của đơn hàng ở trạng thái '${status}'`,
  CANNOT_MODIFY_SETTLED_FINANCIALS:
    "Không thể thay đổi thông tin COD, phí vận chuyển hoặc khách hàng khi đơn hàng đang được đối soát hoặc đã đối soát",
  COD_AMOUNT_LOCKED_AFTER_COLLECTION:
    "Không thể thay đổi tiền COD sau khi đã thu hoặc nộp COD",
  CUSTOMER_LOCKED_AFTER_COD:
    "Không thể thay đổi khách hàng sau khi đã thu hoặc nộp COD",
  COD_COLLECTION_REQUIRED:
    "Đơn hàng có tiền thu hộ (COD). Vui lòng xác nhận số tiền COD đã thu khi giao hàng",
  INVALID_COD_COLLECTED_AMOUNT:
    "Số tiền COD thu được không hợp lệ hoặc không đủ số tiền COD của đơn hàng",
  CANNOT_MARK_DELIVERED: (status) =>
    `Không thể đánh dấu đơn hàng đã giao khi trạng thái hiện tại là '${status}'`,
  NOT_DRIVER_OF_TRIP: "Bạn không phải là tài xế được phân công cho chuyến này",
  CANNOT_CANCEL_STATUS: (status) =>
    `Không thể hủy đơn hàng khi trạng thái là '${status}'. Chỉ có thể hủy đơn trước khi lấy hàng`,
  CANCEL_STATUS_CHANGED:
    "Trạng thái đơn hàng vừa thay đổi. Vui lòng tải lại dữ liệu",
  CUSTOMER_FINANCIAL_STATE_CHANGED:
    "Số liệu tài chính của khách hàng vừa thay đổi. Giao dịch đã được hủy",
  ORDER_IDS_REQUIRED_ASSIGN: "Vui lòng cung cấp danh sách orderIds để gán",
  ORDERS_NOT_FOUND: "Một hoặc nhiều đơn hàng không tìm thấy",
  CANNOT_ASSIGN_ORDER_STATUS: (orderCode, status) =>
    `Đơn hàng '${orderCode}' không thể gán vào chuyến khi đang ở trạng thái '${status}'`,
  CANNOT_UNASSIGN_ORDER_STATUS: (orderCode, status) =>
    `Đơn hàng '${orderCode}' không thể gỡ khỏi chuyến khi đang ở trạng thái '${status}'`,
  ORDER_ALREADY_ASSIGNED: "Đơn hàng đã được gán vào một chuyến khác",
  ORDER_NOT_ASSIGNED: "Đơn hàng chưa được gán vào chuyến xe nào",
  ORDER_TRIP_TYPE_MISMATCH:
    "Đơn hàng chưa nhập kho phải được gán vào chuyến lấy hàng; đơn đã nhập kho chỉ được gán vào chuyến giao hoặc trung chuyển",
  DIRECT_TRIP_SINGLE_ORDER:
    "Chuyến chạy thẳng chỉ được gán duy nhất 1 đơn hàng",
  DIRECT_TRIP_ORDER_MISMATCH:
    "Chuyến chạy thẳng chỉ nhận đơn hàng có hình thức vận chuyển trực tiếp",
  DIRECT_ORDER_TRIP_MISMATCH:
    "Đơn hàng chạy thẳng chỉ được gán vào chuyến chạy thẳng",
  DIRECT_TRIP_CANNOT_CANCEL_WITH_PICKED_UP:
    "Không thể hủy chuyến chạy thẳng khi đơn hàng đã được lấy. Vui lòng giao hàng hoặc báo giao thất bại trước",
  DIRECT_ROUTE_LOCATION_MISMATCH:
    "Tuyến của chuyến chạy thẳng không khớp với điểm lấy/điểm giao của đơn hàng",
  DIRECT_ORDER_LOCATIONS_REQUIRED:
    "Đơn hàng chạy thẳng phải có toạ độ điểm lấy và điểm giao để đối chiếu với tuyến",
  PICKUP_TRIP_REQUIRED:
    "Chỉ có thể xác nhận lấy hàng cho đơn thuộc chuyến lấy hàng",
  PICKUP_TRIP_NOT_IN_PROGRESS:
    "Chỉ có thể xác nhận lấy hàng khi chuyến đang thực hiện",
  PICKUP_ORDER_STATUS_INVALID: (status) =>
    `Không thể xác nhận lấy hàng cho đơn có trạng thái '${status}'`,
  PICKUP_CONFIRMATION_REQUIRED:
    "Vui lòng dùng API xác nhận lấy hàng để cập nhật trạng thái đơn",
  STORAGE_REQUIRES_RECEIPT:
    "Chỉ phiếu nhập kho mới được chuyển đơn hàng sang trạng thái đã nhập kho",
  INVALID_TRACKING_STATUS_TRANSITION: (currentStatus, nextStatus) =>
    `Không thể chuyển trạng thái đơn hàng từ '${currentStatus}' sang '${nextStatus}' qua nhật ký theo dõi`,
  ORDER_TRIP_CHANGE_REQUIRES_ASSIGNMENT:
    "Vui lòng dùng thao tác gán hoặc gỡ đơn khỏi chuyến để thay đổi chuyến của đơn hàng",
  ORDER_ASSIGNMENT_CHANGED:
    "Trạng thái hoặc chuyến của đơn hàng vừa thay đổi. Vui lòng tải lại dữ liệu",
  ROUTE_TRIP_MISMATCH: "Tuyến của đơn hàng không khớp với tuyến của chuyến",
  TRIP_NOT_PLANNED:
    "Chỉ có thể gán đơn vào chuyến đang ở trạng thái đã lên kế hoạch",
  ORDER_IDS_REQUIRED_UNASSIGN: "Vui lòng cung cấp danh sách orderIds để gỡ",
  CANNOT_DELETE_STATUS: (status) =>
    `Chỉ có thể xóa các đơn hàng mới tạo. Trạng thái hiện tại là '${status}'`,
  TRACKING_NOT_FOUND: "Không tìm thấy nhật ký theo dõi cho đơn hàng này",
  EXCEED_VEHICLE_WEIGHT: (current, capacity) =>
    `Tổng khối lượng đơn hàng (${current} kg) vượt quá tải trọng xe (${capacity} kg)`,
  EXCEED_VEHICLE_VOLUME: (current, capacity) =>
    `Tổng thể tích đơn hàng (${current} m³) vượt quá thể tích thùng xe (${capacity} m³)`,
};
