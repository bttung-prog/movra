import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Building2,
  Check,
  Copy,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import Input from "@/components/common/Input";
import Modal from "@/components/common/Modal";
import Textarea from "@/components/common/Textarea";
import { paymentApi } from "@/features/customer/api/paymentApi";
import { PAYMENT_TX_STATUS_META } from "@/features/customer/constants/financeStatus";
import { createPayInvoiceSchema } from "@/features/customer/schemas/financeSchema";
import { generateIdempotencyKey, getApiErrorMessage } from "@/lib/axios";
import { formatCurrency } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function PayInvoiceModal({
  isOpen,
  onClose,
  invoice = null,
  walletBalance = 0,
  initialPayment = null,
}) {
  const queryClient = useQueryClient();
  const [createdBankPayment, setCreatedBankPayment] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey(),
  );

  const handleClose = () => {
    setCreatedBankPayment(null);
    setCopiedCode(false);
    setIdempotencyKey(generateIdempotencyKey());
    onClose();
  };

  const activePayment = createdBankPayment || initialPayment;
  const availableAmount = Math.max(
    0,
    Number(invoice?.remainingAmount || 0) - Number(invoice?.pendingAmount || 0),
  );
  const safeWalletBalance = Number(walletBalance || 0);

  const schema = useMemo(
    () => createPayInvoiceSchema(availableAmount),
    [availableAmount],
  );

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      paymentMethod:
        safeWalletBalance >= availableAmount && availableAmount > 0
          ? "wallet_balance"
          : "bank",
      paymentAmount: availableAmount > 0 ? availableAmount : "",
      notes: "",
    },
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    if (!initialPayment && invoice) {
      const nextAvailable = Math.max(
        0,
        Number(invoice.remainingAmount || 0) -
          Number(invoice.pendingAmount || 0),
      );
      reset({
        paymentMethod:
          Number(walletBalance || 0) >= nextAvailable && nextAvailable > 0
            ? "wallet_balance"
            : "bank",
        paymentAmount: nextAvailable > 0 ? nextAvailable : "",
        notes: "",
      });
    }
  }, [initialPayment, invoice, isOpen, reset, walletBalance]);

  const selectedMethod = useWatch({ control, name: "paymentMethod" });
  const watchedAmount = useWatch({ control, name: "paymentAmount" });
  const numericAmount = Number(watchedAmount) || 0;
  const isInsufficientWallet =
    selectedMethod === "wallet_balance" && numericAmount > safeWalletBalance;

  const invalidateFinanceQueries = (invoiceId) => {
    queryClient.invalidateQueries({ queryKey: ["customer", "invoices"] });
    if (invoiceId) {
      queryClient.invalidateQueries({
        queryKey: ["customer", "invoice", invoiceId],
      });
    }
    queryClient.invalidateQueries({ queryKey: ["customer", "payments"] });
    queryClient.invalidateQueries({
      queryKey: ["customer", "wallet-transactions"],
    });
    queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
    queryClient.invalidateQueries({ queryKey: ["customer", "orders"] });
  };

  const payMutation = useMutation({
    mutationFn: ({ payload, key }) => paymentApi.create(payload, key),
    onSuccess: (payment) => {
      const linkedInvoiceId =
        invoice?._id || payment?.invoiceId?._id || payment?.invoiceId;
      invalidateFinanceQueries(linkedInvoiceId);

      if (payment?.paymentMethod === "wallet_balance") {
        toast.success(
          `Đã thanh toán ${formatCurrency(payment.paymentAmount)} bằng số dư ví`,
        );
        handleClose();
        return;
      }

      toast.info(
        "Đã tạo lệnh chuyển khoản. Quét mã VietQR và giữ đúng nội dung chuyển khoản.",
      );
      setCreatedBankPayment(payment);
    },
    onError: (err) => {
      setIdempotencyKey(generateIdempotencyKey());
      toast.error(
        getApiErrorMessage(err, "Không thể tạo giao dịch thanh toán"),
      );
    },
  });

  const handleCopyPaymentCode = async (code) => {
    if (!code) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      toast.success("Đã sao chép mã nội dung chuyển khoản");
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error("Không thể sao chép tự động, vui lòng bôi đen và sao chép");
    }
  };

  const handleRefreshPaymentStatus = async () => {
    if (!activePayment?._id) {
      return;
    }
    setIsCheckingStatus(true);
    try {
      const latest = await paymentApi.getById(activePayment._id);
      if (latest) {
        setCreatedBankPayment(latest);
        const linkedInvoiceId =
          invoice?._id || latest.invoiceId?._id || latest.invoiceId;
        invalidateFinanceQueries(linkedInvoiceId);

        if (latest.paymentStatus === "completed") {
          toast.success("Giao dịch chuyển khoản đã được kế toán xác nhận");
        } else if (latest.paymentStatus === "failed") {
          toast.error("Giao dịch thanh toán không thành công");
        } else {
          toast.info("Giao dịch vẫn đang chờ kế toán đối soát");
        }
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Không thể kiểm tra trạng thái"));
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const onSubmit = (values) => {
    if (!invoice?._id) {
      return;
    }
    if (
      values.paymentMethod === "wallet_balance" &&
      Number(values.paymentAmount) > safeWalletBalance
    ) {
      toast.error("Số dư ví không đủ để thực hiện thanh toán này");
      return;
    }

    payMutation.mutate({
      payload: {
        invoiceId: invoice._id,
        paymentAmount: Number(values.paymentAmount),
        paymentMethod: values.paymentMethod,
        ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
      },
      key: idempotencyKey,
    });
  };

  const paymentStatusMeta = activePayment
    ? PAYMENT_TX_STATUS_META[activePayment.paymentStatus] || {
        label: activePayment.paymentStatus,
        tone: "neutral",
      }
    : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        activePayment
          ? `Hướng dẫn chuyển khoản ${activePayment.paymentCode || ""}`
          : `Thanh toán hóa đơn ${invoice?.invoiceCode || ""}`
      }
      description={
        activePayment
          ? "Chuyển khoản đúng số tiền và giữ nguyên mã thanh toán trong nội dung chuyển khoản để kế toán đối soát."
          : "Chọn thanh toán trực tiếp từ số dư ví hoặc tạo mã VietQR chuyển khoản ngân hàng."
      }
      size="md"
      footer={
        activePayment ? (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={handleRefreshPaymentStatus}
              isLoading={isCheckingStatus}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Kiểm tra trạng thái
            </Button>
            <Button type="button" onClick={handleClose}>
              Đóng
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={handleClose}
              disabled={payMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              form="pay-invoice-form"
              isLoading={payMutation.isPending}
              disabled={availableAmount <= 0 || isInsufficientWallet}
            >
              {selectedMethod === "wallet_balance"
                ? "Thanh toán bằng ví"
                : "Tạo mã VietQR"}
            </Button>
          </>
        )
      }
    >
      {activePayment ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-4 py-3">
            <div>
              <p className="text-xs text-ink-muted">Trạng thái giao dịch</p>
              <p className="mt-0.5 text-sm font-semibold text-ink-primary">
                {activePayment.paymentCode}
              </p>
            </div>
            {paymentStatusMeta && (
              <Badge tone={paymentStatusMeta.tone}>
                {paymentStatusMeta.label}
              </Badge>
            )}
          </div>

          {activePayment.qrCodeUrl &&
            activePayment.paymentStatus === "pending" && (
              <div className="flex flex-col items-center rounded-xl border border-border-subtle bg-white p-4 text-center">
                <img
                  src={activePayment.qrCodeUrl}
                  alt={`Mã VietQR thanh toán ${activePayment.paymentCode}`}
                  width={260}
                  height={260}
                  className="h-65 w-65 rounded-lg object-contain"
                />
                <p className="mt-2 text-xs text-ink-muted">
                  Quét mã bằng ứng dụng ngân hàng để điền sẵn số tiền và nội
                  dung.
                </p>
              </div>
            )}

          <dl className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface text-sm">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Số tiền cần chuyển</dt>
              <dd className="font-bold text-ink-primary">
                {formatCurrency(activePayment.paymentAmount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Nội dung chuyển khoản</dt>
              <dd className="flex items-center gap-2">
                <code className="rounded bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-ink-primary">
                  {activePayment.paymentCode}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyPaymentCode(activePayment.paymentCode)
                  }
                  aria-label="Sao chép mã nội dung chuyển khoản"
                  className="inline-flex h-8 items-center gap-1 rounded-md border border-border-subtle bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
                >
                  {copiedCode ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-emerald-600"
                        aria-hidden="true"
                      />
                      <span>Đã chép</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sao chép</span>
                    </>
                  )}
                </button>
              </dd>
            </div>
          </dl>

          {activePayment.paymentStatus === "pending" && (
            <p className="text-xs text-ink-secondary">
              {activePayment.purpose === "wallet_top_up"
                ? "Yêu cầu nạp tiền đang chờ kế toán xác nhận để cộng vào số dư ví Movra. Bạn có thể đóng hộp thoại này và mở lại mã QR bất cứ lúc nào tại mục Lịch sử thanh toán."
                : "Khoản thanh toán đang được tạm giữ trên hóa đơn cho tới khi kế toán xác nhận nhận tiền. Bạn có thể đóng hộp thoại này và mở lại mã QR bất cứ lúc nào tại mục Lịch sử thanh toán."}
            </p>
          )}
        </div>
      ) : (
        <form
          id="pay-invoice-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-5"
          noValidate
        >
          {/* Invoice Balance Summary */}
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-muted p-4 text-sm">
            <div>
              <p className="text-xs text-ink-muted">Còn có thể thanh toán</p>
              <p className="mt-0.5 text-base font-bold text-ink-primary">
                {formatCurrency(availableAmount)}
              </p>
            </div>
            <div>
              <p className="text-xs text-ink-muted">Số dư ví hiện tại</p>
              <p className="mt-0.5 text-base font-bold text-brand-700">
                {formatCurrency(safeWalletBalance)}
              </p>
            </div>
          </div>

          {/* Payment Method */}
          <fieldset className="space-y-2.5">
            <legend className="text-sm font-medium text-ink-primary">
              Phương thức thanh toán *
            </legend>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
                  selectedMethod === "wallet_balance"
                    ? "border-brand-600 bg-brand-50/60"
                    : "border-border-subtle bg-surface hover:bg-surface-muted",
                )}
              >
                <input
                  type="radio"
                  value="wallet_balance"
                  className="mt-1 h-4 w-4 accent-brand-600"
                  {...register("paymentMethod")}
                />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                    <Wallet
                      className="h-4 w-4 text-brand-600"
                      aria-hidden="true"
                    />
                    Số dư ví
                  </span>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Trừ trực tiếp từ ví Movra và ghi nhận hoàn tất ngay.
                  </p>
                </div>
              </label>

              <label
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
                  selectedMethod === "bank"
                    ? "border-brand-600 bg-brand-50/60"
                    : "border-border-subtle bg-surface hover:bg-surface-muted",
                )}
              >
                <input
                  type="radio"
                  value="bank"
                  className="mt-1 h-4 w-4 accent-brand-600"
                  {...register("paymentMethod")}
                />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                    <Building2
                      className="h-4 w-4 text-brand-600"
                      aria-hidden="true"
                    />
                    Chuyển khoản VietQR
                  </span>
                  <p className="mt-0.5 text-xs text-ink-secondary">
                    Tạo mã QR chuyển khoản, chờ kế toán đối soát xác nhận.
                  </p>
                </div>
              </label>
            </div>
            {errors.paymentMethod?.message && (
              <p className="text-xs font-medium text-danger">
                {errors.paymentMethod.message}
              </p>
            )}
          </fieldset>

          {/* Amount */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-ink-primary">
                Số tiền thanh toán (VND) *
              </span>
              {availableAmount > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setValue("paymentAmount", availableAmount, {
                      shouldValidate: true,
                    })
                  }
                  className="text-xs font-semibold text-brand-700 hover:underline"
                >
                  Điền toàn bộ ({formatCurrency(availableAmount)})
                </button>
              )}
            </div>
            <Input
              aria-label="Số tiền thanh toán (VND)"
              type="number"
              min="1"
              max={availableAmount || undefined}
              step="1"
              placeholder="Nhập số tiền nguyên dương"
              error={errors.paymentAmount?.message}
              {...register("paymentAmount")}
            />
          </div>

          {isInsufficientWallet && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <p>
                Số dư ví hiện tại ({formatCurrency(safeWalletBalance)}) không đủ
                cho khoản thanh toán này. Bạn có thể nhập số tiền nhỏ hơn, nạp
                thêm tiền vào ví, hoặc chuyển sang Chuyển khoản VietQR.
              </p>
            </div>
          )}

          <Textarea
            label="Ghi chú (tùy chọn)"
            rows={2}
            placeholder="Ví dụ: Thanh toán đợt 1 theo hợp đồng..."
            error={errors.notes?.message}
            {...register("notes")}
          />
        </form>
      )}
    </Modal>
  );
}
