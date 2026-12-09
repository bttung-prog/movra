import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createIssueSchema = Joi.object({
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

  tripId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã chuyến đi là bắt buộc",
    "string.empty": "Mã chuyến đi không được để trống",
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
  }),

  issuedBy: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã người xuất kho không hợp lệ",
  }),

  quantity: Joi.number().integer().min(1).required().messages({
    "any.required": "Số lượng là bắt buộc",
    "number.base": "Số lượng phải là số",
    "number.integer": "Số lượng phải là số nguyên",
    "number.min": "Số lượng phải lớn hơn hoặc bằng 1",
  }),

  note: Joi.string().max(500).allow("").default(""),
});

const updateNoteSchema = Joi.object({
  note: Joi.string().max(500).allow("").required().messages({
    "any.required": "Ghi chú là bắt buộc",
    "string.max": "Ghi chú không được vượt quá 500 ký tự",
  }),
});

const cancelIssueSchema = Joi.object({
  note: Joi.string().max(500).allow(""),
});

const paramIssueIdSchema = Joi.object({
  issueId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã phiếu xuất kho không hợp lệ",
    "any.required": "Mã phiếu xuất kho là bắt buộc",
  }),
});

const paramIssueCodeSchema = Joi.object({
  issueCode: Joi.string().trim().required().messages({
    "any.required": "Mã code phiếu xuất kho là bắt buộc",
    "string.empty": "Mã code phiếu xuất kho không được để trống",
  }),
});

const paramOrderIdSchema = Joi.object({
  orderId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã đơn hàng không hợp lệ",
    "any.required": "Mã đơn hàng là bắt buộc",
  }),
});

const paramTripIdSchema = Joi.object({
  tripId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
    "any.required": "Mã chuyến đi là bắt buộc",
  }),
});

const queryTripIssueSchema = Joi.object({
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
});

const queryIssueSchema = Joi.object({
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

  issueCode: Joi.string().trim().messages({
    "string.empty": "Mã code phiếu xuất kho không được để trống",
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

  tripId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã chuyến đi không hợp lệ",
  }),

  issuedBy: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã người xuất kho không hợp lệ",
  }),

  status: Joi.string().valid("completed", "cancelled").messages({
    "any.only": "Trạng thái phải là 'completed' hoặc 'cancelled'",
  }),

  fromDate: Joi.date().iso().messages({
    "date.format": "Ngày bắt đầu phải đúng định dạng ISO 8601",
  }),

  toDate: Joi.date().iso().messages({
    "date.format": "Ngày kết thúc phải đúng định dạng ISO 8601",
  }),

  sortBy: Joi.string().valid("createdAt", "issuedAt", "quantity").messages({
    "any.only":
      "Trường sắp xếp phải là một trong các giá trị: createdAt, issuedAt, quantity",
  }),

  sortOrder: Joi.string().valid("asc", "desc").messages({
    "any.only": "Thứ tự sắp xếp phải là 'asc' hoặc 'desc'",
  }),
});

export default {
  createIssueSchema,
  updateNoteSchema,
  cancelIssueSchema,
  paramIssueIdSchema,
  paramIssueCodeSchema,
  paramOrderIdSchema,
  paramTripIdSchema,
  queryTripIssueSchema,
  queryIssueSchema,
};
