import Joi from "joi";

import { TRIP_TYPES } from "../../constants/trip/tripTypes.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const tripIdParamSchema = Joi.object({
  tripId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
  }),
});

const tripCodeParamSchema = Joi.object({
  tripCode: Joi.string().trim().required().messages({
    "any.required": "Mã code chuyến đi là bắt buộc",
    "string.empty": "Mã code chuyến đi không được để trống",
  }),
});

const expenseIdParamSchema = Joi.object({
  expenseId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã chi phí là bắt buộc",
    "string.pattern.base": "Mã chi phí không hợp lệ",
  }),
});

const createTripSchema = Joi.object({
  warehouseId: Joi.string().pattern(objectIdPattern).optional().messages({
    "string.pattern.base": "Mã kho không hợp lệ",
  }),

  routeId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã tuyến đường là bắt buộc",
    "string.pattern.base": "Mã tuyến đường không hợp lệ",
  }),

  plannedStart: Joi.date().iso().required().messages({
    "any.required": "Thời gian khởi hành dự kiến là bắt buộc",
    "date.base": "Thời gian khởi hành dự kiến phải là ngày giờ hợp lệ",
    "date.format": "Thời gian khởi hành dự kiến phải đúng định dạng ISO 8601",
  }),

  plannedEnd: Joi.date()
    .iso()
    .greater(Joi.ref("plannedStart"))
    .required()
    .messages({
      "any.required": "Thời gian kết thúc dự kiến là bắt buộc",
      "date.base": "Thời gian kết thúc dự kiến phải là ngày giờ hợp lệ",
      "date.format": "Thời gian kết thúc dự kiến phải đúng định dạng ISO 8601",
      "date.greater":
        "Thời gian kết thúc dự kiến phải sau thời gian khởi hành dự kiến",
    }),

  type: Joi.string()
    .valid(...Object.values(TRIP_TYPES))
    .default(TRIP_TYPES.DELIVERY)
    .messages({
      "any.only": `Loại chuyến đi phải là một trong các giá trị: ${Object.values(TRIP_TYPES).join(", ")}`,
    }),
});

const updateTripSchema = Joi.object({
  vehicleId: Joi.forbidden().messages({
    "any.unknown": "Vui lòng sử dụng API điều phối lại để thay đổi phương tiện",
  }),

  driverId: Joi.forbidden().messages({
    "any.unknown": "Vui lòng sử dụng API điều phối lại để thay đổi tài xế",
  }),

  routeId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã tuyến đường không hợp lệ",
  }),

  plannedStart: Joi.date().iso().messages({
    "date.base": "Thời gian khởi hành dự kiến phải là ngày giờ hợp lệ",
    "date.format": "Thời gian khởi hành dự kiến phải đúng định dạng ISO 8601",
  }),

  plannedEnd: Joi.date()
    .iso()
    .when("plannedStart", {
      is: Joi.date().required(),
      then: Joi.date().greater(Joi.ref("plannedStart")),
    })
    .messages({
      "date.base": "Thời gian kết thúc dự kiến phải là ngày giờ hợp lệ",
      "date.format": "Thời gian kết thúc dự kiến phải đúng định dạng ISO 8601",
      "date.greater":
        "Thời gian kết thúc dự kiến phải sau thời gian khởi hành dự kiến",
    }),

  actualStart: Joi.date().iso().allow(null).messages({
    "date.base": "Thời gian khởi hành thực tế phải là ngày giờ hợp lệ",
  }),

  actualEnd: Joi.date().iso().allow(null).messages({
    "date.base": "Thời gian kết thúc thực tế phải là ngày giờ hợp lệ",
  }),

  totalDistance: Joi.number().positive().allow(null).messages({
    "number.base": "Tổng quãng đường phải là số",
    "number.positive": "Tổng quãng đường phải lớn hơn 0",
  }),

  type: Joi.string()
    .valid(...Object.values(TRIP_TYPES))
    .messages({
      "any.only": `Loại chuyến đi phải là một trong các giá trị: ${Object.values(TRIP_TYPES).join(", ")}`,
    }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const queryTripSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).messages({
    "number.base": "Số trang phải là số",
    "number.integer": "Số trang phải là số nguyên",
    "number.min": "Số trang phải lớn hơn hoặc bằng 1",
  }),

  limit: Joi.number().integer().min(1).max(100).default(10).messages({
    "number.base": "Giới hạn hiển thị phải là số",
    "number.integer": "Giới hạn hiển thị phải là số nguyên",
    "number.min": "Giới hạn hiển thị phải lớn hơn hoặc bằng 1",
    "number.max": "Giới hạn hiển thị không được vượt quá 100",
  }),

  status: Joi.string()
    .valid(
      "pending_assignment",
      "planned",
      "in_progress",
      "completed",
      "cancelled",
    )
    .optional(),

  type: Joi.string()
    .valid(...Object.values(TRIP_TYPES))
    .optional(),

  warehouseId: Joi.string().pattern(objectIdPattern).optional(),
  vehicleId: Joi.string().pattern(objectIdPattern).optional(),
  driverId: Joi.string().pattern(objectIdPattern).optional(),
  routeId: Joi.string().pattern(objectIdPattern).optional(),
  tripCode: Joi.string().trim().optional(),
});

