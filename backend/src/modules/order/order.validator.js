import Joi from "joi";

import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { PAYMENT_STATUSES } from "../../constants/payment/paymentStatuses.js";
import { SERVICE_TYPES } from "../../constants/pricing/serviceTypes.js";
import { SHIPPING_MODES } from "../../constants/pricing/shippingModes.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const phonePattern = /^[0-9]{10,11}$/;

const orderStatusEnum = Object.values(ORDER_STATUSES);
const orderTypeEnum = Object.values(SERVICE_TYPES);
const shippingModeEnum = Object.values(SHIPPING_MODES);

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

const createOrderSchema = Joi.object({
  customerId: objectId.optional(),

  senderName: Joi.string().trim().required().messages({
    "any.required": "Tên người gửi là bắt buộc",
    "string.empty": "Tên người gửi không được để trống",
  }),

  senderPhone: Joi.string().trim().pattern(phonePattern).required().messages({
    "any.required": "Số điện thoại người gửi là bắt buộc",
    "string.pattern.base":
      "Số điện thoại người gửi phải có từ 10 đến 11 chữ số",
  }),

  senderAddress: Joi.string().trim().required().messages({
    "any.required": "Địa chỉ người gửi là bắt buộc",
    "string.empty": "Địa chỉ người gửi không được để trống",
  }),

  pickupLocation: locationSchema.optional().messages({
    "any.required": "Tọa độ điểm lấy hàng là bắt buộc",
  }),

  recipientName: Joi.string().trim().required().messages({
    "any.required": "Tên người nhận là bắt buộc",
    "string.empty": "Tên người nhận không được để trống",
  }),

  recipientPhone: Joi.string()
    .trim()
    .pattern(phonePattern)
    .required()
    .messages({
      "any.required": "Số điện thoại người nhận là bắt buộc",
      "string.pattern.base":
        "Số điện thoại người nhận phải có từ 10 đến 11 chữ số",
    }),

  recipientAddress: Joi.string().trim().required().messages({
    "any.required": "Địa chỉ người nhận là bắt buộc",
    "string.empty": "Địa chỉ người nhận không được để trống",
  }),

  deliveryLocation: locationSchema.optional(),

  goodCategory: objectId.required().messages({
    "any.required": "Loại hàng hóa là bắt buộc",
  }),

  // kg
  weight: Joi.number().positive().required().messages({
    "any.required": "Khối lượng là bắt buộc",
    "number.positive": "Khối lượng phải lớn hơn 0",
  }),

  // cm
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

  quantity: Joi.number().integer().positive().required().messages({
    "any.required": "Số lượng là bắt buộc",
    "number.integer": "Số lượng phải là số nguyên",
    "number.positive": "Số lượng phải lớn hơn 0",
  }),

  codAmount: Joi.number().integer().min(0).default(0).messages({
    "number.min": "Tiền thu hộ COD không được âm",
    "number.integer": "Tiền thu hộ COD phải là số nguyên",
  }),

  routeId: objectId.optional(),

  warehouseId: objectId.optional(),

  type: Joi.string()
    .valid(...orderTypeEnum)
    .default(SERVICE_TYPES.STANDARD),

  shippingMode: Joi.string()
    .valid(...shippingModeEnum)
    .default(SHIPPING_MODES.CONSOLIDATED),

  notes: Joi.string().trim().allow("").optional(),

  createdBy: objectId.optional(),
});

