import { z } from "zod";

const positiveIntMoney = (label) =>
  z.preprocess(
    (val) =>
      val === "" || val === null || val === undefined ? undefined : Number(val),
    z
      .number({
        required_error: `${label} là bắt buộc`,
        invalid_type_error: `${label} phải là số nguyên`,
      })
      .int(`${label} phải là số nguyên`)
      .min(1, `${label} phải lớn hơn 0`),
  );

export const createPayInvoiceSchema = (maxAmount) =>
  z
    .object({
      paymentMethod: z.enum(["wallet_balance", "bank"], {
        error: "Vui lòng chọn phương thức thanh toán",
      }),
      paymentAmount: positiveIntMoney("Số tiền thanh toán"),
      notes: z
        .string()
        .trim()
        .max(500, "Ghi chú không được vượt quá 500 ký tự")
        .optional()
        .or(z.literal("")),
    })
    .superRefine((data, ctx) => {
      if (
        Number.isFinite(maxAmount) &&
        maxAmount > 0 &&
        data.paymentAmount > maxAmount
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["paymentAmount"],
          message: `Số tiền không được vượt quá mức còn có thể thanh toán (${maxAmount.toLocaleString("vi-VN")} đ)`,
        });
      }
    });

export const walletTopUpSchema = z.object({
  amount: positiveIntMoney("Số tiền nạp"),
  paymentMethod: z.enum(["bank", "e_wallet"], {
    error: "Vui lòng chọn phương thức nạp tiền",
  }),
  transactionReference: z
    .string()
    .trim()
    .max(100, "Mã tham chiếu không được vượt quá 100 ký tự")
    .optional()
    .or(z.literal("")),
  notes: z
    .string()
    .trim()
    .max(500, "Ghi chú không được vượt quá 500 ký tự")
    .optional()
    .or(z.literal("")),
});
