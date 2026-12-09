import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createFleetManagerSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã người dùng không hợp lệ",
    "any.required": "Mã người dùng là bắt buộc",
    "string.empty": "Mã người dùng không được để trống",
  }),
});

const paramFleetManagerIdSchema = Joi.object({
  fleetManagerId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã quản lý đội xe không hợp lệ",
    "any.required": "Mã quản lý đội xe là bắt buộc",
    "string.empty": "Mã quản lý đội xe không được để trống",
  }),
});

const paramUserIdSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã người dùng không hợp lệ",
    "any.required": "Mã người dùng là bắt buộc",
    "string.empty": "Mã người dùng không được để trống",
  }),
});

const paramCodeSchema = Joi.object({
  fleetManagerCode: Joi.string().required().messages({
    "any.required": "Mã code quản lý đội xe là bắt buộc",
    "string.empty": "Mã code quản lý đội xe không được để trống",
  }),
});

const queryFleetManagerSchema = Joi.object({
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
  status: Joi.string().valid("active", "inactive").messages({
    "any.only": "Trạng thái phải là một trong các giá trị: active, inactive",
  }),
});

export default {
  createFleetManagerSchema,
  paramFleetManagerIdSchema,
  paramUserIdSchema,
  paramCodeSchema,
  queryFleetManagerSchema,
};
