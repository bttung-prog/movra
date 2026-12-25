import { z } from "zod";

const numericCoord = (min, max, label) =>
  z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z
      .number({
        required_error: "Vui lòng chọn vị trí lấy hàng trên bản đồ",
        invalid_type_error: "Vui lòng chọn vị trí lấy hàng trên bản đồ",
      })
      .min(min, `${label} phải từ ${min} trở lên`)
      .max(max, `${label} không vượt quá ${max}`),
  );

export const addressSchema = z.object({
  receiverName: z
    .string()
    .trim()
    .min(1, "Tên người liên hệ / kho gửi là bắt buộc")
    .max(100, "Tên người liên hệ / kho gửi tối đa 100 ký tự"),
  label: z
    .string()
    .trim()
    .max(100, "Nhãn địa chỉ tối đa 100 ký tự")
    .optional()
    .or(z.literal("")),
  province: z
    .string()
    .trim()
    .min(1, "Tỉnh/Thành phố là bắt buộc")
    .max(100, "Tỉnh/Thành phố tối đa 100 ký tự"),
  district: z
    .string()
    .trim()
    .min(1, "Quận/Huyện là bắt buộc")
    .max(100, "Quận/Huyện tối đa 100 ký tự"),
  ward: z
    .string()
    .trim()
    .min(1, "Phường/Xã là bắt buộc")
    .max(100, "Phường/Xã tối đa 100 ký tự"),
  detail: z
    .string()
    .trim()
    .min(1, "Địa chỉ chi tiết là bắt buộc")
    .max(500, "Địa chỉ chi tiết tối đa 500 ký tự"),
  latitude: numericCoord(-90, 90, "Vĩ độ"),
  longitude: numericCoord(-180, 180, "Kinh độ"),
  postalCode: z
    .string()
    .trim()
    .max(10, "Mã bưu chính tối đa 10 ký tự")
    .optional()
    .or(z.literal("")),
  isDefault: z.boolean().default(false),
});
