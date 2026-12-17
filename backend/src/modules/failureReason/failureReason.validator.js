import Joi from "joi";

import { FAILURE_REASON_TYPES } from "../../constants/failureReason/failureReasonTypes.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const failureReasonTypeEnum = Object.values(FAILURE_REASON_TYPES);

const createFailureReasonSchema = Joi.object({
  orderId: objectId.required().messages({
    "any.required": "Mã đơn hàng là bắt buộc",
  }),

  tripId: objectId.required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
  }),

  failureReasonType: Joi.string()
    .valid(...failureReasonTypeEnum)
    .required()
    .messages({
      "any.only": `Loại lý do thất bại phải là một trong các giá trị: ${failureReasonTypeEnum.join(", ")}`,
      "any.required": "Loại lý do thất bại là bắt buộc",
    }),

  failureReasonDescription: Joi.string().trim().allow("").optional(),

  reportedBy: objectId.optional(),

  latitude: Joi.number().min(-90).max(90).optional().messages({
    "number.min": "Vĩ độ phải nằm trong khoảng từ -90 đến 90",
    "number.max": "Vĩ độ phải nằm trong khoảng từ -90 đến 90",
  }),

  longitude: Joi.number().min(-180).max(180).optional().messages({
    "number.min": "Kinh độ phải nằm trong khoảng từ -180 đến 180",
    "number.max": "Kinh độ phải nằm trong khoảng từ -180 đến 180",
  }),

  address: Joi.string().trim().allow("").optional(),
});

const getAllFailureReasonsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),

  limit: Joi.number().integer().min(1).max(100).default(20),

  failureReasonType: Joi.string()
    .valid(...failureReasonTypeEnum)
    .optional(),

  orderId: objectId.optional(),

  tripId: objectId.optional(),

  reportedBy: objectId.optional(),

  startDate: Joi.date().iso().optional(),

  endDate: Joi.date()
    .iso()
    .when("startDate", {
      is: Joi.date().required(),
      then: Joi.date().min(Joi.ref("startDate")),
    })
    .raw()
    .optional(),
});

const getByIdSchema = Joi.object({
  failureReasonId: objectId.required(),
});

const paramOrderIdSchema = Joi.object({
  orderId: objectId.required().messages({
    "any.required": "Mã đơn hàng là bắt buộc",
  }),
});

const paramTripIdSchema = Joi.object({
  tripId: objectId.required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
  }),
});

const queryPaginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const statsQuerySchema = Joi.object({
  failureReasonType: Joi.string()
    .valid(...failureReasonTypeEnum)
    .optional(),
  orderId: objectId.optional(),
  tripId: objectId.optional(),
  reportedBy: objectId.optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date()
    .iso()
    .when("startDate", {
      is: Joi.date().required(),
      then: Joi.date().min(Joi.ref("startDate")),
    })
    .raw()
    .optional(),
});

const updateFailureReasonSchema = Joi.object({
  failureReasonType: Joi.string()
    .valid(...failureReasonTypeEnum)
    .optional()
    .messages({
      "any.only": `Loại lý do thất bại phải là một trong các giá trị: ${failureReasonTypeEnum.join(", ")}`,
    }),
  failureReasonDescription: Joi.string().trim().allow("").optional(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  address: Joi.string().trim().allow("").optional(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

export default {
  createFailureReasonSchema,
  getAllFailureReasonsSchema,
  getByIdSchema,
  paramOrderIdSchema,
  paramTripIdSchema,
  queryPaginationSchema,
  statsQuerySchema,
  updateFailureReasonSchema,
};
