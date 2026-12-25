export const INVOICE_STATUS_META = {
  draft: { label: "Bản nháp", tone: "neutral" },
  issued: { label: "Đã phát hành", tone: "info" },
  partially_paid: { label: "Thanh toán một phần", tone: "warning" },
  overdue: { label: "Quá hạn", tone: "danger" },
  paid: { label: "Đã thanh toán", tone: "success" },
  cancelled: { label: "Đã hủy", tone: "danger" },
};

export const PAYABLE_INVOICE_STATUSES = [
  "issued",
  "partially_paid",
  "overdue",
];

export const INVOICE_STATUS_OPTIONS = Object.entries(INVOICE_STATUS_META).map(
  ([value, meta]) => ({
    value,
    label: meta.label,
  }),
);

export const PAYMENT_METHOD_LABELS = {
  wallet_balance: "Số dư ví",
  bank: "Chuyển khoản ngân hàng",
  e_wallet: "Ví điện tử",
  cash: "Tiền mặt",
};

export const CUSTOMER_PAYMENT_METHOD_OPTIONS = [
  { value: "wallet_balance", label: PAYMENT_METHOD_LABELS.wallet_balance },
  { value: "bank", label: PAYMENT_METHOD_LABELS.bank },
  { value: "e_wallet", label: PAYMENT_METHOD_LABELS.e_wallet },
];

export const PAYMENT_TX_STATUS_META = {
  pending: { label: "Chờ xác nhận", tone: "warning" },
  completed: { label: "Hoàn tất", tone: "success" },
  failed: { label: "Thất bại", tone: "danger" },
  refunded: { label: "Đã hoàn tiền", tone: "neutral" },
  partially_refunded: { label: "Hoàn tiền một phần", tone: "neutral" },
};

export const PAYMENT_TX_STATUS_OPTIONS = Object.entries(
  PAYMENT_TX_STATUS_META,
).map(([value, meta]) => ({
  value,
  label: meta.label,
}));

export const PAYMENT_PURPOSE_LABELS = {
  standard: "Thanh toán hóa đơn",
  wallet_top_up: "Nạp tiền vào ví",
};

export const PAYMENT_PURPOSE_OPTIONS = Object.entries(
  PAYMENT_PURPOSE_LABELS,
).map(([value, label]) => ({
  value,
  label,
}));

export const TOP_UP_METHOD_OPTIONS = [
  { value: "bank", label: "Chuyển khoản ngân hàng" },
  { value: "e_wallet", label: "Ví điện tử" },
];

export const WALLET_TX_TYPE_META = {
  top_up: { label: "Nạp tiền ví", tone: "success", defaultDirection: "credit" },
  payment: { label: "Thanh toán", tone: "info", defaultDirection: "debit" },
  refund: { label: "Hoàn tiền", tone: "success", defaultDirection: "credit" },
  adjustment: {
    label: "Điều chỉnh",
    tone: "neutral",
    defaultDirection: "credit",
  },
  cod_payout: {
    label: "Nhận tiền COD",
    tone: "success",
    defaultDirection: "credit",
  },
};

export const WALLET_TX_TYPE_OPTIONS = Object.entries(WALLET_TX_TYPE_META).map(
  ([value, meta]) => ({
    value,
    label: meta.label,
  }),
);

export const WALLET_TX_STATUS_META = {
  pending: { label: "Đang xử lý", tone: "warning" },
  success: { label: "Thành công", tone: "success" },
  failed: { label: "Thất bại", tone: "danger" },
};

export const WALLET_TX_STATUS_OPTIONS = Object.entries(
  WALLET_TX_STATUS_META,
).map(([value, meta]) => ({
  value,
  label: meta.label,
}));

export const COD_SETTLEMENT_STATUS_META = {
  draft: { label: "Bản nháp", tone: "neutral" },
  confirmed: { label: "Đã xác nhận", tone: "info" },
  completed: { label: "Đã tất toán", tone: "success" },
  cancelled: { label: "Đã hủy", tone: "danger" },
};

export const COD_SETTLEMENT_STATUS_OPTIONS = Object.entries(
  COD_SETTLEMENT_STATUS_META,
).map(([value, meta]) => ({
  value,
  label: meta.label,
}));

export const COD_PAYOUT_METHOD_LABELS = {
  wallet: "Cộng vào ví Movra",
  bank_transfer: "Chuyển khoản ngân hàng",
};

export const COD_PAYOUT_METHOD_OPTIONS = Object.entries(
  COD_PAYOUT_METHOD_LABELS,
).map(([value, label]) => ({
  value,
  label,
}));
