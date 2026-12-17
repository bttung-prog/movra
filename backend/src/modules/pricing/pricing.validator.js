import Joi from "joi";

import { SERVICE_TYPES } from "../../constants/pricing/serviceTypes.js";
import { SHIPPING_MODES } from "../../constants/pricing/shippingModes.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const serviceTypesEnum = Object.values(SERVICE_TYPES);

const locationSchema = Joi.object({
  latitude: Joi.number().min(-90).max(90).required().messages({
    "number.base": "Vĩ độ phải là số",
    "number.min": "Vĩ độ phải nằm trong khoảng từ -90 đến 90",
    "number.max": "Vĩ độ phải nằm trong khoảng từ -90 đến 90",
    "any.required": "Vĩ độ là bắt buộc",
  }),
  longitude: Joi.number().min(-180).max(180).required().messages({
    "number.base": "Kinh độ phải là số",
    "number.min": "Kinh độ phải nằm trong khoảng từ -180 đến 180",
    "number.max": "Kinh độ phải nằm trong khoảng từ -180 đến 180",
    "any.required": "Kinh độ là bắt buộc",
  }),
});

const calculateFeeSchema = Joi.object({
  serviceType: Joi.string()
    .valid(...serviceTypesEnum)
    .default(SERVICE_TYPES.STANDARD),
  shippingMode: Joi.string()
    .valid(...Object.values(SHIPPING_MODES))
    .default(SHIPPING_MODES.CONSOLIDATED),
  weight: Joi.number().positive().required().messages({
    "any.required": "Khối lượng là bắt buộc",
    "number.positive": "Khối lượng phải lớn hơn 0",
  }),
  // cm — required for volumetric weight
  length: Joi.number().positive().required().messages({
    "any.required": "Chiều dài là bắt buộc",
    "number.positive": "Chiều dài phải lớn hơn 0",
  }),
  width: Joi.number().positive().required().messages({
    "any.required": "Chiều rộng là bắt buộc",
    "number.positive": "Chiều rộng phải lớn hơn 0",
  }),
  height: Joi.number().positive().required().messages({
    "any.required": "Chiều cao là bắt buộc",
    "number.positive": "Chiều cao phải lớn hơn 0",
  }),
  quantity: Joi.number().integer().positive().default(1),
  distance: Joi.number().positive().optional().messages({
    "number.positive": "Khoảng cách phải lớn hơn 0",
  }),
  routeId: objectId.optional(),
  pickupLocation: locationSchema.optional(),
  deliveryLocation: locationSchema.optional(),
  goodsCategoryId: objectId.optional(),
  customerId: objectId.optional(),
})
  .or("distance", "routeId", "pickupLocation")
  .and("pickupLocation", "deliveryLocation")
  .messages({
    "object.missing":
      "Phải cung cấp khoảng cách, mã tuyến đường, hoặc cặp tọa độ điểm lấy và giao hàng",
    "object.and":
      "Phải cung cấp đồng thời cả tọa độ điểm lấy hàng và điểm giao hàng",
  });

const createShippingRateSchema = Joi.object({
  name: Joi.string().trim().required().messages({
    "any.required": "Tên biểu phí vận chuyển là bắt buộc",
    "string.empty": "Tên biểu phí vận chuyển không được để trống",
  }),
  serviceType: Joi.string()
    .valid(...serviceTypesEnum)
    .required()
    .messages({
      "any.required": "Loại dịch vụ là bắt buộc",
      "any.only": `Loại dịch vụ phải là một trong các giá trị: ${serviceTypesEnum.join(", ")}`,
    }),
  basePrice: Joi.number().min(0).required().messages({
    "any.required": "Giá cước cơ bản là bắt buộc",
    "number.min": "Giá cước cơ bản không được âm",
  }),
  baseWeight: Joi.number().min(0).optional(),
  extraWeightPrice: Joi.number().min(0).optional(),
  baseDistance: Joi.number().min(1).optional(),
  extraDistancePrice: Joi.number().min(0).optional(),
  categorySurcharges: Joi.array()
    .items(
      Joi.object({
        goodsCategoryId: objectId.required(),
        surchargePercentage: Joi.number().min(0).default(0),
        surchargeFixed: Joi.number().min(0).default(0),
      }),
    )
    .optional(),
  isActive: Joi.boolean().default(true),
  description: Joi.string().trim().allow("").optional(),
});

const updateShippingRateSchema = Joi.object({
  name: Joi.string().trim().optional(),
  serviceType: Joi.string()
    .valid(...serviceTypesEnum)
    .optional(),
  basePrice: Joi.number().min(0).optional(),
  baseWeight: Joi.number().min(0).optional(),
  extraWeightPrice: Joi.number().min(0).optional(),
  baseDistance: Joi.number().min(1).optional(),
  extraDistancePrice: Joi.number().min(0).optional(),
  categorySurcharges: Joi.array()
    .items(
      Joi.object({
        goodsCategoryId: objectId.required(),
        surchargePercentage: Joi.number().min(0).default(0),
        surchargeFixed: Joi.number().min(0).default(0),
      }),
    )
    .optional(),
  isActive: Joi.boolean().optional(),
  description: Joi.string().trim().allow("").optional(),
});

const queryRateSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  serviceType: Joi.string()
    .valid(...serviceTypesEnum)
    .optional(),
  isActive: Joi.boolean().optional(),
});

const paramIdSchema = Joi.object({
  id: objectId.required(),
});

export default {
  calculateFeeSchema,
  createShippingRateSchema,
  updateShippingRateSchema,
  queryRateSchema,
  paramIdSchema,
};
