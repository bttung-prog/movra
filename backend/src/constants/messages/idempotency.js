export const IDEMPOTENCY_MESSAGES = {
  KEY_REQUIRED: "Idempotency-Key header là bắt buộc cho thao tác này",
  KEY_INVALID: "Idempotency-Key không hợp lệ",
  REQUEST_IN_PROGRESS:
    "Yêu cầu tương tự đang được xử lý, vui lòng thử lại sau giây lát",
  PAYLOAD_MISMATCH: "Idempotency-Key đã được sử dụng với dữ liệu yêu cầu khác",
};
