import { z } from "zod";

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

const positiveInt = (label) =>
  z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z
      .number({
        required_error: `${label} là bắt buộc`,
        invalid_type_error: `${label} phải là số nguyên`,
      })
      .int(`${label} phải là số nguyên`)
      .min(1, `${label} phải lớn hơn hoặc bằng 1`),
  );

const optionalNumber = z.preprocess(
  (val) =>
    val === "" || val === null || val === undefined ? undefined : Number(val),
  z.number().optional(),
);

export const pricingSchema = z
  .object({
    inputMode: z.enum(["coordinates", "distance"]).default("coordinates"),
    serviceType: z
      .enum(["standard", "express", "same_day"])
      .default("standard"),
    shippingMode: z.enum(["consolidated", "direct"]).default("consolidated"),
    goodsCategoryId: z.string().optional().or(z.literal("")),
    weight: positiveNumber("Khối lượng"),
    length: positiveNumber("Chiều dài"),
    width: positiveNumber("Chiều rộng"),
    height: positiveNumber("Chiều cao"),
    quantity: positiveInt("Số lượng"),
    distance: optionalNumber,
    pickupLatitude: optionalNumber,
    pickupLongitude: optionalNumber,
    deliveryLatitude: optionalNumber,
    deliveryLongitude: optionalNumber,
  })
  .superRefine((data, ctx) => {
    if (data.inputMode === "distance") {
      if (!data.distance || data.distance <= 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["distance"],
          message: "Khoảng cách phải lớn hơn 0 km",
        });
      }
      return;
    }

    const hasPickup =
      Number.isFinite(data.pickupLatitude) &&
      Number.isFinite(data.pickupLongitude) &&
      data.pickupLatitude >= -90 &&
      data.pickupLatitude <= 90 &&
      data.pickupLongitude >= -180 &&
      data.pickupLongitude <= 180;

    if (!hasPickup) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickupLatitude"],
        message: "Vui lòng chọn tọa độ điểm lấy hàng hợp lệ",
      });
    }

    const hasDelivery =
      Number.isFinite(data.deliveryLatitude) &&
      Number.isFinite(data.deliveryLongitude) &&
      data.deliveryLatitude >= -90 &&
      data.deliveryLatitude <= 90 &&
      data.deliveryLongitude >= -180 &&
      data.deliveryLongitude <= 180;

    if (!hasDelivery) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deliveryLatitude"],
        message: "Vui lòng chọn tọa độ điểm giao hàng hợp lệ",
      });
    }
  });
