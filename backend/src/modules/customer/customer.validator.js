import Joi from "joi";

import { PAYMENT_TERMS } from "../../constants/payment/paymentTerms.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const phonePattern = /^[0-9]{10,11}$/;
const taxCodePattern = /^[0-9]{10}(-[0-9]{3})?$/;

const companyProfileFields = {
  companyName: Joi.string().trim().min(2).max(200).messages({
    "string.min": "Tên công ty phải có ít nhất 2 ký tự",
    "string.max": "Tên công ty không được vượt quá 200 ký tự",
    "string.empty": "Tên công ty không được để trống",
  }),
  taxCode: Joi.string().trim().pattern(taxCodePattern).messages({
    "string.pattern.base":
      "Mã số thuế phải gồm 10 chữ số, có thể kèm hậu tố chi nhánh 3 chữ số (ví dụ: 0312345678-001)",
  }),
  companyAddress: Joi.string().trim().max(500).messages({
    "string.max": "Địa chỉ công ty không được vượt quá 500 ký tự",
  }),
  contactPerson: Joi.string().trim().max(100).messages({
    "string.max": "Tên người liên hệ không được vượt quá 100 ký tự",
  }),
  contactPhone: Joi.string().trim().pattern(phonePattern).messages({
    "string.pattern.base": "Số điện thoại liên hệ phải có từ 10 đến 11 chữ số",
  }),
};

const getAllSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().trim().allow("").optional(),
});

const getByIdSchema = Joi.object({
  customerId: objectId.required(),
});

const adminUpdateSchema = Joi.object({
  ...companyProfileFields,
  creditLimit: Joi.number()
    .integer()
    .min(0)
    .max(Number.MAX_SAFE_INTEGER)
    .messages({
      "number.integer": "Hạn mức công nợ phải là số nguyên",
      "number.min": "Hạn mức công nợ không được âm",
      "number.max": "Hạn mức công nợ vượt quá giới hạn cho phép",
    }),
  defaultPaymentTerms: Joi.string()
    .valid(...Object.values(PAYMENT_TERMS))
    .messages({
      "any.only": `Điều khoản thanh toán mặc định phải là một trong các giá trị: ${Object.values(PAYMENT_TERMS).join(", ")}`,
    }),
  contractDiscountRate: Joi.number().min(0).max(100).messages({
    "number.min": "Tỷ lệ chiết khấu hợp đồng không được âm",
    "number.max": "Tỷ lệ chiết khấu hợp đồng không được vượt quá 100",
  }),
  creditNote: Joi.string().trim().max(500).allow("").messages({
    "string.max": "Ghi chú công nợ không được vượt quá 500 ký tự",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const updateMyProfileSchema = Joi.object({
  ...companyProfileFields,
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const creditHistoryQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export default {
  getAllSchema,
  getByIdSchema,
  adminUpdateSchema,
  updateMyProfileSchema,
  creditHistoryQuerySchema,
};