const assignFleetSchema = Joi.object({
  driverId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã tài xế là bắt buộc",
    "string.pattern.base": "Mã tài xế không hợp lệ",
  }),

  vehicleId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã phương tiện là bắt buộc",
    "string.pattern.base": "Mã phương tiện không hợp lệ",
  }),

  reason: Joi.string().trim().allow("", null).optional(),
});

const reassignSchema = Joi.object({
  newDriverId: Joi.string().pattern(objectIdPattern).optional().messages({
    "string.pattern.base": "Mã tài xế mới không hợp lệ",
  }),

  newVehicleId: Joi.string().pattern(objectIdPattern).optional().messages({
    "string.pattern.base": "Mã phương tiện mới không hợp lệ",
  }),

  reason: Joi.string().trim().required().messages({
    "any.required": "Lý do điều phối lại là bắt buộc",
    "string.empty": "Lý do điều phối lại không được để trống",
  }),
})
  .or("newDriverId", "newVehicleId")
  .messages({
    "object.missing":
      "Phải cung cấp ít nhất mã tài xế mới hoặc mã phương tiện mới",
  });

const createTrackingLogSchema = Joi.object({
  status: Joi.string()
    .valid(
      "departed",
      "in_progress",
      "arrived_destination",
      "completed",
      "cancelled",
      "incident",
    )
    .required()
    .messages({
      "any.required": "Trạng thái theo dõi là bắt buộc",
      "any.only":
        "Trạng thái theo dõi phải là một trong các giá trị: departed, in_progress, arrived_destination, completed, cancelled, incident",
    }),

  latitude: Joi.number().min(-90).max(90).required().messages({
    "any.required": "Vĩ độ là bắt buộc",
    "number.base": "Vĩ độ phải là số",
    "number.min": "Vĩ độ phải nằm trong khoảng từ -90 đến 90",
    "number.max": "Vĩ độ phải nằm trong khoảng từ -90 đến 90",
  }),

  longitude: Joi.number().min(-180).max(180).required().messages({
    "any.required": "Kinh độ là bắt buộc",
    "number.base": "Kinh độ phải là số",
    "number.min": "Kinh độ phải nằm trong khoảng từ -180 đến 180",
    "number.max": "Kinh độ phải nằm trong khoảng từ -180 đến 180",
  }),

  address: Joi.string().trim().allow("", null).optional(),
  speed: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Tốc độ phải là số",
    "number.min": "Tốc độ không được âm",
  }),

  notes: Joi.string().trim().allow("", null).optional(),
  odometerReading: Joi.number().min(0).allow(null).optional().messages({
    "number.base": "Số công-tơ-mét phải là số",
    "number.min": "Số công-tơ-mét không được âm",
  }),
});

const createExpenseSchema = Joi.object({
  expenseType: Joi.string()
    .valid("fuel", "toll", "parking", "repair", "other")
    .required()
    .messages({
      "any.required": "Loại chi phí là bắt buộc",
      "any.only":
        "Loại chi phí phải là một trong các giá trị: fuel, toll, parking, repair, other",
    }),

  expenseAmount: Joi.number().positive().required().messages({
    "any.required": "Số tiền chi phí là bắt buộc",
    "number.base": "Số tiền chi phí phải là số",
    "number.positive": "Số tiền chi phí phải lớn hơn 0",
  }),

  expenseDate: Joi.date().iso().default(Date.now).messages({
    "date.base": "Ngày chi phí phải là ngày hợp lệ",
    "date.format": "Ngày chi phí phải đúng định dạng ISO 8601",
  }),

  note: Joi.string().trim().allow("", null).optional(),
  receiptUrl: Joi.string().trim().uri().allow("", null).optional().messages({
    "string.uri": "Đường dẫn hóa đơn phải là URL hợp lệ",
  }),
});

const updateExpenseSchema = Joi.object({
  expenseType: Joi.string()
    .valid("fuel", "toll", "parking", "repair", "other")
    .messages({
      "any.only":
        "Loại chi phí phải là một trong các giá trị: fuel, toll, parking, repair, other",
    }),

  expenseAmount: Joi.number().positive().messages({
    "number.base": "Số tiền chi phí phải là số",
    "number.positive": "Số tiền chi phí phải lớn hơn 0",
  }),

  expenseDate: Joi.date().iso().messages({
    "date.base": "Ngày chi phí phải là ngày hợp lệ",
    "date.format": "Ngày chi phí phải đúng định dạng ISO 8601",
  }),

  note: Joi.string().trim().allow("", null).optional(),
  receiptUrl: Joi.string().trim().uri().allow("", null).optional().messages({
    "string.uri": "Đường dẫn hóa đơn phải là URL hợp lệ",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const paginationQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export default {
  tripIdParamSchema,
  tripCodeParamSchema,
  expenseIdParamSchema,

  createTripSchema,
  updateTripSchema,
  queryTripSchema,

  assignFleetSchema,
  reassignSchema,

  createTrackingLogSchema,

  createExpenseSchema,
  updateExpenseSchema,

  paginationQuerySchema,
};
