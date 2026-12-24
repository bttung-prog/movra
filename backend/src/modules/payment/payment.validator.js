import Joi from "joi";

import { PAYMENT_STATUSES } from "../../constants/payment/paymentStatuses.js";
import {
  PAYMENT_METHODS,
  PAYER_TYPES,
} from "../../constants/payment/paymentMethods.js";
import { PAYMENT_PURPOSES } from "../../constants/payment/paymentPurposes.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const paymentStatusEnum = Object.values(PAYMENT_STATUSES);
const paymentMethodEnum = Object.values(PAYMENT_METHODS);
const payerTypeEnum = Object.values(PAYER_TYPES);
const paymentPurposeEnum = Object.values(PAYMENT_PURPOSES);
const moneyAmount = () =>
  Joi.number().integer().min(0).max(Number.MAX_SAFE_INTEGER).messages({
    "number.integer": "Số tiền phải là số nguyên",
    "number.min": "Số tiền không được âm",
    "number.max": "Số tiền vượt quá giới hạn cho phép",
  });

const createPaymentSchema = Joi.object({
  invoiceId: objectId.optional(),
  orderId: objectId.optional(),
  payerType: Joi.string()
    .valid(...payerTypeEnum)
    .default(PAYER_TYPES.CUSTOMER),
  paymentAmount: moneyAmount().positive().required().messages({
    "any.required": "Số tiền thanh toán là bắt buộc",
    "number.positive": "Số tiền thanh toán phải lớn hơn 0",
  }),
  paymentMethod: Joi.string()
    .valid(...paymentMethodEnum)
    .required()
    .messages({
      "any.required": "Phương thức thanh toán là bắt buộc",
      "any.only": `Phương thức thanh toán phải là một trong các giá trị: ${paymentMethodEnum.join(", ")}`,
    }),
  transactionReference: Joi.string().trim().allow("").optional(),
  proofUrl: Joi.string().trim().uri().allow("").optional(),
  notes: Joi.string().trim().allow("").optional(),
  isImmediateVerify: Joi.boolean().optional(),
})
  .or("invoiceId", "orderId")
  .with("orderId", "invoiceId")
  .messages({
    "object.missing": "Phải cung cấp mã hóa đơn hoặc mã đơn hàng",
    "object.with": "Mã đơn hàng phải đi kèm với mã hóa đơn",
  });

const driverRemitSchema = Joi.object({
  tripId: objectId.optional(),
  orderIds: Joi.array().items(objectId).min(1).required().messages({
    "any.required": "Danh sách mã đơn hàng là bắt buộc",
    "array.min": "Phải có ít nhất một mã đơn hàng",
  }),
  paymentAmount: moneyAmount().positive().required().messages({
    "any.required": "Số tiền nộp là bắt buộc",
    "number.positive": "Số tiền nộp phải lớn hơn 0",
  }),
  paymentMethod: Joi.string().valid("cash", "bank").required().messages({
    "any.required": "Phương thức thanh toán là bắt buộc",
    "any.only": "Phương thức thanh toán phải là 'cash' hoặc 'bank'",
  }),
  transactionReference: Joi.string().trim().allow("").optional(),
  proofUrl: Joi.string().trim().uri().allow("").optional(),
  notes: Joi.string().trim().allow("").optional(),
});

const verifyPaymentSchema = Joi.object({
  status: Joi.string().valid("completed", "failed").required().messages({
    "any.required": "Trạng thái duyệt là bắt buộc",
    "any.only": "Trạng thái duyệt phải là 'completed' hoặc 'failed'",
  }),
  notes: Joi.string().trim().allow("").optional(),
});

const refundPaymentSchema = Joi.object({
  reason: Joi.string().trim().required().messages({
    "any.required": "Lý do hoàn tiền là bắt buộc",
    "string.empty": "Lý do hoàn tiền không được để trống",
  }),
  refundAmount: moneyAmount().positive().optional(),
});

const queryPaymentSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().trim().allow("").optional(),
  paymentStatus: Joi.string()
    .valid(...paymentStatusEnum)
    .optional(),
  paymentMethod: Joi.string()
    .valid(...paymentMethodEnum)
    .optional(),
  payerType: Joi.string()
    .valid(...payerTypeEnum)
    .optional(),
  purpose: Joi.string()
    .valid(...paymentPurposeEnum)
    .optional(),
  invoiceId: objectId.optional(),
  orderId: objectId.optional(),
  tripId: objectId.optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date()
    .iso()
    .when("startDate", {
      is: Joi.date().required(),
      then: Joi.date().min(Joi.ref("startDate")),
    })
    .optional(),
});

const paramPaymentIdSchema = Joi.object({
  paymentId: objectId.required(),
});

const paramPaymentCodeSchema = Joi.object({
  paymentCode: Joi.string().trim().required().messages({
    "any.required": "Mã thanh toán là bắt buộc",
    "string.empty": "Mã thanh toán không được để trống",
  }),
});

const statsQuerySchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date()
    .iso()
    .when("startDate", {
      is: Joi.date().required(),
      then: Joi.date().min(Joi.ref("startDate")),
    })
    .optional(),
});

export default {
  createPaymentSchema,
  driverRemitSchema,
  verifyPaymentSchema,
  refundPaymentSchema,
  queryPaymentSchema,
  statsQuerySchema,
  paramPaymentIdSchema,
  paramPaymentCodeSchema,
};
