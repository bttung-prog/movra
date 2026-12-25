import { z } from "zod";

const USER_PHONE_REGEX = /^\d{10}$/;
const CONTACT_PHONE_REGEX = /^\d{10,11}$/;
const TAX_CODE_REGEX = /^\d{10}(-\d{3})?$/;

export const updateAccountSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(3, "Họ và tên phải có ít nhất 3 ký tự")
    .max(100, "Họ và tên không được vượt quá 100 ký tự"),
  phone: z
    .string()
    .trim()
    .regex(USER_PHONE_REGEX, "Số điện thoại phải gồm đúng 10 chữ số"),
});

export const updateCompanyProfileSchema = z
  .object({
    companyName: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || (val.length >= 2 && val.length <= 200),
        "Tên công ty phải từ 2 đến 200 ký tự",
      ),
    taxCode: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || TAX_CODE_REGEX.test(val),
        "Mã số thuế gồm 10 chữ số, có thể kèm hậu tố chi nhánh 3 chữ số (ví dụ: 0312345678-001)",
      ),
    companyAddress: z
      .string()
      .trim()
      .max(500, "Địa chỉ công ty không được vượt quá 500 ký tự"),
    contactPerson: z
      .string()
      .trim()
      .max(100, "Tên người liên hệ không được vượt quá 100 ký tự"),
    contactPhone: z
      .string()
      .trim()
      .refine(
        (val) => val === "" || CONTACT_PHONE_REGEX.test(val),
        "Số điện thoại liên hệ phải có từ 10 đến 11 chữ số",
      ),
  })
  .superRefine((data, ctx) => {
    const hasAtLeastOneValue = Object.values(data).some(
      (value) => value.trim().length > 0,
    );
    if (!hasAtLeastOneValue) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["companyName"],
        message: "Vui lòng nhập ít nhất một thông tin doanh nghiệp để lưu",
      });
    }
  });

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    newPassword: z
      .string()
      .min(6, "Mật khẩu mới phải có ít nhất 6 ký tự")
      .max(24, "Mật khẩu mới không được vượt quá 24 ký tự"),
    confirmNewPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới"),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmNewPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmNewPassword"],
        message: "Mật khẩu xác nhận không khớp với mật khẩu mới",
      });
    }
    if (data.oldPassword && data.newPassword === data.oldPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "Mật khẩu mới phải khác mật khẩu hiện tại",
      });
    }
  });
