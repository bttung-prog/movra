import { z } from "zod";

export const createFeedbackSchema = z.object({
  rating: z
    .number({
      required_error: "Vui lòng chọn số sao đánh giá",
      invalid_type_error: "Điểm đánh giá không hợp lệ",
    })
    .int()
    .min(1, "Điểm đánh giá tối thiểu là 1 sao")
    .max(5, "Điểm đánh giá tối đa là 5 sao"),
  tags: z.array(z.string().trim()).optional().default([]),
  comment: z
    .string()
    .trim()
    .max(1000, "Nhận xét không được vượt quá 1000 ký tự")
    .optional()
    .or(z.literal("")),
});
