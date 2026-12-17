import Joi from "joi";

import { INVOICE_STATUSES } from "../../constants/invoice/invoiceStatuses.js";
import { PAYMENT_TERMS } from "../../constants/payment/paymentTerms.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const moneyAmount = () =>
  Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).messages({
    "number.integer": "Số tiền phải là số nguyên",
    "number.min": "Số tiền không được âm",
    "number.max": "Số tiền vượt quá giới hạn cho phép",
  });

const invoiceItemSchema = Joi.object({
  description: Joi.string().trim().required().messages({
    "any.required": "Mô tả khoản phí là bắt buộc",
    "string.empty": "Mô tả khoản phí không được để trống",
  }),
  quantity: Joi.number()
    .integer()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .default(1),
  unitPrice: moneyAmount().required().messages({
    "any.required": "Đơn giá là bắt buộc",
  }),
  amount: moneyAmount().required().messages({
    "any.required": "Thành tiền là bắt buộc",
  }),
});

const createInvoiceSchema = Joi.object({
  orderIds: Joi.array().items(objectId).min(1).unique().optional(),
  billingPeriod: Joi.object({
    fromDate: Joi.date().iso().required(),
    toDate: Joi.date().iso().min(Joi.ref("fromDate")).required(),
  }).optional(),
  customerId: objectId.optional(),
  subTotal: moneyAmount().optional(),
  tax: moneyAmount().optional(),
  vatRate: Joi.number().min(0).max(100).optional(),
  discount: moneyAmount().default(0),
  dueDate: Joi.date().iso().optional(),
  paymentTerms: Joi.string()
    .valid(...Object.values(PAYMENT_TERMS))
    .default(PAYMENT_TERMS.IMMEDIATE),
  items: Joi.array().items(invoiceItemSchema).optional(),
  notes: Joi.string().trim().allow("").optional(),
})
  .or("orderIds", "customerId", "billingPeriod")
  .messages({
    "object.missing":
      "Phải cung cấp ít nhất một trong các thông tin: danh sách đơn hàng, khách hàng hoặc kỳ thanh toán",
  });

const updateInvoiceSchema = Joi.object({
  subTotal: moneyAmount().optional(),
  tax: moneyAmount().optional(),
  vatRate: Joi.number().min(0).max(100).optional(),
  discount: moneyAmount().optional(),
  dueDate: Joi.date().iso().optional(),
  paymentTerms: Joi.string()
    .valid(...Object.values(PAYMENT_TERMS))
    .optional(),
  items: Joi.array().items(invoiceItemSchema).optional(),
  notes: Joi.string().trim().allow("").optional(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const queryInvoiceSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().trim().max(100).allow("").optional(),
  status: Joi.string()
    .valid(...Object.values(INVOICE_STATUSES))
    .optional(),
  customerId: objectId.optional(),
  orderId: objectId.optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date()
    .iso()
    .when("startDate", {
      is: Joi.date().required(),
      then: Joi.date().min(Joi.ref("startDate")),
    })
    .optional(),
  isOverdue: Joi.boolean().optional(),
});

const paramInvoiceIdSchema = Joi.object({
  invoiceId: objectId.required(),
});

const paramInvoiceCodeSchema = Joi.object({
  invoiceCode: Joi.string().trim().required().messages({
    "any.required": "Mã hóa đơn là bắt buộc",
    "string.empty": "Mã hóa đơn không được để trống",
  }),
});

const statsQuerySchema = Joi.object({
  customerId: objectId.optional(),
});

const cancelInvoiceSchema = Joi.object({
  reason: Joi.string().trim().required().messages({
    "any.required": "Lý do hủy hóa đơn là bắt buộc",
    "string.empty": "Lý do hủy hóa đơn không được để trống",
  }),
});

export default {
  createInvoiceSchema,
  updateInvoiceSchema,
  queryInvoiceSchema,
  paramInvoiceIdSchema,
  paramInvoiceCodeSchema,
  statsQuerySchema,
  cancelInvoiceSchema,
};
