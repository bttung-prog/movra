export const ORDER_STATUS_META = {
  created: { label: "Mới tạo", tone: "neutral" },
  driver_assigned: { label: "Đã phân tài xế", tone: "info" },
  pickup_scheduled: { label: "Hẹn lấy hàng", tone: "info" },
  picked_up: { label: "Đã lấy hàng", tone: "info" },
  stored: { label: "Đang lưu kho", tone: "neutral" },
  transporting: { label: "Đang trung chuyển", tone: "info" },
  out_for_delivery: { label: "Đang giao hàng", tone: "info" },
  delivery_scheduled: { label: "Hẹn giao hàng", tone: "info" },
  delivered: { label: "Đã giao thành công", tone: "success" },
  failed: { label: "Giao không thành công", tone: "warning" },
  returned: { label: "Đã hoàn hàng", tone: "danger" },
  cancelled: { label: "Đã hủy", tone: "danger" },
};

export const CANCELLABLE_ORDER_STATUSES = [
  "created",
  "driver_assigned",
  "pickup_scheduled",
];

export const ACTIVE_ORDER_STATUSES = [
  "created",
  "driver_assigned",
  "pickup_scheduled",
  "picked_up",
  "stored",
  "transporting",
  "out_for_delivery",
  "delivery_scheduled",
];

export const PAYMENT_STATUS_META = {
  pending: { label: "Chờ thanh toán", tone: "warning" },
  completed: { label: "Đã thanh toán", tone: "success" },
  failed: { label: "Thất bại", tone: "danger" },
  refunded: { label: "Đã hoàn tiền", tone: "neutral" },
  partially_refunded: { label: "Hoàn tiền một phần", tone: "neutral" },
};

export const SERVICE_TYPE_LABELS = {
  standard: "Tiêu chuẩn",
  express: "Hỏa tốc",
  same_day: "Giao trong ngày",
};

export const SHIPPING_MODE_LABELS = {
  consolidated: "Hàng ghép (LTL)",
  direct: "Nguyên chuyến (FTL)",
};

export const PAYMENT_TERMS_LABELS = {
  immediate: "Thanh toán ngay",
  net_15: "Công nợ 15 ngày (Net 15)",
  net_30: "Công nợ 30 ngày (Net 30)",
};

export const FAILURE_REASON_TYPE_LABELS = {
  customer_rejected: "Người nhận từ chối nhận hàng",
  damaged: "Hàng hóa hư hỏng",
  wrong_address: "Sai hoặc không tìm thấy địa chỉ",
  payment_failed: "Không thu được tiền COD",
  other: "Lý do khác",
};

export const ORDER_STATUS_OPTIONS = Object.entries(ORDER_STATUS_META).map(
  ([value, meta]) => ({
    value,
    label: meta.label,
  }),
);

export const PAYMENT_STATUS_OPTIONS = [
  { value: "pending", label: PAYMENT_STATUS_META.pending.label },
  { value: "completed", label: PAYMENT_STATUS_META.completed.label },
  { value: "failed", label: PAYMENT_STATUS_META.failed.label },
  { value: "refunded", label: PAYMENT_STATUS_META.refunded.label },
];

export const SERVICE_TYPE_OPTIONS = Object.entries(SERVICE_TYPE_LABELS).map(
  ([value, label]) => ({
    value,
    label,
  }),
);

export const SHIPPING_MODE_OPTIONS = Object.entries(SHIPPING_MODE_LABELS).map(
  ([value, label]) => ({
    value,
    label,
  }),
);
