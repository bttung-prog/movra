import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .min(1, "Email là bắt buộc")
  .pipe(z.email("Email không hợp lệ"))
  .transform((value) => value.toLowerCase());

const createPasswordSchema = (requiredMessage = "Mật khẩu là bắt buộc") =>
  z
    .string()
    .min(1, requiredMessage)
    .min(6, "Mật khẩu phải có ít nhất 6 ký tự")
    .max(24, "Mật khẩu không được vượt quá 24 ký tự");

const passwordSchema = createPasswordSchema();

const otpSchema = z
  .string()
  .trim()
  .min(1, "Mã OTP là bắt buộc")
  .regex(/^\d{8}$/, "Mã OTP phải gồm đúng 8 chữ số");

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(1, "Họ và tên là bắt buộc")
      .min(2, "Họ và tên phải có ít nhất 2 ký tự")
      .max(100, "Họ và tên không được vượt quá 100 ký tự"),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .min(1, "Số điện thoại là bắt buộc")
      .regex(/^\d{10}$/, "Số điện thoại phải gồm đúng 10 chữ số"),
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

export const verifyRegisterOtpSchema = z.object({
  otp: otpSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    otp: otpSchema,
    newPassword: createPasswordSchema("Mật khẩu mới là bắt buộc"),
    confirmNewPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới"),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmNewPassword"],
  });
