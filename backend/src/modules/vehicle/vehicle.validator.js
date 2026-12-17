import Joi from "joi";

import { VEHICLE_STATUSES } from "../../constants/vehicle/vehicleStatuses.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const vehicleTypeIdParamSchema = Joi.object({
  vehicleTypeId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã loại phương tiện là bắt buộc",
    "string.pattern.base": "Mã loại phương tiện không hợp lệ",
  }),
});

const vehicleTypeNameParamSchema = Joi.object({
  vehicleTypeName: Joi.string().trim().required().messages({
    "any.required": "Tên loại phương tiện là bắt buộc",
    "string.empty": "Tên loại phương tiện không được để trống",
  }),
});

const vehicleIdParamSchema = Joi.object({
  vehicleId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã phương tiện là bắt buộc",
    "string.pattern.base": "Mã phương tiện không hợp lệ",
  }),
});

const plateNumberParamSchema = Joi.object({
  plateNumber: Joi.string().trim().required().messages({
    "any.required": "Biển số xe là bắt buộc",
    "string.empty": "Biển số xe không được để trống",
  }),
});

const createTypeSchema = Joi.object({
  name: Joi.string().trim().required().messages({
    "any.required": "Tên loại phương tiện là bắt buộc",
    "string.empty": "Tên loại phương tiện không được để trống",
  }),
  description: Joi.string().trim().required().messages({
    "any.required": "Mô tả loại phương tiện là bắt buộc",
    "string.empty": "Mô tả loại phương tiện không được để trống",
  }),
  maxWeight: Joi.number().positive().required().messages({
    "any.required": "Tải trọng tối đa là bắt buộc",
    "number.positive": "Tải trọng tối đa phải lớn hơn 0",
  }),
  maxVolume: Joi.number().positive().required().messages({
    "any.required": "Thể tích tối đa là bắt buộc",
    "number.positive": "Thể tích tối đa phải lớn hơn 0",
  }),
});

const updateTypeSchema = Joi.object({
  name: Joi.string().trim(),
  description: Joi.string().trim(),
  maxWeight: Joi.number().positive(),
  maxVolume: Joi.number().positive(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const createSchema = Joi.object({
  plateNumber: Joi.string().trim().required().messages({
    "any.required": "Biển số xe là bắt buộc",
    "string.empty": "Biển số xe không được để trống",
  }),
  vehicleTypeId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã loại phương tiện là bắt buộc",
    "string.pattern.base": "Mã loại phương tiện không hợp lệ",
  }),
  brand: Joi.string().trim().required().messages({
    "any.required": "Hãng xe là bắt buộc",
    "string.empty": "Hãng xe không được để trống",
  }),
  model: Joi.string().trim().required().messages({
    "any.required": "Dòng xe là bắt buộc",
    "string.empty": "Dòng xe không được để trống",
  }),
  yearManufactured: Joi.number()
    .integer()
    .min(1900)
    .max(new Date().getFullYear() + 1)
    .required()
    .messages({
      "any.required": "Năm sản xuất là bắt buộc",
      "number.integer": "Năm sản xuất phải là số nguyên",
      "number.min": "Năm sản xuất phải từ năm 1900 trở đi",
      "number.max": `Năm sản xuất không được lớn hơn ${new Date().getFullYear() + 1}`,
    }),
  capacityWeight: Joi.number().positive().required().messages({
    "any.required": "Tải trọng cho phép là bắt buộc",
    "number.positive": "Tải trọng cho phép phải lớn hơn 0",
  }),
  capacityVolume: Joi.number().positive().required().messages({
    "any.required": "Thể tích thùng xe là bắt buộc",
    "number.positive": "Thể tích thùng xe phải lớn hơn 0",
  }),
  registrationExpiryDate: Joi.date().iso().required().messages({
    "any.required": "Ngày hết hạn đăng kiểm là bắt buộc",
    "date.base": "Ngày hết hạn đăng kiểm không hợp lệ",
    "date.format": "Ngày hết hạn đăng kiểm phải đúng định dạng ISO 8601",
  }),
  insuranceExpiryDate: Joi.date().iso().required().messages({
    "any.required": "Ngày hết hạn bảo hiểm là bắt buộc",
    "date.base": "Ngày hết hạn bảo hiểm không hợp lệ",
    "date.format": "Ngày hết hạn bảo hiểm phải đúng định dạng ISO 8601",
  }),
});

const updateSchema = Joi.object({
  plateNumber: Joi.string().trim(),
  vehicleTypeId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã loại phương tiện không hợp lệ",
  }),
  brand: Joi.string().trim(),
  model: Joi.string().trim(),
  yearManufactured: Joi.number()
    .integer()
    .min(1900)
    .max(new Date().getFullYear() + 1),
  capacityWeight: Joi.number().positive(),
  capacityVolume: Joi.number().positive(),
  registrationExpiryDate: Joi.date().iso(),
  insuranceExpiryDate: Joi.date().iso(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const changeStatusSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(VEHICLE_STATUSES))
    .required()
    .messages({
      "any.required": "Trạng thái phương tiện là bắt buộc",
      "any.only":
        "Trạng thái phương tiện phải là một trong các giá trị: available, in_use, maintenance, retired",
    }),
});

