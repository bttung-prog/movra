import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Copy, Info, RefreshCw } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import Input from "@/components/common/Input";
import Modal from "@/components/common/Modal";
import Select from "@/components/common/Select";
import Textarea from "@/components/common/Textarea";
import { paymentApi } from "@/features/customer/api/paymentApi";
import { walletApi } from "@/features/customer/api/walletApi";
import {
  PAYMENT_TX_STATUS_META,
  TOP_UP_METHOD_OPTIONS,
} from "@/features/customer/constants/financeStatus";
import { walletTopUpSchema } from "@/features/customer/schemas/financeSchema";
import { generateIdempotencyKey, getApiErrorMessage } from "@/lib/axios";
import { formatCurrency } from "@/lib/formatters";

export default function WalletTopUpModal({
  isOpen,
  onClose,
  currentBalance = 0,
}) {
  const queryClient = useQueryClient();
  const [createdPayment, setCreatedPayment] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey(),
  );

  const handleClose = () => {
    setCreatedPayment(null);
    setCopiedCode(false);
    setIdempotencyKey(generateIdempotencyKey());
    onClose();
  };

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(walletTopUpSchema),
    defaultValues: {
      amount: "",
      paymentMethod: "bank",
      transactionReference: "",
      notes: "",
    },
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    reset({
      amount: "",
      paymentMethod: "bank",
      transactionReference: "",
      notes: "",
    });
  }, [isOpen, reset]);

  const selectedMethod = useWatch({ control, name: "paymentMethod" });

  const invalidateWalletQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["customer", "payments"] });
    queryClient.invalidateQueries({
      queryKey: ["customer", "wallet-transactions"],
    });
    queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
  };

  const topUpMutation = useMutation({
    mutationFn: ({ payload, key }) => walletApi.topUp(payload, key),
    onSuccess: (result, variables) => {
      invalidateWalletQueries();

      const payment = result?.payment ?? null;
      const shouldShowInstructions =
        payment &&
        (payment.paymentMethod === "bank" || !variables.hasManualRef);

      if (shouldShowInstructions) {
        toast.info(
          payment.paymentMethod === "bank"
            ? "Đã tạo yêu cầu nạp ví. Quét mã VietQR và giữ đúng nội dung chuyển khoản."
            : "Đã tạo yêu cầu nạp ví. Sao chép mã giao dịch làm nội dung chuyển tiền qua ví điện tử.",
        );
        setCreatedPayment(payment);
        return;
      }

      const code = payment?.paymentCode;
      toast.success(
        code
          ? `Đã gửi yêu cầu nạp ví (${code}). Số dư sẽ được cộng sau khi kế toán xác nhận.`
          : "Đã gửi yêu cầu nạp ví. Số dư sẽ được cộng sau khi kế toán xác nhận.",
      );
      handleClose();
    },
    onError: (err) => {
      setIdempotencyKey(generateIdempotencyKey());
      toast.error(getApiErrorMessage(err, "Không thể gửi yêu cầu nạp tiền"));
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
    if (!createdPayment?._id) {
      return;
    }
    setIsCheckingStatus(true);
    try {
      const latest = await paymentApi.getById(createdPayment._id);
      if (latest) {
        setCreatedPayment(latest);
        invalidateWalletQueries();

        if (latest.paymentStatus === "completed") {
          toast.success(
            "Yêu cầu nạp ví đã được kế toán xác nhận và cộng vào số dư ví",
          );
        } else if (latest.paymentStatus === "failed") {
          toast.error("Yêu cầu nạp ví không thành công");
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
    const cleanRef =
      values.paymentMethod === "e_wallet"
        ? values.transactionReference?.trim() || ""
        : "";

    topUpMutation.mutate({
      payload: {
        amount: Number(values.amount),
        paymentMethod: values.paymentMethod,
        ...(cleanRef ? { transactionReference: cleanRef } : {}),
        ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
      },
      key: idempotencyKey,
      hasManualRef: Boolean(cleanRef),
    });
  };

  const paymentStatusMeta = createdPayment
    ? PAYMENT_TX_STATUS_META[createdPayment.paymentStatus] || {
        label: createdPayment.paymentStatus,
        tone: "neutral",
      }
    : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        createdPayment
          ? `Hướng dẫn nạp ví ${createdPayment.paymentCode || ""}`
          : "Tạo yêu cầu nạp tiền vào ví"
      }
      description={
        createdPayment
          ? "Chuyển đúng số tiền và giữ nguyên mã giao dịch trong nội dung chuyển tiền để kế toán đối soát cộng ví."
          : "Chọn số tiền và phương thức nạp để tạo mã VietQR hoặc gửi yêu cầu đối soát cộng vào ví Movra."
      }
      size="md"
      footer={
        createdPayment ? (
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
              disabled={topUpMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              type="submit"
              form="wallet-topup-form"
              isLoading={topUpMutation.isPending}
            >
              {selectedMethod === "bank"
                ? "Tạo mã VietQR"
                : "Tạo yêu cầu nạp tiền"}
            </Button>
          </>
        )
      }
    >
      {createdPayment ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted px-4 py-3">
            <div>
              <p className="text-xs text-ink-muted">Trạng thái yêu cầu</p>
              <p className="mt-0.5 text-sm font-semibold text-ink-primary">
                {createdPayment.paymentCode}
              </p>
            </div>
            {paymentStatusMeta && (
              <Badge tone={paymentStatusMeta.tone}>
                {paymentStatusMeta.label}
              </Badge>
            )}
          </div>

          {createdPayment.qrCodeUrl &&
            createdPayment.paymentStatus === "pending" && (
              <div className="flex flex-col items-center rounded-xl border border-border-subtle bg-white p-4 text-center">
                <img
                  src={createdPayment.qrCodeUrl}
                  alt={`Mã VietQR nạp ví ${createdPayment.paymentCode}`}
                  width={260}
                  height={260}
                  className="h-65 w-65 rounded-lg object-contain"
                />
                <p className="mt-2 text-xs text-ink-muted">
                  Quét mã bằng ứng dụng ngân hàng để điền sẵn số tiền và nội
                  dung chuyển khoản.
                </p>
              </div>
            )}

          <dl className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface text-sm">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Số tiền cần chuyển</dt>
              <dd className="font-bold text-ink-primary">
                {formatCurrency(createdPayment.paymentAmount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Nội dung chuyển tiền</dt>
              <dd className="flex items-center gap-2">
                <code className="rounded bg-surface-muted px-2 py-0.5 font-mono text-xs font-semibold text-ink-primary">
                  {createdPayment.paymentCode}
                </code>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyPaymentCode(createdPayment.paymentCode)
                  }
                  aria-label="Sao chép mã nội dung chuyển tiền"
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

          {createdPayment.paymentStatus === "pending" && (
            <>
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <p>
                  <strong>Lưu ý quan trọng:</strong> Vui lòng ghi{" "}
                  <strong>chính xác</strong> nội dung chuyển tiền là{" "}
                  <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-semibold text-amber-950">
                    {createdPayment.paymentCode}
                  </code>{" "}
                  (không thêm hoặc sửa ký tự) để kế toán đối soát và cộng tiền
                  vào ví đúng hạn.
                </p>
              </div>

              <p className="text-xs text-ink-secondary">
                Số dư ví Movra sẽ được cộng sau khi kế toán xác nhận nhận tiền.
                {createdPayment.qrCodeUrl
                  ? " Bạn có thể đóng hộp thoại này và mở lại mã VietQR bất cứ lúc nào tại mục Lịch sử thanh toán."
                  : " Bạn có thể theo dõi trạng thái duyệt tại mục Lịch sử thanh toán."}
              </p>
            </>
          )}
        </div>
      ) : (
        <form
          id="wallet-topup-form"
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4"
          noValidate
        >
          <div className="flex items-center justify-between rounded-xl bg-surface-muted px-4 py-3 text-sm">
            <span className="text-ink-secondary">Số dư ví hiện tại</span>
            <span className="font-bold text-ink-primary">
              {formatCurrency(currentBalance)}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Số tiền nạp (VND) *"
              type="number"
              min="1"
              step="1"
              placeholder="Ví dụ: 5000000"
              error={errors.amount?.message}
              {...register("amount")}
            />

            <Select
              label="Phương thức chuyển tiền *"
              options={TOP_UP_METHOD_OPTIONS}
              error={errors.paymentMethod?.message}
              {...register("paymentMethod")}
            />
          </div>

          {selectedMethod === "e_wallet" && (
            <Input
              label="Mã tham chiếu giao dịch (tùy chọn)"
              placeholder="Nhập mã giao dịch ví điện tử nếu đã chuyển trước"
              hint="Bỏ trống nếu bạn chưa chuyển tiền: hệ thống sẽ tạo mã nội dung chuyển tiền sau khi gửi."
              error={errors.transactionReference?.message}
              {...register("transactionReference")}
            />
          )}

          <Textarea
            label="Ghi chú (tùy chọn)"
            rows={2}
            placeholder="Ví dụ: Nạp ví thanh toán cước tháng này..."
            error={errors.notes?.message}
            {...register("notes")}
          />

          <div className="flex items-start gap-2.5 rounded-lg border border-brand-200 bg-brand-50/70 p-3 text-xs text-brand-900">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
              aria-hidden="true"
            />
            <p>
              {selectedMethod === "bank" ? (
                <>
                  Hệ thống sẽ tạo mã <strong>VietQR</strong> kèm nội dung chuyển
                  khoản tự động. Số dư sẽ được cộng ngay khi kế toán xác nhận
                  nhận tiền.
                </>
              ) : (
                <>
                  Yêu cầu nạp tiền sẽ ở trạng thái{" "}
                  <strong>Chờ xác nhận</strong> cho đến khi kế toán xác nhận.
                  Bạn có thể theo dõi trạng thái duyệt trong mục{" "}
                  <strong>Lịch sử thanh toán</strong>.
                </>
              )}
            </p>
          </div>
        </form>
      )}
    </Modal>
  );
}
