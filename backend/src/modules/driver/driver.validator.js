import Joi from "joi";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Định dạng ID không hợp lệ",
    "any.required": "ID là bắt buộc",
  });

const createSchema = Joi.object({
  userId: objectId.required(),

  idCardNumber: Joi.string().trim().required().messages({
    "any.required": "Số CMND/CCCD là bắt buộc",
    "string.empty": "Số CMND/CCCD không được để trống",
  }),

  dateOfBirth: Joi.date().less("now").required().messages({
    "date.base": "Ngày sinh không hợp lệ",
    "date.less": "Ngày sinh phải trước thời điểm hiện tại",
    "any.required": "Ngày sinh là bắt buộc",
  }),

  gender: Joi.string().valid("male", "female", "other").required().messages({
    "any.only": "Giới tính phải là một trong các giá trị: male, female, other",
    "any.required": "Giới tính là bắt buộc",
  }),

  address: Joi.string().trim().required().messages({
    "any.required": "Địa chỉ là bắt buộc",
    "string.empty": "Địa chỉ không được để trống",
  }),

  licenseNumber: Joi.string().trim().required().messages({
    "any.required": "Số giấy phép lái xe là bắt buộc",
    "string.empty": "Số giấy phép lái xe không được để trống",
  }),

  licenseType: Joi.string()
    .valid(
      "A1",
      "A",
      "B1",
      "B",
      "C1",
      "C",
      "D1",
      "D2",
      "D",
      "BE",
      "C1E",
      "CE",
      "D1E",
      "D2E",
      "DE",
    )
    .required()
    .messages({
      "any.only": "Hạng giấy phép lái xe không hợp lệ",
      "any.required": "Hạng giấy phép lái xe là bắt buộc",
    }),
  licenseExpiryDate: Joi.date().greater("now").required().messages({
    "date.base": "Ngày hết hạn giấy phép lái xe không hợp lệ",
    "date.greater": "Ngày hết hạn giấy phép lái xe phải sau thời điểm hiện tại",
    "any.required": "Ngày hết hạn giấy phép lái xe là bắt buộc",
  }),
});

const updateSchema = Joi.object({
  address: Joi.string().trim(),
  licenseExpiryDate: Joi.date().greater("now").messages({
    "date.base": "Ngày hết hạn giấy phép lái xe không hợp lệ",
    "date.greater": "Ngày hết hạn giấy phép lái xe phải sau thời điểm hiện tại",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const renewLicenseSchema = Joi.object({
  newExpiryDate: Joi.date().greater("now").required().messages({
    "date.base": "Ngày hết hạn mới không hợp lệ",
    "date.greater": "Ngày hết hạn mới phải sau thời điểm hiện tại",
    "any.required": "Ngày hết hạn mới là bắt buộc",
  }),
});

const driverIdParamSchema = Joi.object({
  driverId: objectId.required(),
});

const driverCodeParamSchema = Joi.object({
  driverCode: Joi.string().trim().required().messages({
    "any.required": "Mã tài xế là bắt buộc",
    "string.empty": "Mã tài xế không được để trống",
  }),
});

const getAllSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid("active", "inactive", "suspended"),
});

export default {
  createSchema,
  updateSchema,
  renewLicenseSchema,
  driverIdParamSchema,
  driverCodeParamSchema,
  getAllSchema,
};