const renewRegistrationSchema = Joi.object({
  newExpiryDate: Joi.date().iso().required().messages({
    "any.required": "Ngày hết hạn mới là bắt buộc",
    "date.base": "Ngày hết hạn mới không hợp lệ",
    "date.format": "Ngày hết hạn mới phải đúng định dạng ISO 8601",
  }),
});

const renewInsuranceSchema = Joi.object({
  newExpiryDate: Joi.date().iso().required().messages({
    "any.required": "Ngày hết hạn mới là bắt buộc",
    "date.base": "Ngày hết hạn mới không hợp lệ",
    "date.format": "Ngày hết hạn mới phải đúng định dạng ISO 8601",
  }),
});

const updateOdometerSchema = Joi.object({
  newOdo: Joi.number().min(0).required().messages({
    "any.required": "Số công-tơ-mét mới là bắt buộc",
    "number.base": "Số công-tơ-mét mới phải là số",
    "number.min": "Số công-tơ-mét mới không được âm",
  }),
});

const paginationQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string()
    .valid(...Object.values(VEHICLE_STATUSES))
    .optional(),
  vehicleTypeId: Joi.string().pattern(objectIdPattern).optional(),
});

// ==========================================
// VEHICLE USAGE LOG SCHEMAS
// ==========================================

const logIdParamSchema = Joi.object({
  logId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã nhật ký sử dụng xe là bắt buộc",
    "string.pattern.base": "Mã nhật ký sử dụng xe không hợp lệ",
  }),
});

const tripIdParamSchema = Joi.object({
  tripId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
  }),
});

const driverIdParamSchema = Joi.object({
  driverId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã tài xế là bắt buộc",
    "string.pattern.base": "Mã tài xế không hợp lệ",
  }),
});

const createUsageLogSchema = Joi.object({
  vehicleId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã phương tiện là bắt buộc",
    "string.pattern.base": "Mã phương tiện không hợp lệ",
  }),

  driverId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã tài xế là bắt buộc",
    "string.pattern.base": "Mã tài xế không hợp lệ",
  }),

  tripId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
  }),

  startOdo: Joi.number().min(0).required().messages({
    "any.required": "Số công-tơ-mét ban đầu là bắt buộc",
    "number.base": "Số công-tơ-mét ban đầu phải là số",
    "number.min": "Số công-tơ-mét ban đầu không được âm",
  }),

  startTime: Joi.date().iso().default(Date.now).messages({
    "date.base": "Thời gian bắt đầu phải là ngày giờ hợp lệ",
    "date.format": "Thời gian bắt đầu phải đúng định dạng ISO 8601",
  }),

  notes: Joi.string().trim().allow("", null).optional(),
});

