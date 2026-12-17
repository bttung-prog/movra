export const FAILURE_REASON_MESSAGES = {
  CREATE_SUCCESS: "Báo cáo sự cố giao hàng thành công",
  GET_ALL_SUCCESS: "Lấy danh sách sự cố thành công",
  GET_ONE_SUCCESS: "Lấy chi tiết sự cố thành công",
  GET_ORDER_LOGS_SUCCESS: "Lấy danh sách sự cố của đơn hàng thành công",
  GET_TRIP_LOGS_SUCCESS: "Lấy danh sách sự cố của chuyến xe thành công",
  GET_STATS_SUCCESS: "Lấy thống kê sự cố thành công",
  UPDATE_SUCCESS: "Cập nhật báo cáo sự cố thành công",
  DELETE_SUCCESS: "Xóa báo cáo sự cố thành công",
  NOT_FOUND: "Không tìm thấy nhật ký sự cố",
  NOT_ASSIGNED_DRIVER: "Bạn không phải là tài xế được phân công cho chuyến này",
  CONCURRENT_UPDATE_ERROR:
    "Không thể cập nhật lần giao do đơn hàng vừa được cập nhật. Vui lòng thử lại",
  CANNOT_REPORT_STATUS: (status) =>
    `Không thể báo cáo sự cố cho đơn hàng có trạng thái '${status}'`,
  ORDER_NOT_IN_TRIP: "Đơn hàng không thuộc về chuyến xe này",
  CANNOT_REPORT_CANCELLED_TRIP:
    "Không thể báo cáo sự cố cho chuyến xe đã bị hủy",
  ACCESS_DENIED:
    "Truy cập bị từ chối. Bạn không phải là chủ sở hữu của đơn hàng này",
  CODE_EXISTS: "Mã lý do thất bại đã tồn tại",
};
