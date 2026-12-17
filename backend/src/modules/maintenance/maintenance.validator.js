import Joi from "joi";
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_STATUSES,
} from "../../constants/maintenance/maintenanceStatuses.js";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const scheduleIdParamSchema = Joi.object({
  scheduleId: objectId.required().messages({
    "any.required": "Mã lịch bảo dưỡng là bắt buộc",
    "string.pattern.base": "Mã lịch bảo dưỡng không hợp lệ",
  }),
});

const logIdParamSchema = Joi.object({
  logId: objectId.required().messages({
    "any.required": "Mã nhật ký bảo dưỡng là bắt buộc",
    "string.pattern.base": "Mã nhật ký bảo dưỡng không hợp lệ",
  }),
});

const vehicleIdParamSchema = Joi.object({
  vehicleId: objectId.required().messages({
    "any.required": "Mã phương tiện là bắt buộc",
    "string.pattern.base": "Mã phương tiện không hợp lệ",
  }),
});

const createScheduleSchema = Joi.object({
  vehicleId: objectId.required(),
  taskName: Joi.string().trim().required().messages({
    "any.required": "Tên hạng mục bảo dưỡng là bắt buộc",
    "string.empty": "Tên hạng mục bảo dưỡng không được để trống",
  }),
  frequencyMonths: Joi.number().min(0).required().messages({
    "any.required": "Chu kỳ bảo dưỡng theo tháng là bắt buộc",
    "number.min": "Chu kỳ bảo dưỡng theo tháng không được âm",
  }),
  frequencyKm: Joi.number().min(0).required().messages({
    "any.required": "Chu kỳ bảo dưỡng theo số km là bắt buộc",
    "number.min": "Chu kỳ bảo dưỡng theo số km không được âm",
  }),
}).custom((value, helpers) => {
  if (value.frequencyMonths <= 0 && value.frequencyKm <= 0) {
    return helpers.message(
      "Phải có ít nhất một chu kỳ bảo dưỡng (theo tháng hoặc theo km) lớn hơn 0",
    );
  }
  return value;
});

const updateScheduleSchema = Joi.object({
  taskName: Joi.string().trim(),
  frequencyMonths: Joi.number().min(0),
  frequencyKm: Joi.number().min(0),
  isActive: Joi.boolean(),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const createLogSchema = Joi.object({
  vehicleId: objectId.required(),
  scheduleId: objectId.required(),
  type: Joi.string()
    .valid(...Object.values(MAINTENANCE_TYPES))
    .required(),
  description: Joi.string().trim().required(),
  cost: Joi.number().min(0).required(),
  odometerReading: Joi.number().min(0).required(),
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso().min(Joi.ref("startDate")),
  status: Joi.string()
    .valid(MAINTENANCE_STATUSES.SCHEDULED)
    .default(MAINTENANCE_STATUSES.SCHEDULED),
});

const createLogEventSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(MAINTENANCE_STATUSES))
    .required(),
  cost: Joi.number().min(0),
  odometerReading: Joi.number().min(0),
});

const getCostSchema = Joi.object({
  startDate: Joi.date().iso().required(),
  endDate: Joi.date().iso().min(Joi.ref("startDate")).required(),
});

const getCostByVehicleSchema = Joi.object({
  startDate: Joi.date().iso().required(),
  endDate: Joi.date().iso().min(Joi.ref("startDate")).required(),
});

const schedulePaginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  vehicleId: objectId.optional(),
  isActive: Joi.boolean().optional(),
});

const logPaginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  vehicleId: objectId.optional(),
  status: Joi.string()
    .valid(...Object.values(MAINTENANCE_STATUSES))
    .optional(),
});

const upcomingQuerySchema = Joi.object({
  daysAhead: Joi.number().integer().min(1).default(7),
});

export default {
  objectId,
  scheduleIdParamSchema,
  logIdParamSchema,
  vehicleIdParamSchema,
  createScheduleSchema,
  updateScheduleSchema,
  createLogSchema,
  createLogEventSchema,
  getCostSchema,
  getCostByVehicleSchema,
  schedulePaginationSchema,
  logPaginationSchema,
  upcomingQuerySchema,
};
