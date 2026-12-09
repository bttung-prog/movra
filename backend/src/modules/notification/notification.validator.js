import Joi from "joi";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const queryNotificationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  isRead: Joi.boolean().optional(),
});

const paramNotificationIdSchema = Joi.object({
  id: objectId.required().messages({
    "any.required": "Mã thông báo là bắt buộc",
  }),
});

export default {
  objectId,
  queryNotificationSchema,
  paramNotificationIdSchema,
  paramIdSchema: paramNotificationIdSchema,
};
