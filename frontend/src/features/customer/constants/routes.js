import { ROUTES } from "@/constants/routes";

export const CUSTOMER_ROUTE_SEGMENTS = {
  ORDERS: "don-hang",
  ORDER_CREATE: "don-hang/tao-moi",
  ORDER_DETAIL: "don-hang/:orderId",
  TRACKING: "tra-cuu",
  PRICING: "uoc-tinh-cuoc",
  ADDRESSES: "so-dia-chi",
  INVOICES: "hoa-don",
  INVOICE_DETAIL: "hoa-don/:invoiceId",
  PAYMENTS: "thanh-toan",
  WALLET: "vi-doanh-nghiep",
  COD_SETTLEMENTS: "doi-soat-cod",
  FEEDBACKS: "danh-gia",
  NOTIFICATIONS: "thong-bao",
  PROFILE: "ho-so",
};

const withCustomerBase = (segment) => `${ROUTES.CUSTOMER}/${segment}`;

export const CUSTOMER_ROUTES = {
  ROOT: ROUTES.CUSTOMER,
  ORDERS: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.ORDERS),
  ORDER_CREATE: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.ORDER_CREATE),
  ORDER_DETAIL: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.ORDER_DETAIL),
  TRACKING: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.TRACKING),
  PRICING: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.PRICING),
  ADDRESSES: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.ADDRESSES),
  INVOICES: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.INVOICES),
  INVOICE_DETAIL: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.INVOICE_DETAIL),
  PAYMENTS: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.PAYMENTS),
  WALLET: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.WALLET),
  COD_SETTLEMENTS: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.COD_SETTLEMENTS),
  FEEDBACKS: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.FEEDBACKS),
  NOTIFICATIONS: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.NOTIFICATIONS),
  PROFILE: withCustomerBase(CUSTOMER_ROUTE_SEGMENTS.PROFILE),
};

export const buildCustomerOrderDetailPath = (orderId) =>
  `${CUSTOMER_ROUTES.ORDERS}/${orderId}`;

export const buildCustomerInvoiceDetailPath = (invoiceId) =>
  `${CUSTOMER_ROUTES.INVOICES}/${invoiceId}`;
