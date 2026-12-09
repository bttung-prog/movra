import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createGoodsCategorySchema = Joi.object({
  goodsCategoryName: Joi.string().trim().min(2).max(100).required().messages({
    "any.required": "Tên loại hàng hóa là bắt buộc",
    "string.empty": "Tên loại hàng hóa không được để trống",
    "string.min": "Tên loại hàng hóa phải có ít nhất 2 ký tự",
    "string.max": "Tên loại hàng hóa không được vượt quá 100 ký tự",
  }),

  description: Joi.string().trim().max(500).allow("").default("").messages({
    "string.max": "Mô tả không được vượt quá 500 ký tự",
  }),
});

const updateGoodsCategorySchema = Joi.object({
  goodsCategoryName: Joi.string().trim().min(2).max(100).messages({
    "string.empty": "Tên loại hàng hóa không được để trống",
    "string.min": "Tên loại hàng hóa phải có ít nhất 2 ký tự",
    "string.max": "Tên loại hàng hóa không được vượt quá 100 ký tự",
  }),

  description: Joi.string().trim().max(500).allow("").messages({
    "string.max": "Mô tả không được vượt quá 500 ký tự",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const paramGoodsCategoryIdSchema = Joi.object({
  goodsCategoryId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã loại hàng hóa là bắt buộc",
    "string.empty": "Mã loại hàng hóa không được để trống",
    "string.pattern.base": "Mã loại hàng hóa không hợp lệ",
  }),
});

const queryGoodsCategorySchema = Joi.object({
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

  search: Joi.string().trim().max(100).allow(""),

  status: Joi.string()
    .valid("active", "deleted", "all")
    .default("active")
    .messages({
      "any.only":
        "Trạng thái phải là một trong các giá trị: active, deleted, all",
    }),

  sortBy: Joi.string()
    .valid("goodsCategoryName", "createdAt", "updatedAt")
    .default("createdAt")
    .messages({
      "any.only":
        "Trường sắp xếp phải là một trong các giá trị: goodsCategoryName, createdAt, updatedAt",
    }),

  sortOrder: Joi.string().valid("asc", "desc").default("desc").messages({
    "any.only": "Thứ tự sắp xếp phải là 'asc' hoặc 'desc'",
  }),
});

export default {
  createGoodsCategorySchema,
  updateGoodsCategorySchema,
  paramGoodsCategoryIdSchema,
  queryGoodsCategorySchema,
};
