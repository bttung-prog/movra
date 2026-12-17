import Joi from "joi";

import { WAREHOUSE_STATUSES } from "../../constants/warehouse/warehouseStatuses.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const validStatuses = Object.values(WAREHOUSE_STATUSES);

const createSchema = Joi.object({
  warehouseName: Joi.string().trim().required().messages({
    "any.required": "Tên kho là bắt buộc",
    "string.empty": "Tên kho không được để trống",
  }),
  warehouseAddress: Joi.string().trim().required().messages({
    "any.required": "Địa chỉ kho là bắt buộc",
    "string.empty": "Địa chỉ kho không được để trống",
  }),
  latitude: Joi.number().min(-90).max(90),
  longitude: Joi.number().min(-180).max(180),
  status: Joi.string().valid(...validStatuses),
})
  .and("latitude", "longitude")
  .messages({
    "object.and": "Vĩ độ và kinh độ phải được cung cấp cùng nhau",
  });

const updateSchema = Joi.object({
  warehouseName: Joi.string().trim(),
  warehouseAddress: Joi.string().trim(),
  latitude: Joi.number().min(-90).max(90),
  longitude: Joi.number().min(-180).max(180),
  status: Joi.string().valid(...validStatuses),
})
  .and("latitude", "longitude")
  .min(1)
  .messages({
    "object.and": "Vĩ độ và kinh độ phải được cung cấp cùng nhau",
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const changeStatusSchema = Joi.object({
  status: Joi.string()
    .valid(...validStatuses)
    .required()
    .messages({
      "any.required": "Trạng thái là bắt buộc",
      "any.only": `Trạng thái phải là một trong các giá trị: ${validStatuses.join(", ")}`,
    }),
});

const paramSchema = Joi.object({
  warehouseId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã kho là bắt buộc",
    "string.pattern.base": "Mã kho không hợp lệ",
  }),
});

const querySchema = Joi.object({
  search: Joi.string().trim().allow(""),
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
  status: Joi.string()
    .valid(...validStatuses)
    .messages({
      "any.only": `Trạng thái phải là một trong các giá trị: ${validStatuses.join(", ")}`,
    }),
  isDeleted: Joi.boolean().default(false),
});

export default {
  createSchema,
  updateSchema,
  changeStatusSchema,
  paramSchema,
  querySchema,
};
