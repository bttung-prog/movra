import { z } from "zod";

const phoneRegex = /^[0-9]{10,11}$/;

const coordField = (min, max, requiredMessage, invalidLabel) =>
  z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z
      .number({
        required_error: requiredMessage,
        invalid_type_error: requiredMessage,
      })
      .min(min, `${invalidLabel} phải từ ${min} trở lên`)
      .max(max, `${invalidLabel} không vượt quá ${max}`),
  );

const positiveNumber = (label) =>
  z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z
      .number({
        required_error: `${label} là bắt buộc`,
        invalid_type_error: `${label} phải là số`,
      })
      .positive(`${label} phải lớn hơn 0`),
  );

const nonNegativeInt = (label) =>
  z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? 0 : Number(val),
    z
      .number({
        invalid_type_error: `${label} phải là số nguyên`,
      })
      .int(`${label} phải là số nguyên`)
      .min(0, `${label} không được âm`),
  );

export const createOrderSchema = z.object({
  // Step 1: Sender & Recipient
  senderName: z.string().trim().min(1, "Tên người gửi là bắt buộc"),
  senderPhone: z
    .string()
    .trim()
    .regex(phoneRegex, "Số điện thoại người gửi phải gồm 10 đến 11 chữ số"),
  senderAddress: z
    .string()
    .trim()
    .min(1, "Vui lòng chọn địa chỉ lấy hàng từ Sổ địa chỉ"),
  pickupLatitude: coordField(
    -90,
    90,
    "Vui lòng chọn địa chỉ lấy hàng từ Sổ địa chỉ",
    "Vĩ độ điểm lấy hàng",
  ),
  pickupLongitude: coordField(
    -180,
    180,
    "Vui lòng chọn địa chỉ lấy hàng từ Sổ địa chỉ",
    "Kinh độ điểm lấy hàng",
  ),

  recipientName: z.string().trim().min(1, "Tên người nhận là bắt buộc"),
  recipientPhone: z
    .string()
    .trim()
    .regex(phoneRegex, "Số điện thoại người nhận phải gồm 10 đến 11 chữ số"),
  recipientAddress: z.string().trim().min(1, "Địa chỉ giao hàng là bắt buộc"),
  deliveryLatitude: coordField(
    -90,
    90,
    "Vui lòng ghim vị trí giao hàng trên bản đồ",
    "Vĩ độ điểm giao hàng",
  ),
  deliveryLongitude: coordField(
    -180,
    180,
    "Vui lòng ghim vị trí giao hàng trên bản đồ",
    "Kinh độ điểm giao hàng",
  ),

  // Step 2: Cargo & Service
  goodCategory: z.string().trim().min(1, "Vui lòng chọn loại hàng hóa"),
  weight: positiveNumber("Khối lượng"),
  length: positiveNumber("Chiều dài"),
  width: positiveNumber("Chiều rộng"),
  height: positiveNumber("Chiều cao"),
  quantity: z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z
      .number({
        required_error: "Số lượng là bắt buộc",
        invalid_type_error: "Số lượng phải là số nguyên",
      })
      .int("Số lượng phải là số nguyên")
      .min(1, "Số lượng tối thiểu là 1"),
  ),
  codAmount: nonNegativeInt("Tiền thu hộ COD"),
  shippingMode: z.enum(["consolidated", "direct"]).default("consolidated"),
  type: z.enum(["standard", "express", "same_day"]).default("standard"),
  notes: z
    .string()
    .trim()
    .max(500, "Ghi chú tối đa 500 ký tự")
    .optional()
    .or(z.literal("")),
});

export const STEP_1_FIELDS = [
  "senderName",
  "senderPhone",
  "senderAddress",
  "pickupLatitude",
  "pickupLongitude",
  "recipientName",
  "recipientPhone",
  "recipientAddress",
  "deliveryLatitude",
  "deliveryLongitude",
];

export const STEP_2_FIELDS = [
  "goodCategory",
  "weight",
  "length",
  "width",
  "height",
  "quantity",
  "codAmount",
  "shippingMode",
  "type",
  "notes",
];
