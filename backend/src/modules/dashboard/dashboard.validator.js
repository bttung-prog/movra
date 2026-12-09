import Joi from "joi";

const driverPerformanceQuerySchema = Joi.object({
  limit: Joi.number().integer().min(1).max(100).default(5).messages({
    "number.base": "Giới hạn hiển thị phải là số",
    "number.integer": "Giới hạn hiển thị phải là số nguyên",
    "number.min": "Giới hạn hiển thị phải lớn hơn hoặc bằng 1",
    "number.max": "Giới hạn hiển thị không được vượt quá 100",
  }),
});

export default {
  driverPerformanceQuerySchema,
};
