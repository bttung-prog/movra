import Joi from "joi";

const emailField = Joi.string().trim().lowercase().email().required().messages({
  "string.email": "Email phải là địa chỉ email hợp lệ",
  "any.required": "Email là bắt buộc",
  "string.empty": "Email là bắt buộc",
});

const otpField = Joi.string()
  .trim()
  .pattern(/^\d{8}$/)
  .required()
  .messages({
    "string.pattern.base": "Mã OTP phải gồm đúng 8 chữ số",
    "any.required": "Mã OTP là bắt buộc",
    "string.empty": "Mã OTP là bắt buộc",
  });

const registerSchema = Joi.object({
  email: emailField,

  password: Joi.string().min(6).max(24).required().messages({
    "string.min": "Mật khẩu phải có ít nhất 6 ký tự",
    "string.max": "Mật khẩu không được vượt quá 24 ký tự",
    "any.required": "Mật khẩu là bắt buộc",
    "string.empty": "Mật khẩu là bắt buộc",
  }),

  phone: Joi.string()
    .trim()
    .pattern(/^\d{10}$/)
    .required()
    .messages({
      "string.pattern.base": "Số điện thoại phải gồm đúng 10 chữ số",
      "any.required": "Số điện thoại là bắt buộc",
      "string.empty": "Số điện thoại là bắt buộc",
    }),

  fullName: Joi.string().trim().min(2).max(100).required().messages({
    "string.min": "Họ và tên phải có ít nhất 2 ký tự",
    "string.max": "Họ và tên không được vượt quá 100 ký tự",
    "any.required": "Họ và tên là bắt buộc",
    "string.empty": "Họ và tên là bắt buộc",
  }),
});

const loginSchema = Joi.object({
  email: emailField,

  password: Joi.string().min(6).max(24).required().messages({
    "string.min": "Mật khẩu phải có ít nhất 6 ký tự",
    "string.max": "Mật khẩu không được vượt quá 24 ký tự",
    "any.required": "Mật khẩu là bắt buộc",
    "string.empty": "Mật khẩu là bắt buộc",
  }),
});

const verifyRegisterOtpSchema = Joi.object({
  email: emailField,
  otp: otpField,
});

const requestPasswordResetOtpSchema = Joi.object({
  email: emailField,
});

const resetPasswordSchema = Joi.object({
  email: emailField,
  otp: otpField,
  newPassword: Joi.string().min(6).max(24).required().messages({
    "string.min": "Mật khẩu phải có ít nhất 6 ký tự",
    "string.max": "Mật khẩu không được vượt quá 24 ký tự",
    "any.required": "Mật khẩu mới là bắt buộc",
    "string.empty": "Mật khẩu mới là bắt buộc",
  }),
});

const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required().messages({
    "any.required": "Mật khẩu cũ là bắt buộc",
    "string.empty": "Mật khẩu cũ là bắt buộc",
  }),
  newPassword: Joi.string().min(6).max(24).required().messages({
    "string.min": "Mật khẩu phải có ít nhất 6 ký tự",
    "string.max": "Mật khẩu không được vượt quá 24 ký tự",
    "any.required": "Mật khẩu mới là bắt buộc",
    "string.empty": "Mật khẩu mới là bắt buộc",
  }),
});

export default {
  registerSchema,
  verifyRegisterOtpSchema,
  loginSchema,
  requestPasswordResetOtpSchema,
  resetPasswordSchema,
  changePasswordSchema,
};
