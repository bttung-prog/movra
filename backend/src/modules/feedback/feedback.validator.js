import Joi from "joi";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const createFeedbackSchema = Joi.object({
  orderId: objectId.required().messages({
    "any.required": "Mã đơn hàng là bắt buộc",
  }),
  rating: Joi.number().integer().min(1).max(5).required().messages({
    "any.required": "Điểm đánh giá là bắt buộc",
    "number.min": "Điểm đánh giá phải từ 1 sao trở lên",
    "number.max": "Điểm đánh giá không được vượt quá 5 sao",
  }),
  tags: Joi.array().items(Joi.string().trim()).optional(),
  comment: Joi.string().trim().allow("").optional(),
});

const driverResponseSchema = Joi.object({
  driverResponse: Joi.string().trim().required().messages({
    "any.required": "Phản hồi của tài xế là bắt buộc",
    "string.empty": "Phản hồi của tài xế không được để trống",
  }),
});

const queryFeedbackSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  driverId: objectId.optional(),
  customerId: objectId.optional(),
  rating: Joi.number().integer().min(1).max(5).optional(),
  status: Joi.string().valid("visible", "hidden").optional(),
});

const paramIdSchema = Joi.object({
  id: objectId.required(),
});

const paramOrderIdSchema = Joi.object({
  orderId: objectId.required(),
});

export default {
  createFeedbackSchema,
  driverResponseSchema,
  queryFeedbackSchema,
  paramIdSchema,
  paramOrderIdSchema,
};
