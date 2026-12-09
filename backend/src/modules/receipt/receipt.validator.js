import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const forbiddenCoreField = (label) =>
  Joi.forbidden().messages({
    "any.unknown": `Không được phép chỉnh sửa ${label}`,
  });

const createReceiptSchema = Joi.object({
  orderId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã đơn hàng là bắt buộc",
    "string.empty": "Mã đơn hàng không được để trống",
    "string.pattern.base": "Mã đơn hàng không hợp lệ",
  }),

  goodsCategoryId: Joi.string().pattern(objectIdPattern).messages({
    "string.empty": "Mã loại hàng hóa không được để trống",
    "string.pattern.base": "Mã loại hàng hóa không hợp lệ",
  }),

  warehouseId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã kho là bắt buộc",
    "string.empty": "Mã kho không được để trống",
    "string.pattern.base": "Mã kho không hợp lệ",
  }),

  receivedBy: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã người nhập kho không hợp lệ",
  }),

  quantity: Joi.number().integer().min(1).required().messages({
    "any.required": "Số lượng là bắt buộc",
    "number.base": "Số lượng phải là số",
    "number.integer": "Số lượng phải là số nguyên",
    "number.min": "Số lượng phải lớn hơn hoặc bằng 1",
  }),

  condition: Joi.string().valid("good", "damaged").default("good").messages({
    "any.only": "Tình trạng hàng hóa phải là 'good' hoặc 'damaged'",
  }),

  location: Joi.string().trim().default("RECEIVING_AREA").messages({
    "string.empty": "Vị trí lưu kho không được để trống",
  }),

  receivedAt: Joi.date().iso().messages({
    "date.base": "Ngày nhập kho phải là ngày hợp lệ",
    "date.format": "Ngày nhập kho phải đúng định dạng ISO 8601",
  }),

  note: Joi.string().max(500).allow("").default(""),
});

const cancelReceiptSchema = Joi.object({
  note: Joi.string().max(500).allow(""),
});

const updateReceiptSchema = Joi.object({
  status: Joi.string().valid("cancelled").messages({
    "any.only": "Chỉ cho phép cập nhật trạng thái thành 'cancelled'",
  }),

  condition: Joi.string().valid("good", "damaged").messages({
    "any.only": "Tình trạng hàng hóa phải là 'good' hoặc 'damaged'",
  }),

  note: Joi.string().max(500).allow(""),

  warehouseId: forbiddenCoreField("mã kho"),
  orderId: forbiddenCoreField("mã đơn hàng"),
  goodsCategoryId: forbiddenCoreField("mã loại hàng hóa"),
  quantity: forbiddenCoreField("số lượng"),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const paramReceiptIdSchema = Joi.object({
  receiptId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã phiếu nhập kho không hợp lệ",
    "any.required": "Mã phiếu nhập kho là bắt buộc",
  }),
});

const paramReceiptCodeSchema = Joi.object({
  receiptCode: Joi.string().trim().required().messages({
    "any.required": "Mã code phiếu nhập kho là bắt buộc",
    "string.empty": "Mã code phiếu nhập kho không được để trống",
  }),
});

const paramOrderIdSchema = Joi.object({
  orderId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã đơn hàng không hợp lệ",
    "any.required": "Mã đơn hàng là bắt buộc",
  }),
});

const queryReceiptSchema = Joi.object({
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

  receiptCode: Joi.string().trim().messages({
    "string.empty": "Mã code phiếu nhập kho không được để trống",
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

  receivedBy: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã người nhập kho không hợp lệ",
  }),

  status: Joi.string().valid("completed", "cancelled").messages({
    "any.only": "Trạng thái phải là 'completed' hoặc 'cancelled'",
  }),

  condition: Joi.string().valid("good", "damaged").messages({
    "any.only": "Tình trạng hàng hóa phải là 'good' hoặc 'damaged'",
  }),

  fromDate: Joi.date().iso().messages({
    "date.format": "Ngày bắt đầu phải đúng định dạng ISO 8601",
  }),

  toDate: Joi.date().iso().messages({
    "date.format": "Ngày kết thúc phải đúng định dạng ISO 8601",
  }),

  sortBy: Joi.string().valid("createdAt", "receivedAt", "quantity").messages({
    "any.only":
      "Trường sắp xếp phải là một trong các giá trị: createdAt, receivedAt, quantity",
  }),

  sortOrder: Joi.string().valid("asc", "desc").messages({
    "any.only": "Thứ tự sắp xếp phải là 'asc' hoặc 'desc'",
  }),
});

export default {
  createReceiptSchema,
  cancelReceiptSchema,
  updateReceiptSchema,
  paramReceiptIdSchema,
  paramReceiptCodeSchema,
  paramOrderIdSchema,
  queryReceiptSchema,
};