const checkOutUsageLogSchema = Joi.object({
  endOdo: Joi.number().min(0).required().messages({
    "any.required": "Số công-tơ-mét kết thúc là bắt buộc",
    "number.base": "Số công-tơ-mét kết thúc phải là số",
    "number.min": "Số công-tơ-mét kết thúc không được âm",
  }),

  endTime: Joi.date().iso().default(Date.now).messages({
    "date.base": "Thời gian kết thúc phải là ngày giờ hợp lệ",
    "date.format": "Thời gian kết thúc phải đúng định dạng ISO 8601",
  }),

  fuelConsumed: Joi.number().min(0).default(0).messages({
    "number.base": "Lượng nhiên liệu tiêu thụ phải là số",
    "number.min": "Lượng nhiên liệu tiêu thụ không được âm",
  }),

  notes: Joi.string().trim().allow("", null).optional(),
});

const updateUsageLogSchema = Joi.object({
  vehicleId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã phương tiện không hợp lệ",
  }),

  driverId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã tài xế không hợp lệ",
  }),

  tripId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
  }),

  startOdo: Joi.number().min(0).messages({
    "number.base": "Số công-tơ-mét ban đầu phải là số",
    "number.min": "Số công-tơ-mét ban đầu không được âm",
  }),

  endOdo: Joi.number().min(0).messages({
    "number.base": "Số công-tơ-mét kết thúc phải là số",
    "number.min": "Số công-tơ-mét kết thúc không được âm",
  }),

  startTime: Joi.date().iso().messages({
    "date.base": "Thời gian bắt đầu phải là ngày giờ hợp lệ",
    "date.format": "Thời gian bắt đầu phải đúng định dạng ISO 8601",
  }),

  endTime: Joi.date().iso().messages({
    "date.base": "Thời gian kết thúc phải là ngày giờ hợp lệ",
    "date.format": "Thời gian kết thúc phải đúng định dạng ISO 8601",
  }),

  fuelConsumed: Joi.number().min(0).messages({
    "number.base": "Lượng nhiên liệu tiêu thụ phải là số",
    "number.min": "Lượng nhiên liệu tiêu thụ không được âm",
  }),

  notes: Joi.string().trim().allow("", null).optional(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const queryUsageLogsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  vehicleId: Joi.string().pattern(objectIdPattern).optional(),
  driverId: Joi.string().pattern(objectIdPattern).optional(),
  tripId: Joi.string().pattern(objectIdPattern).optional(),
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional(),
});

const usageStatsQuerySchema = Joi.object({
  startDate: Joi.date().iso().optional().messages({
    "date.base": "Ngày bắt đầu phải là ngày hợp lệ",
  }),
  endDate: Joi.date()
    .iso()
    .when("startDate", {
      is: Joi.date().required(),
      then: Joi.date().min(Joi.ref("startDate")),
    })
    .optional()
    .messages({
      "date.base": "Ngày kết thúc phải là ngày hợp lệ",
      "date.min": "Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu",
    }),
});

export default {
  vehicleIdParamSchema,
  plateNumberParamSchema,
  vehicleTypeIdParamSchema,
  vehicleTypeNameParamSchema,
  logIdParamSchema,
  tripIdParamSchema,
  driverIdParamSchema,

  createTypeSchema,
  updateTypeSchema,

  createSchema,
  updateSchema,
  changeStatusSchema,
  updateOdometerSchema,
  renewRegistrationSchema,
  renewInsuranceSchema,
  paginationQuerySchema,

  // Vehicle Usage Log Schemas
  createUsageLogSchema,
  checkOutUsageLogSchema,
  updateUsageLogSchema,
  queryUsageLogsSchema,
  usageStatsQuerySchema,
};