const updateOrderSchema = Joi.object({
  senderName: Joi.string().trim().optional(),

  senderPhone: Joi.string().trim().pattern(phonePattern).optional().messages({
    "string.pattern.base":
      "Số điện thoại người gửi phải có từ 10 đến 11 chữ số",
  }),

  senderAddress: Joi.string().trim().optional(),

  recipientName: Joi.string().trim().optional(),

  recipientPhone: Joi.string()
    .trim()
    .pattern(phonePattern)
    .optional()
    .messages({
      "string.pattern.base":
        "Số điện thoại người nhận phải có từ 10 đến 11 chữ số",
    }),

  recipientAddress: Joi.string().trim().optional(),

  routeId: objectId.optional(),

  notes: Joi.string().trim().allow("").optional(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const paramOrderIdSchema = Joi.object({
  orderId: objectId.required().messages({
    "any.required": "Mã đơn hàng là bắt buộc",
  }),
});

const paramOrderCodeSchema = Joi.object({
  orderCode: Joi.string().trim().required().messages({
    "any.required": "Mã vận đơn là bắt buộc",
    "string.empty": "Mã vận đơn không được để trống",
  }),
});

const queryOrderSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().trim().allow("").optional(),
  status: Joi.string()
    .valid(...orderStatusEnum)
    .optional(),
  paymentStatus: Joi.string()
    .valid(...Object.values(PAYMENT_STATUSES))
    .optional(),
  customerId: objectId.optional(),
  tripId: objectId.optional(),
  routeId: objectId.optional(),
  warehouseId: objectId.optional(),
  destinationWarehouseId: objectId.optional(),
  warehouseScope: Joi.string().valid("origin", "destination", "all").optional(),
  goodCategory: objectId.optional(),
  type: Joi.string()
    .valid(...orderTypeEnum)
    .optional(),
  shippingMode: Joi.string()
    .valid(...shippingModeEnum)
    .optional(),
});

const createTrackingLogSchema = Joi.object({
  tripId: objectId.optional(),
  status: Joi.string()
    .valid(...orderStatusEnum)
    .required()
    .messages({
      "any.only": `Trạng thái phải là một trong các giá trị: ${orderStatusEnum.join(", ")}`,
      "any.required": "Trạng thái là bắt buộc",
    }),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  address: Joi.string().trim().allow("").optional(),
  notes: Joi.string().trim().allow("").optional(),
  changedBy: objectId.optional(),
});

const pickupConfirmationSchema = Joi.object({
  outcome: Joi.string().valid("picked_up", "failed").required().messages({
    "any.required": "Kết quả lấy hàng là bắt buộc",
    "any.only": "Kết quả lấy hàng phải là 'picked_up' hoặc 'failed'",
  }),
  notes: Joi.when("outcome", {
    is: "failed",
    then: Joi.string().trim().min(1).required().messages({
      "any.required": "Ghi chú là bắt buộc khi lấy hàng thất bại",
      "string.empty": "Ghi chú không được để trống khi lấy hàng thất bại",
      "string.min": "Ghi chú không được để trống khi lấy hàng thất bại",
    }),
    otherwise: Joi.string().trim().allow("").optional(),
  }),
});

const queryTrackingLogSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  sortOrder: Joi.string().valid("asc", "desc").default("desc"),
});

const paramTripIdSchema = Joi.object({
  tripId: objectId.required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
  }),
});

const markAsDeliveredSchema = Joi.object({
  tripId: objectId.optional(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  address: Joi.string().trim().allow("").optional(),
  notes: Joi.string().trim().allow("").optional(),
  recipientReceivedName: Joi.string().trim().allow("").optional(),
  codCollectedAmount: Joi.number().integer().min(0).optional(),
});

const cancelOrderSchema = Joi.object({
  reason: Joi.string().trim().allow("").optional(),
});

const assignOrdersSchema = Joi.object({
  tripId: objectId.required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
  }),
  orderIds: Joi.array().items(objectId).min(1).required().messages({
    "any.required": "Danh sách mã đơn hàng là bắt buộc",
    "array.min": "Phải có ít nhất một mã đơn hàng",
  }),
});

const unassignOrdersSchema = Joi.object({
  orderIds: Joi.array().items(objectId).min(1).required().messages({
    "any.required": "Danh sách mã đơn hàng là bắt buộc",
    "array.min": "Phải có ít nhất một mã đơn hàng",
  }),
});

const statsQuerySchema = Joi.object({
  customerId: objectId.optional(),
  tripId: objectId.optional(),
  routeId: objectId.optional(),
  warehouseId: objectId.optional(),
  destinationWarehouseId: objectId.optional(),
  warehouseScope: Joi.string().valid("origin", "destination", "all").optional(),
  goodCategory: objectId.optional(),
  type: Joi.string()
    .valid(...orderTypeEnum)
    .optional(),
  shippingMode: Joi.string()
    .valid(...shippingModeEnum)
    .optional(),
});

export default {
  createOrderSchema,
  updateOrderSchema,
  paramOrderIdSchema,
  paramOrderCodeSchema,
  paramTripIdSchema,
  queryOrderSchema,
  statsQuerySchema,
  createTrackingLogSchema,
  pickupConfirmationSchema,
  queryTrackingLogSchema,
  markAsDeliveredSchema,
  cancelOrderSchema,
  assignOrdersSchema,
  unassignOrdersSchema,
};
