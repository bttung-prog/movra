import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Clock,
  CreditCard,
  Package,
  QrCode,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import ErrorState from "@/components/common/ErrorState";
import { SkeletonBlock } from "@/components/common/Skeleton";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  PAYMENT_TERMS_LABELS,
} from "@/constants/orderStatus";
import { customerApi } from "@/features/customer/api/customerApi";
import { invoiceApi } from "@/features/customer/api/invoiceApi";
import { paymentApi } from "@/features/customer/api/paymentApi";
import PayInvoiceModal from "@/features/customer/components/PayInvoiceModal";
import {
  INVOICE_STATUS_META,
  PAYABLE_INVOICE_STATUSES,
} from "@/features/customer/constants/financeStatus";
import {
  CUSTOMER_ROUTES,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDate, formatNumber } from "@/lib/formatters";

export default function InvoiceDetailPage() {
  const { invoiceId } = useParams();
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedQrPayment, setSelectedQrPayment] = useState(null);
  const [nowMs] = useState(() => Date.now());

  const {
    data: invoice,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["customer", "invoice", invoiceId],
    queryFn: () => invoiceApi.getById(invoiceId),
    enabled: Boolean(invoiceId),
  });

  const { data: customerProfile } = useQuery({
    queryKey: ["customer", "me"],
    queryFn: customerApi.getMe,
  });

  const hasPendingAmount = Number(invoice?.pendingAmount || 0) > 0;
  const { data: pendingPaymentsData } = useQuery({
    queryKey: ["customer", "payments", "pending-bank", invoiceId],
    queryFn: () =>
      paymentApi.getMyPayments({
        paymentStatus: "pending",
        paymentMethod: "bank",
        limit: 100,
      }),
    enabled: Boolean(invoice?._id && hasPendingAmount),
  });

  const invoicePendingPayments = (pendingPaymentsData?.payments ?? []).filter(
    (payment) => {
      const paymentInvoiceId =
        payment.invoiceId?._id || payment.invoiceId || null;
      return (
        paymentInvoiceId && String(paymentInvoiceId) === String(invoice?._id)
      );
    },
  );

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <SkeletonBlock className="h-5 w-44" />
        <SkeletonBlock className="h-12 w-80" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SkeletonBlock className="h-80 lg:col-span-8" />
          <SkeletonBlock className="h-80 lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (isError || !invoice) {
    return (
      <div className="space-y-4">
        <Link
          to={CUSTOMER_ROUTES.INVOICES}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quay lại danh sách hóa đơn
        </Link>
        <ErrorState
          title="Không thể tải chi tiết hóa đơn"
          message={getApiErrorMessage(
            error,
            "Hóa đơn không tồn tại hoặc bạn không có quyền truy cập.",
          )}
          onRetry={refetch}
        />
      </div>
    );
  }

  const statusMeta = INVOICE_STATUS_META[invoice.status] || {
    label: invoice.status,
    tone: "neutral",
  };
  const pendingAmount = Number(invoice.pendingAmount || 0);
  const remainingAmount = Number(invoice.remainingAmount || 0);
  const availableAmount = Math.max(0, remainingAmount - pendingAmount);
  const canPay =
    PAYABLE_INVOICE_STATUSES.includes(invoice.status) && availableAmount > 0;
  const isOverdue =
    invoice.status === "overdue" ||
    (["issued", "partially_paid"].includes(invoice.status) &&
      invoice.dueDate &&
      new Date(invoice.dueDate).getTime() < nowMs);

  const linkedOrders = Array.isArray(invoice.orderIds)
    ? invoice.orderIds.filter((item) => item && typeof item === "object")
    : [];
  const items = Array.isArray(invoice.items) ? invoice.items : [];

  const companyName =
    invoice.companyName || invoice.customerId?.companyName || "-";
  const taxCode = invoice.taxCode || invoice.customerId?.taxCode || "-";
  const companyAddress =
    invoice.companyAddress || invoice.customerId?.companyAddress || "-";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link
            to={CUSTOMER_ROUTES.INVOICES}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-brand-700"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại danh sách hóa đơn
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              {invoice.invoiceCode}
            </h1>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          <p className="mt-1 text-sm text-ink-secondary">
            Ngày phát hành: {formatDate(invoice.issueDate || invoice.createdAt)}{" "}
            | Hạn thanh toán: {formatDate(invoice.dueDate)}
          </p>
        </div>

        {canPay && (
          <Button type="button" onClick={() => setPayModalOpen(true)}>
            <CreditCard className="h-4 w-4" aria-hidden="true" />
            Thanh toán hóa đơn
          </Button>
        )}
      </div>

      {/* Alerts */}
      {isOverdue && remainingAmount > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/70 p-4 text-sm text-red-900">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-danger"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Hóa đơn đã quá hạn thanh toán</p>
            <p className="mt-0.5 text-xs text-red-800/90">
              Vui lòng hoàn tất số tiền còn lại (
              {formatCurrency(remainingAmount)}) để tránh ảnh hưởng hạn mức công
              nợ khi tạo đơn hàng mới.
            </p>
          </div>
        </div>
      )}

      {pendingAmount > 0 && (
        <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <Clock
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">
                  Có {formatCurrency(pendingAmount)} đang chờ kế toán xác nhận
                </p>
                <p className="mt-0.5 text-xs text-amber-900/80">
                  Khoản chuyển khoản này đã được tạm giữ trên hóa đơn. Nếu chưa
                  kịp quét mã, bạn có thể mở lại mã VietQR ngay bên dưới.
                </p>
              </div>
            </div>
            <Link
              to={CUSTOMER_ROUTES.PAYMENTS}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-white px-3.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100"
            >
              Lịch sử thanh toán
            </Link>
          </div>

          {invoicePendingPayments.length > 0 && (
            <div className="divide-y divide-amber-200/80 border-t border-amber-200/80 pt-2">
              {invoicePendingPayments.map((payment) => (
                <div
                  key={payment._id}
                  className="flex flex-col gap-2 py-2 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <code className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-amber-950">
                      {payment.paymentCode}
                    </code>
                    <span className="font-semibold text-amber-950">
                      {formatCurrency(payment.paymentAmount)}
                    </span>
                    <span className="text-amber-900/80">
                      Chuyển khoản ngân hàng (chờ đối soát)
                    </span>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => setSelectedQrPayment(payment)}
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    Mở lại mã VietQR
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Line Items & Linked Orders */}
        <div className="space-y-6 lg:col-span-8">
          {/* Line Items */}
          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="border-b border-border-subtle px-5 py-4">
              <h2 className="text-base font-semibold text-ink-primary">
                Chi tiết khoản phí
              </h2>
            </div>

            {items.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-muted">
                Hóa đơn được tổng hợp trực tiếp từ cước vận chuyển của các đơn
                hàng liên kết bên dưới.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-135 border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                      <th className="px-5 py-3">Diễn giải</th>
                      <th className="px-4 py-3 text-right">SL</th>
                      <th className="px-4 py-3 text-right">Đơn giá</th>
                      <th className="px-5 py-3 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {items.map((item, idx) => (
                      <tr key={`${item.description}-${idx}`}>
                        <td className="px-5 py-3 text-ink-primary">
                          {item.description}
                        </td>
                        <td className="px-4 py-3 text-right text-ink-secondary">
                          {formatNumber(item.quantity)}
                        </td>
                        <td className="px-4 py-3 text-right text-ink-secondary">
                          {formatCurrency(item.unitPrice)}
                        </td>
                        <td className="px-5 py-3 text-right font-medium text-ink-primary">
                          {formatCurrency(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Linked Orders */}
          <section className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-5 py-4">
              <div className="flex items-center gap-2">
                <Package
                  className="h-4 w-4 text-brand-600"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-ink-primary">
                  Đơn hàng thuộc hóa đơn ({linkedOrders.length})
                </h2>
              </div>
            </div>

            {linkedOrders.length === 0 ? (
              <p className="px-5 py-6 text-sm text-ink-muted">
                Không có đơn hàng cụ thể nào được gắn trực tiếp với hóa đơn này.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-150 border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                      <th className="px-5 py-3">Mã đơn hàng</th>
                      <th className="px-4 py-3">Người nhận</th>
                      <th className="px-4 py-3 text-right">Cước vận chuyển</th>
                      <th className="px-4 py-3">Trạng thái đơn</th>
                      <th className="px-5 py-3">Thanh toán</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {linkedOrders.map((order) => {
                      const orderStatus = ORDER_STATUS_META[order.status] || {
                        label: order.status,
                        tone: "neutral",
                      };
                      const payStatus = PAYMENT_STATUS_META[
                        order.paymentStatus
                      ] || {
                        label: order.paymentStatus,
                        tone: "neutral",
                      };

                      return (
                        <tr
                          key={order._id}
                          className="transition-colors hover:bg-surface-muted/60"
                        >
                          <td className="px-5 py-3">
                            <Link
                              to={buildCustomerOrderDetailPath(order._id)}
                              className="font-semibold text-brand-700 hover:underline"
                            >
                              {order.orderCode}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-ink-primary">
                              {order.recipientName || "-"}
                            </p>
                            {order.recipientPhone && (
                              <p className="text-xs text-ink-muted">
                                {order.recipientPhone}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-medium text-ink-primary">
                            {formatCurrency(order.shippingFee)}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={orderStatus.tone}>
                              {orderStatus.label}
                            </Badge>
                          </td>
                          <td className="px-5 py-3">
                            <Badge tone={payStatus.tone}>
                              {payStatus.label}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {invoice.notes && (
            <section className="rounded-xl border border-border-subtle bg-surface p-5">
              <h2 className="text-sm font-semibold text-ink-primary">
                Ghi chú hóa đơn
              </h2>
              <p className="mt-1.5 text-sm whitespace-pre-wrap text-ink-secondary">
                {invoice.notes}
              </p>
            </section>
          )}
        </div>

        {/* Right Column: Totals & Company Info */}
        <div className="space-y-6 lg:col-span-4">
          {/* Totals & Payment Progress */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="text-base font-semibold text-ink-primary">
              Tổng hợp thanh toán
            </h2>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-secondary">Tạm tính</dt>
                <dd className="font-medium text-ink-primary">
                  {formatCurrency(invoice.subTotal)}
                </dd>
              </div>
              {Number(invoice.discount || 0) > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Giảm trừ / Chiết khấu</dt>
                  <dd className="font-medium text-emerald-700">
                    -{formatCurrency(invoice.discount)}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-ink-secondary">
                  Thuế VAT ({formatNumber(invoice.vatRate || 0)}%)
                </dt>
                <dd className="font-medium text-ink-primary">
                  {formatCurrency(invoice.tax)}
                </dd>
              </div>

              <div className="flex justify-between gap-3 border-t border-border-subtle pt-3 text-base font-bold text-ink-primary">
                <dt>Tổng cộng</dt>
                <dd>{formatCurrency(invoice.totalAmount)}</dd>
              </div>

              <div className="space-y-2 border-t border-border-subtle pt-3">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Đã thanh toán</dt>
                  <dd className="font-semibold text-emerald-700">
                    {formatCurrency(invoice.paidAmount)}
                  </dd>
                </div>
                {pendingAmount > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-secondary">Đang chờ đối soát</dt>
                    <dd className="font-semibold text-amber-700">
                      {formatCurrency(pendingAmount)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Còn phải trả</dt>
                  <dd className="font-bold text-ink-primary">
                    {formatCurrency(remainingAmount)}
                  </dd>
                </div>
                {pendingAmount > 0 && (
                  <div className="flex justify-between gap-3 text-xs">
                    <dt className="text-ink-muted">
                      Có thể thanh toán thêm ngay
                    </dt>
                    <dd className="font-semibold text-brand-700">
                      {formatCurrency(availableAmount)}
                    </dd>
                  </div>
                )}
              </div>
            </dl>

            {canPay && (
              <div className="mt-5 border-t border-border-subtle pt-4">
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => setPayModalOpen(true)}
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  Thanh toán ngay
                </Button>
              </div>
            )}
          </section>

          {/* Company & Billing Metadata */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex items-center gap-2">
              <Building2
                className="h-4 w-4 text-brand-600"
                aria-hidden="true"
              />
              <h2 className="text-base font-semibold text-ink-primary">
                Thông tin xuất hóa đơn
              </h2>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">Đơn vị nhận hóa đơn</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {companyName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Mã số thuế</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {taxCode}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Địa chỉ</dt>
                <dd className="mt-0.5 text-ink-secondary">{companyAddress}</dd>
              </div>
              <div className="border-t border-border-subtle pt-2.5">
                <dt className="text-xs text-ink-muted">
                  Điều khoản thanh toán
                </dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {PAYMENT_TERMS_LABELS[invoice.paymentTerms] ||
                    invoice.paymentTerms ||
                    "-"}
                </dd>
              </div>
              {invoice.billingPeriod?.fromDate &&
                invoice.billingPeriod?.toDate && (
                  <div>
                    <dt className="text-xs text-ink-muted">Kỳ cước</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {formatDate(invoice.billingPeriod.fromDate)} -{" "}
                      {formatDate(invoice.billingPeriod.toDate)}
                    </dd>
                  </div>
                )}
            </dl>
          </section>
        </div>
      </div>

      <PayInvoiceModal
        isOpen={payModalOpen || Boolean(selectedQrPayment)}
        onClose={() => {
          setPayModalOpen(false);
          setSelectedQrPayment(null);
        }}
        invoice={invoice}
        initialPayment={selectedQrPayment}
        walletBalance={
          customerProfile?.walletBalance ??
          invoice.customerId?.walletBalance ??
          0
        }
      />
    </div>
  );
}
