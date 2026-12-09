import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã người dùng là bắt buộc",
    "string.empty": "Mã người dùng không được để trống",
    "string.pattern.base": "Mã người dùng không hợp lệ",
  }),
  warehouseId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã kho là bắt buộc",
    "string.empty": "Mã kho không được để trống",
    "string.pattern.base": "Mã kho không hợp lệ",
  }),
});

const updateSchema = Joi.object({
  warehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã kho không hợp lệ",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const transferWarehouseSchema = Joi.object({
  warehouseId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã kho là bắt buộc",
    "string.empty": "Mã kho không được để trống",
    "string.pattern.base": "Mã kho không hợp lệ",
  }),
});

const paramSchema = Joi.object({
  dispatcherId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã điều phối viên không hợp lệ",
    "any.required": "Mã điều phối viên là bắt buộc",
  }),
});

const paramUserIdSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã người dùng không hợp lệ",
    "any.required": "Mã người dùng là bắt buộc",
  }),
});

const paramCodeSchema = Joi.object({
  dispatcherCode: Joi.string().required().messages({
    "string.empty": "Mã code điều phối viên không được để trống",
    "any.required": "Mã code điều phối viên là bắt buộc",
  }),
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).messages({
    "number.base": "Số trang phải là số",
    "number.integer": "Số trang phải là số nguyên",
    "number.min": "Số trang phải lớn hơn hoặc bằng 1",
  }),
  limit: Joi.number().integer().min(1).max(100).messages({
    "number.base": "Giới hạn hiển thị phải là số",
    "number.integer": "Giới hạn hiển thị phải là số nguyên",
    "number.min": "Giới hạn hiển thị phải lớn hơn hoặc bằng 1",
    "number.max": "Giới hạn hiển thị không được vượt quá 100",
  }),
  status: Joi.string().valid("active", "inactive", "suspended").messages({
    "any.only":
      "Trạng thái phải là một trong các giá trị: active, inactive, suspended",
  }),
  warehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã kho không hợp lệ",
  }),
  userId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã người dùng không hợp lệ",
  }),
  search: Joi.string().allow("").trim(),
});

const resourcesQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).messages({
    "number.base": "Số trang phải là số",
    "number.integer": "Số trang phải là số nguyên",
    "number.min": "Số trang phải lớn hơn hoặc bằng 1",
  }),
  limit: Joi.number().integer().min(1).max(100).default(100).messages({
    "number.base": "Giới hạn hiển thị phải là số",
    "number.integer": "Giới hạn hiển thị phải là số nguyên",
    "number.min": "Giới hạn hiển thị phải lớn hơn hoặc bằng 1",
    "number.max": "Giới hạn hiển thị không được vượt quá 100",
  }),
});

export default {
  createSchema,
  updateSchema,
  transferWarehouseSchema,
  paramSchema,
  paramUserIdSchema,
  paramCodeSchema,
  querySchema,
  resourcesQuerySchema,
};
