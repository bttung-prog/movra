import Joi from "joi";

import { PAYMENT_METHODS } from "../../constants/payment/paymentMethods.js";
import { WALLET_TRANSACTION_TYPES } from "../../constants/wallet/walletTransactionTypes.js";
import { WALLET_TRANSACTION_STATUSES } from "../../constants/wallet/walletTransactionStatuses.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const moneyAmount = () =>
  Joi.number().integer().min(1).max(Number.MAX_SAFE_INTEGER).messages({
    "number.integer": "Số tiền phải là số nguyên",
    "number.min": "Số tiền phải lớn hơn 0",
    "number.max": "Số tiền vượt quá giới hạn cho phép",
  });

const topUpSchema = Joi.object({
  amount: moneyAmount().required().messages({
    "any.required": "Số tiền nạp là bắt buộc",
    "number.min": "Số tiền nạp phải lớn hơn 0",
  }),
  paymentMethod: Joi.string()
    .valid(PAYMENT_METHODS.BANK, PAYMENT_METHODS.E_WALLET)
    .default(PAYMENT_METHODS.BANK),
  transactionReference: Joi.string().trim().min(1).required().messages({
    "any.required": "Mã tham chiếu giao dịch là bắt buộc",
    "string.empty": "Mã tham chiếu giao dịch không được để trống",
    "string.min": "Mã tham chiếu giao dịch không được để trống",
  }),
  proofUrl: Joi.string().trim().uri().allow("").optional(),
  notes: Joi.string().trim().allow("").optional(),
});

const adjustmentSchema = Joi.object({
  customerId: objectId.required(),
  amount: moneyAmount().required(),
  direction: Joi.string().valid("credit", "debit").required().messages({
    "any.required": "Loại điều chỉnh là bắt buộc",
    "any.only": "Loại điều chỉnh phải là 'credit' hoặc 'debit'",
  }),
  reason: Joi.string().trim().min(1).max(500).required().messages({
    "any.required": "Lý do điều chỉnh là bắt buộc",
    "string.empty": "Lý do điều chỉnh không được để trống",
    "string.max": "Lý do điều chỉnh không được vượt quá 500 ký tự",
  }),
});

const queryWalletTransactionSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  type: Joi.string()
    .valid(...Object.values(WALLET_TRANSACTION_TYPES))
    .optional(),
  status: Joi.string()
    .valid(...Object.values(WALLET_TRANSACTION_STATUSES))
    .optional(),
  customerId: objectId.optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional(),
});

const paramIdSchema = Joi.object({
  id: objectId.required(),
});

const paramCodeSchema = Joi.object({
  code: Joi.string().trim().required().messages({
    "any.required": "Mã giao dịch là bắt buộc",
    "string.empty": "Mã giao dịch không được để trống",
  }),
});

export default {
  topUpSchema,
  adjustmentSchema,
  queryWalletTransactionSchema,
  paramIdSchema,
  paramCodeSchema,
};
