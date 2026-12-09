import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const updateLocationSchema = Joi.object({
  location: Joi.string().trim().max(100).required().messages({
    "any.required": "Vị trí lưu kho là bắt buộc",
    "string.empty": "Vị trí lưu kho không được để trống",
    "string.max": "Vị trí lưu kho không được vượt quá 100 ký tự",
  }),
});

const updateConditionSchema = Joi.object({
  condition: Joi.string().valid("good", "damaged").required().messages({
    "any.required": "Tình trạng hàng hóa là bắt buộc",
    "any.only": "Tình trạng hàng hóa phải là 'good' hoặc 'damaged'",
  }),
});

const inventoryIdParamSchema = Joi.object({
  inventoryId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã tồn kho không hợp lệ",
    "any.required": "Mã tồn kho là bắt buộc",
  }),
});

const orderIdParamSchema = Joi.object({
  orderId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã đơn hàng không hợp lệ",
    "any.required": "Mã đơn hàng là bắt buộc",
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

  warehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã kho không hợp lệ",
  }),

  orderId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã đơn hàng không hợp lệ",
  }),

  goodsCategoryId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã loại hàng hóa không hợp lệ",
  }),

  status: Joi.string().valid("in_stock", "issued").messages({
    "any.only": "Trạng thái phải là 'in_stock' hoặc 'issued'",
  }),

  condition: Joi.string().valid("good", "damaged").messages({
    "any.only": "Tình trạng hàng hóa phải là 'good' hoặc 'damaged'",
  }),

  location: Joi.string().trim().max(100),
  search: Joi.string().trim().max(100),
  sortBy: Joi.string().valid(
    "createdAt",
    "updatedAt",
    "quantity",
    "location",
    "status",
  ),
  sortOrder: Joi.string().valid("asc", "desc"),
});

export default {
  updateLocationSchema,
  updateConditionSchema,
  inventoryIdParamSchema,
  orderIdParamSchema,
  querySchema,
};
