import Joi from "joi";
import { SETTLEMENT_STATUSES } from "../../constants/codSettlement/settlementStatuses.js";
import { PAYOUT_METHODS } from "../../constants/codSettlement/payoutMethods.js";
import { COD_SETTLEMENT_MESSAGES } from "../../constants/messages.js";
import { toEndOfDay } from "../../utils/dateUtils.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": COD_SETTLEMENT_MESSAGES.INVALID_ID,
    "any.required": COD_SETTLEMENT_MESSAGES.ID_REQUIRED,
  });

const generateSettlementSchema = Joi.object({
  orderId: objectId.required().messages({
    "any.required": COD_SETTLEMENT_MESSAGES.ORDER_ID_REQUIRED,
  }),
  payoutMethod: Joi.string()
    .valid(...Object.values(PAYOUT_METHODS))
    .default(PAYOUT_METHODS.WALLET)
    .messages({
      "any.only": `Phương thức chi trả phải là một trong các giá trị: ${Object.values(PAYOUT_METHODS).join(", ")}`,
    }),
  bankDetails: Joi.when("payoutMethod", {
    is: PAYOUT_METHODS.BANK_TRANSFER,
    then: Joi.object({
      bankName: Joi.string().trim().max(100).required().messages({
        "any.required": "Tên ngân hàng là bắt buộc",
        "string.empty": "Tên ngân hàng không được để trống",
        "string.max": "Tên ngân hàng không được vượt quá 100 ký tự",
      }),
      accountNumber: Joi.string().trim().max(50).required().messages({
        "any.required": "Số tài khoản ngân hàng là bắt buộc",
        "string.empty": "Số tài khoản ngân hàng không được để trống",
        "string.max": "Số tài khoản ngân hàng không được vượt quá 50 ký tự",
      }),
      accountHolder: Joi.string().trim().max(100).required().messages({
        "any.required": "Tên chủ tài khoản là bắt buộc",
        "string.empty": "Tên chủ tài khoản không được để trống",
        "string.max": "Tên chủ tài khoản không được vượt quá 100 ký tự",
      }),
    })
      .required()
      .messages({
        "any.required":
          "Thông tin tài khoản ngân hàng là bắt buộc khi chọn chuyển khoản",
      }),
    otherwise: Joi.any().strip(),
  }),
  notes: Joi.string().trim().max(500).allow("").optional().messages({
    "string.max": "Ghi chú không được vượt quá 500 ký tự",
  }),
});

const completeSettlementSchema = Joi.object({
  notes: Joi.string().trim().max(500).allow("").optional(),
  bankTransferReference: Joi.string()
    .trim()
    .max(100)
    .allow("", null)
    .optional(),
});

const cancelSettlementSchema = Joi.object({
  reason: Joi.string().trim().max(500).required().messages({
    "any.required": COD_SETTLEMENT_MESSAGES.CANCEL_REASON_REQUIRED,
    "string.empty": COD_SETTLEMENT_MESSAGES.CANCEL_REASON_EMPTY,
  }),
});

const querySettlementSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().trim().max(100).allow("").optional(),
  customerId: objectId.optional(),
  status: Joi.string()
    .valid(...Object.values(SETTLEMENT_STATUSES))
    .optional(),
  payoutMethod: Joi.string()
    .valid(...Object.values(PAYOUT_METHODS))
    .optional(),
  startDate: Joi.date().iso().raw().optional(),
  endDate: Joi.date().iso().raw().optional(),
})
  .custom((value, helpers) => {
    if (value.startDate && value.endDate) {
      const start = new Date(value.startDate);
      const end = toEndOfDay(value.endDate);
      if (end && end.getTime() < start.getTime()) {
        return helpers.error("date.range");
      }
    }
    return value;
  })
  .messages({
    "date.range": "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu",
  });

const paramIdSchema = Joi.object({
  id: objectId.required(),
});

const paramCodeSchema = Joi.object({
  code: Joi.string().trim().required().messages({
    "any.required": COD_SETTLEMENT_MESSAGES.CODE_REQUIRED,
    "string.empty": COD_SETTLEMENT_MESSAGES.CODE_EMPTY,
  }),
});

export default {
  generateSettlementSchema,
  completeSettlementSchema,
  cancelSettlementSchema,
  querySettlementSchema,
  paramIdSchema,
  paramCodeSchema,
};
