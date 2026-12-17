import Joi from "joi";

import { ROLES } from "../../constants/user/roles.js";
import { USER_STATUSES } from "../../constants/user/userStatuses.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const LICENSE_TYPES = [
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
];

const driverDataSchema = Joi.object({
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
    .valid(...LICENSE_TYPES)
    .required()
    .messages({
      "any.only": `Hạng giấy phép lái xe phải là một trong các giá trị: ${LICENSE_TYPES.join(", ")}`,
      "any.required": "Hạng giấy phép lái xe là bắt buộc",
    }),
  licenseExpiryDate: Joi.date().greater("now").required().messages({
    "date.base": "Ngày hết hạn giấy phép lái xe không hợp lệ",
    "date.greater": "Ngày hết hạn giấy phép lái xe phải sau thời điểm hiện tại",
    "any.required": "Ngày hết hạn giấy phép lái xe là bắt buộc",
  }),
  hiredDate: Joi.date().optional().messages({
    "date.base": "Ngày tuyển dụng không hợp lệ",
  }),
});

const warehouseAssignmentSchema = Joi.object({
  warehouseId: Joi.string()
    .trim()
    .pattern(objectIdPattern)
    .required()
    .messages({
      "string.pattern.base": "Mã kho không hợp lệ",
      "any.required": "Mã kho là bắt buộc",
    }),
});

const createUserSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required().messages({
    "string.email": "Email không đúng định dạng",
    "any.required": "Email là bắt buộc",
    "string.empty": "Email không được để trống",
  }),
  password: Joi.string().min(6).max(24).required().messages({
    "string.min": "Mật khẩu phải có ít nhất 6 ký tự",
    "string.max": "Mật khẩu không được vượt quá 24 ký tự",
    "any.required": "Mật khẩu là bắt buộc",
  }),
  phone: Joi.string()
    .trim()
    .pattern(/^\d{10}$/)
    .required()
    .messages({
      "string.pattern.base": "Số điện thoại phải gồm đúng 10 chữ số",
      "any.required": "Số điện thoại là bắt buộc",
    }),
  fullName: Joi.string().trim().min(2).max(100).required().messages({
    "string.min": "Họ và tên phải có ít nhất 2 ký tự",
    "string.max": "Họ và tên không được vượt quá 100 ký tự",
    "string.empty": "Họ và tên là bắt buộc",
    "any.required": "Họ và tên là bắt buộc",
  }),
  role: Joi.string()
    .valid(...Object.values(ROLES))
    .required()
    .messages({
      "any.only": `Vai trò phải là một trong các giá trị: ${Object.values(ROLES).join(", ")}`,
      "any.required": "Vai trò là bắt buộc",
    }),
  driverData: driverDataSchema.when("role", {
    is: ROLES.DRIVER,
    then: Joi.required().messages({
      "any.required": "Thông tin tài xế là bắt buộc khi vai trò là tài xế",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Không được gửi thông tin tài xế cho vai trò này",
    }),
  }),

  staffData: warehouseAssignmentSchema.when("role", {
    is: ROLES.WAREHOUSE_STAFF,
    then: Joi.required().messages({
      "any.required":
        "Thông tin nhân viên kho là bắt buộc khi vai trò là nhân viên kho",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Không được gửi thông tin nhân viên kho cho vai trò này",
    }),
  }),

  dispatcherData: warehouseAssignmentSchema.when("role", {
    is: ROLES.DISPATCHER,
    then: Joi.required().messages({
      "any.required":
        "Thông tin điều phối viên là bắt buộc khi vai trò là điều phối viên",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Không được gửi thông tin điều phối viên cho vai trò này",
    }),
  }),
});

const updateUserSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().messages({
    "string.email": "Email không đúng định dạng",
  }),
  phone: Joi.string()
    .trim()
    .pattern(/^\d{10}$/)
    .messages({
      "string.pattern.base": "Số điện thoại phải gồm đúng 10 chữ số",
    }),
  fullName: Joi.string().trim().min(2).max(100).messages({
    "string.min": "Họ và tên phải có ít nhất 2 ký tự",
    "string.max": "Họ và tên không được vượt quá 100 ký tự",
  }),
  role: Joi.forbidden().messages({
    "any.unknown": "Không được phép cập nhật vai trò tại đây",
  }),
  status: Joi.forbidden().messages({
    "any.unknown": "Không được phép cập nhật trạng thái tại đây",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

const changeRoleUserSchema = Joi.object({
  role: Joi.string()
    .valid(...Object.values(ROLES))
    .required()
    .messages({
      "any.only": `Vai trò phải là một trong các giá trị: ${Object.values(ROLES).join(", ")}`,
      "any.required": "Vai trò là bắt buộc",
    }),
  driverData: driverDataSchema.when("role", {
    is: ROLES.DRIVER,
    then: Joi.required().messages({
      "any.required": "Thông tin tài xế là bắt buộc khi vai trò là tài xế",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Không được gửi thông tin tài xế cho vai trò này",
    }),
  }),

  staffData: warehouseAssignmentSchema.when("role", {
    is: ROLES.WAREHOUSE_STAFF,
    then: Joi.required().messages({
      "any.required":
        "Thông tin nhân viên kho là bắt buộc khi vai trò là nhân viên kho",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Không được gửi thông tin nhân viên kho cho vai trò này",
    }),
  }),

  dispatcherData: warehouseAssignmentSchema.when("role", {
    is: ROLES.DISPATCHER,
    then: Joi.required().messages({
      "any.required":
        "Thông tin điều phối viên là bắt buộc khi vai trò là điều phối viên",
    }),
    otherwise: Joi.forbidden().messages({
      "any.unknown": "Không được gửi thông tin điều phối viên cho vai trò này",
    }),
  }),
});

const changeStatusUserSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(USER_STATUSES))
    .required()
    .messages({
      "any.only": `Trạng thái phải là một trong các giá trị: ${Object.values(USER_STATUSES).join(", ")}`,
      "any.required": "Trạng thái là bắt buộc",
    }),
});

const resetPasswordSchema = Joi.object({
  newPassword: Joi.string().min(6).max(24).required().messages({
    "string.min": "Mật khẩu phải có ít nhất 6 ký tự",
    "string.max": "Mật khẩu không được vượt quá 24 ký tự",
    "any.required": "Mật khẩu mới là bắt buộc",
  }),
});

const paramUserIdSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "Mã người dùng không hợp lệ",
    "any.required": "Mã người dùng là bắt buộc",
  }),
});

const queryUserSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  keyword: Joi.string().trim().allow(""),
  role: Joi.string().valid(...Object.values(ROLES)),
  status: Joi.string().valid(...Object.values(USER_STATUSES)),
});

export default {
  createUserSchema,
  updateUserSchema,
  changeRoleUserSchema,
  changeStatusUserSchema,
  resetPasswordSchema,
  paramUserIdSchema,
  queryUserSchema,
};
