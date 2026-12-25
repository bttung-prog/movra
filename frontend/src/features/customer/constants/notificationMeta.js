import {
  Banknote,
  Bell,
  CreditCard,
  FileText,
  MessageSquare,
  Package,
  ShieldCheck,
  Truck,
} from "lucide-react";

import {
  CUSTOMER_ROUTES,
  buildCustomerInvoiceDetailPath,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";

export const NOTIFICATION_TYPE_META = {
  ORDER_UPDATE: {
    label: "Vận đơn",
    tone: "info",
    icon: Package,
  },
  TRIP_UPDATE: {
    label: "Chuyến giao",
    tone: "info",
    icon: Truck,
  },
  INVOICE: {
    label: "Hóa đơn",
    tone: "warning",
    icon: FileText,
  },
  PAYMENT: {
    label: "Thanh toán",
    tone: "success",
    icon: CreditCard,
  },
  COD: {
    label: "Đối soát COD",
    tone: "success",
    icon: Banknote,
  },
  FEEDBACK: {
    label: "Đánh giá",
    tone: "info",
    icon: MessageSquare,
  },
  FEEDBACK_REQUEST: {
    label: "Mời đánh giá",
    tone: "warning",
    icon: MessageSquare,
  },
  ACCOUNT: {
    label: "Tài khoản",
    tone: "neutral",
    icon: ShieldCheck,
  },
  SYSTEM: {
    label: "Hệ thống",
    tone: "neutral",
    icon: Bell,
  },
};

export const NOTIFICATION_READ_FILTER_OPTIONS = [
  { value: "", label: "Tất cả" },
  { value: "false", label: "Chưa đọc" },
  { value: "true", label: "Đã đọc" },
];

export const resolveNotificationTarget = (notification) => {
  const data = notification?.data || {};
  const type = notification?.type;

  if (type === "INVOICE") {
    return data.invoiceId
      ? {
          to: buildCustomerInvoiceDetailPath(data.invoiceId),
          label: "Xem hóa đơn",
        }
      : { to: CUSTOMER_ROUTES.INVOICES, label: "Xem danh sách hóa đơn" };
  }

  if (type === "PAYMENT") {
    if (data.walletTransactionId) {
      return { to: CUSTOMER_ROUTES.WALLET, label: "Xem ví doanh nghiệp" };
    }
    if (data.invoiceId) {
      return {
        to: buildCustomerInvoiceDetailPath(data.invoiceId),
        label: "Xem hóa đơn",
      };
    }
    return { to: CUSTOMER_ROUTES.PAYMENTS, label: "Xem lịch sử thanh toán" };
  }

  if (type === "COD") {
    return { to: CUSTOMER_ROUTES.COD_SETTLEMENTS, label: "Xem đối soát COD" };
  }

  if (type === "FEEDBACK_REQUEST") {
    return data.orderId
      ? {
          to: buildCustomerOrderDetailPath(data.orderId),
          label: "Đánh giá đơn hàng",
        }
      : { to: CUSTOMER_ROUTES.ORDERS, label: "Xem đơn hàng" };
  }

  if (type === "FEEDBACK") {
    return data.orderId
      ? {
          to: buildCustomerOrderDetailPath(data.orderId),
          label: "Xem chi tiết đơn",
        }
      : { to: CUSTOMER_ROUTES.FEEDBACKS, label: "Xem đánh giá" };
  }

  if (type === "ACCOUNT") {
    return { to: CUSTOMER_ROUTES.PROFILE, label: "Xem hồ sơ tài khoản" };
  }

  if (data.orderId) {
    return {
      to: buildCustomerOrderDetailPath(data.orderId),
      label: "Xem chi tiết đơn",
    };
  }

  if (data.invoiceId) {
    return {
      to: buildCustomerInvoiceDetailPath(data.invoiceId),
      label: "Xem hóa đơn",
    };
  }

  return null;
};
