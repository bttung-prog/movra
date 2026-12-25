import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Image as ImageIcon,
  MapPin,
  Package,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import ErrorState from "@/components/common/ErrorState";
import Modal from "@/components/common/Modal";
import { SkeletonBlock } from "@/components/common/Skeleton";
import {
  CANCELLABLE_ORDER_STATUSES,
  FAILURE_REASON_TYPE_LABELS,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  PAYMENT_TERMS_LABELS,
  SERVICE_TYPE_LABELS,
  SHIPPING_MODE_LABELS,
} from "@/constants/orderStatus";
import { orderApi } from "@/features/customer/api/orderApi";
import CancelOrderModal from "@/features/customer/components/CancelOrderModal";
import OrderFeedbackCard from "@/features/customer/components/OrderFeedbackCard";
import TrackingTimeline from "@/features/customer/components/TrackingTimeline";
import { CUSTOMER_ROUTES } from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
  resolveBackendAssetUrl,
} from "@/lib/formatters";

export default function OrderDetailPage() {
  const { orderId } = useParams();
  const queryClient = useQueryClient();
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [podPreviewOpen, setPodPreviewOpen] = useState(false);

  const {
    data: order,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["customer", "order", orderId],
    queryFn: () => orderApi.getById(orderId),
    enabled: Boolean(orderId),
  });

  const { data: trackingData, isLoading: isLoadingLogs } = useQuery({
    queryKey: ["customer", "order", orderId, "tracking-logs"],
    queryFn: () => orderApi.getTrackingLogs(orderId, { page: 1, limit: 50 }),
    enabled: Boolean(order?._id),
  });

  const { data: failuresData } = useQuery({
    queryKey: ["customer", "order", orderId, "failure-reasons"],
    queryFn: () => orderApi.getFailureReasons(orderId, { page: 1, limit: 20 }),
    enabled: Boolean(order?._id),
  });

  const cancelMutation = useMutation({
    mutationFn: (payload) => orderApi.cancel(orderId, payload),
    onSuccess: () => {
      toast.success("Đã hủy đơn hàng thành công");
      queryClient.invalidateQueries({
        queryKey: ["customer", "order", orderId],
      });
      queryClient.invalidateQueries({ queryKey: ["customer", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
      setCancelModalOpen(false);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể hủy đơn hàng"));
    },
  });

  if (isLoading) {
    return (
      <div
        aria-busy="true"
        aria-label="Đang tải chi tiết đơn hàng"
        className="space-y-6"
      >
        <SkeletonBlock className="h-8 w-56" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <SkeletonBlock className="h-44 w-full rounded-xl" />
            <SkeletonBlock className="h-44 w-full rounded-xl" />
          </div>
          <div className="space-y-4 lg:col-span-5">
            <SkeletonBlock className="h-52 w-full rounded-xl" />
            <SkeletonBlock className="h-64 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="space-y-4">
        <Link
          to={CUSTOMER_ROUTES.ORDERS}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-brand-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quay lại danh sách đơn hàng
        </Link>
        <ErrorState
          title="Không thể tải thông tin đơn hàng"
          message={getApiErrorMessage(
            error,
            "Đơn hàng không tồn tại hoặc bạn không có quyền xem.",
          )}
          onRetry={refetch}
        />
      </div>
    );
  }

  const statusMeta = ORDER_STATUS_META[order.status] || {
    label: order.status,
    tone: "neutral",
  };
  const paymentMeta = PAYMENT_STATUS_META[order.paymentStatus] || {
    label: order.paymentStatus,
    tone: "neutral",
  };
  const canCancel = CANCELLABLE_ORDER_STATUSES.includes(order.status);
  const podImageSrc = resolveBackendAssetUrl(order.podImageUrl);
  const trackingLogs = trackingData?.logs ?? [];
  const failureLogs = failuresData?.logs ?? [];
  const categoryName =
    typeof order.goodCategory === "object"
      ? order.goodCategory?.goodsCategoryName
      : "-";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link
            to={CUSTOMER_ROUTES.ORDERS}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-brand-700"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại danh sách đơn hàng
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              {order.orderCode}
            </h1>
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            <Badge tone={paymentMeta.tone}>{paymentMeta.label}</Badge>
          </div>

          <p className="mt-1 text-sm text-ink-secondary">
            Tạo lúc {formatDateTime(order.createdAt)} ·{" "}
            {SERVICE_TYPE_LABELS[order.type] || order.type} ·{" "}
            {SHIPPING_MODE_LABELS[order.shippingMode] || order.shippingMode}
          </p>
        </div>

        {canCancel && (
          <Button
            variant="outline"
            onClick={() => setCancelModalOpen(true)}
            className="border-red-200 text-danger hover:bg-red-50"
          >
            <XCircle className="h-4 w-4" aria-hidden="true" />
            Hủy đơn hàng
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-6 lg:col-span-7">
          {/* Sender & Recipient */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              <MapPin className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Thông tin giao nhận
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div className="space-y-1 text-sm">
                <p className="text-xs font-semibold text-ink-muted">
                  NGƯỜI GỬI
                </p>
                <p className="font-semibold text-ink-primary">
                  {order.senderName}
                </p>
                <p className="text-ink-secondary">{order.senderPhone}</p>
                <p className="leading-relaxed text-ink-secondary">
                  {order.senderAddress}
                </p>
              </div>

              <div className="space-y-1 text-sm">
                <p className="text-xs font-semibold text-ink-muted">
                  NGƯỜI NHẬN
                </p>
                <p className="font-semibold text-ink-primary">
                  {order.recipientName}
                </p>
                <p className="text-ink-secondary">{order.recipientPhone}</p>
                <p className="leading-relaxed text-ink-secondary">
                  {order.recipientAddress}
                </p>
              </div>
            </div>

            {order.totalDistanceKm > 0 && (
              <p className="mt-4 border-t border-border-subtle pt-3 text-xs text-ink-secondary">
                Tổng quãng đường ước tính:{" "}
                <strong className="text-ink-primary">
                  {formatNumber(order.totalDistanceKm)} km
                </strong>
              </p>
            )}
          </section>

          {/* Cargo Details */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              <Package className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Thông tin kiện hàng
            </h2>

            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs text-ink-muted">Loại hàng hóa</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {categoryName || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Khối lượng / kiện</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {formatNumber(order.weight)} kg
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Số lượng kiện</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {order.quantity} kiện
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Kích thước (cm)</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {order.length} × {order.width} × {order.height}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Thể tích / kiện</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {formatNumber(order.volume)} cm³
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Số lần thử giao</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {order.deliveryAttempts || 0} / 3
                </dd>
              </div>
            </dl>

            {order.notes && (
              <div className="mt-4 rounded-lg bg-surface-muted px-3.5 py-2.5 text-sm text-ink-secondary">
                <span className="font-medium text-ink-primary">Ghi chú: </span>
                {order.notes}
              </div>
            )}
          </section>

          {/* POD Section */}
          {(podImageSrc ||
            order.deliveredAt ||
            order.recipientReceivedName) && (
            <section className="rounded-xl border border-border-subtle bg-surface p-5">
              <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
                <ImageIcon
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
                Bằng chứng giao hàng (POD)
              </h2>

              <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-start">
                {podImageSrc && (
                  <button
                    type="button"
                    onClick={() => setPodPreviewOpen(true)}
                    className="overflow-hidden rounded-lg border border-border-subtle focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
                    aria-label="Phóng to ảnh bằng chứng giao hàng"
                  >
                    <img
                      src={podImageSrc}
                      alt={`Ảnh bằng chứng giao hàng đơn ${order.orderCode}`}
                      width={160}
                      height={120}
                      className="h-30 w-40 object-cover transition-transform hover:scale-105"
                    />
                  </button>
                )}

                <dl className="space-y-2 text-sm">
                  {order.deliveredAt && (
                    <div>
                      <dt className="text-xs text-ink-muted">
                        Thời gian giao thành công
                      </dt>
                      <dd className="font-medium text-ink-primary">
                        {formatDateTime(order.deliveredAt)}
                      </dd>
                    </div>
                  )}
                  {order.recipientReceivedName && (
                    <div>
                      <dt className="text-xs text-ink-muted">
                        Người ký nhận thực tế
                      </dt>
                      <dd className="font-medium text-ink-primary">
                        {order.recipientReceivedName}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            </section>
          )}

          {/* Failure Reasons History */}
          {failureLogs.length > 0 && (
            <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-5">
              <div className="flex items-start gap-2.5 border-b border-amber-200 pb-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="text-base font-semibold text-ink-primary">
                    Lịch sử giao/lấy không thành công ({failureLogs.length})
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Đơn giao thất bại đủ 3 lần trên chặng giao sẽ tự động chuyển
                    sang trạng thái hoàn hàng.
                  </p>
                </div>
              </div>

              <ul className="mt-3 space-y-3">
                {failureLogs.map((item) => (
                  <li
                    key={item._id}
                    className="rounded-lg border border-amber-200/80 bg-white p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        {FAILURE_REASON_TYPE_LABELS[item.failureReasonType] ||
                          item.failureReasonType}
                      </span>
                      <span className="text-xs text-ink-muted">
                        {formatDateTime(item.createdAt)}
                      </span>
                    </div>
                    {item.failureReasonDescription && (
                      <p className="mt-1 text-ink-secondary">
                        {item.failureReasonDescription}
                      </p>
                    )}
                    {item.address && (
                      <p className="mt-1 text-xs text-ink-muted">
                        Vị trí ghi nhận: {item.address}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Customer Feedback for Delivered Orders */}
          <OrderFeedbackCard order={order} />
        </div>

        {/* Right Column */}
        <div className="space-y-6 lg:col-span-5">
          {/* Financial Summary */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              Chi tiết cước phí & COD
            </h2>

            <dl className="mt-4 space-y-2.5 text-sm">
              {Number(order.shippingFeeBeforeDiscount) > 0 &&
                Number(order.discountAmount) > 0 && (
                  <>
                    <div className="flex justify-between gap-4">
                      <dt className="text-ink-secondary">
                        Cước trước chiết khấu
                      </dt>
                      <dd className="font-medium text-ink-primary">
                        {formatCurrency(order.shippingFeeBeforeDiscount)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 text-emerald-700">
                      <dt>
                        Chiết khấu hợp đồng (
                        {formatNumber(order.discountRateApplied)}%)
                      </dt>
                      <dd className="font-medium">
                        -{formatCurrency(order.discountAmount)}
                      </dd>
                    </div>
                  </>
                )}

              <div className="flex justify-between gap-4">
                <dt className="text-ink-secondary">Cước vận chuyển</dt>
                <dd className="font-semibold text-ink-primary">
                  {formatCurrency(order.shippingFee)}
                </dd>
              </div>

              <div className="flex justify-between gap-4">
                <dt className="text-ink-secondary">Cước đã thanh toán</dt>
                <dd className="font-medium text-ink-primary">
                  {formatCurrency(order.shippingFeePaidAmount)}
                </dd>
              </div>

              <div className="flex justify-between gap-4">
                <dt className="text-ink-secondary">Điều khoản thanh toán</dt>
                <dd className="font-medium text-ink-primary">
                  {PAYMENT_TERMS_LABELS[order.paymentTerms] ||
                    order.paymentTerms}
                </dd>
              </div>

              <div className="border-t border-border-subtle pt-2.5">
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-secondary">Tiền thu hộ COD</dt>
                  <dd className="font-semibold text-ink-primary">
                    {formatCurrency(order.codAmount)}
                  </dd>
                </div>
                {Number(order.codAmount) > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <Badge tone={order.codCollected ? "success" : "neutral"}>
                      {order.codCollected ? "Đã thu hộ COD" : "Chưa thu COD"}
                    </Badge>
                    <Badge tone={order.codSettled ? "info" : "neutral"}>
                      {order.codSettled
                        ? "Đã đối soát COD"
                        : "Chưa đối soát COD"}
                    </Badge>
                  </div>
                )}
              </div>

              <div className="flex justify-between gap-4 border-t border-border-subtle pt-3 text-base font-bold text-ink-primary">
                <dt>Tổng giá trị (Cước + COD)</dt>
                <dd className="text-brand-700">
                  {formatCurrency(order.totalAmount)}
                </dd>
              </div>
            </dl>
          </section>

          {/* Tracking Timeline */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="mb-4 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              Hành trình vận đơn
            </h2>

            {isLoadingLogs ? (
              <div className="space-y-3">
                <SkeletonBlock className="h-12 w-full" />
                <SkeletonBlock className="h-12 w-full" />
              </div>
            ) : (
              <TrackingTimeline logs={trackingLogs} />
            )}
          </section>
        </div>
      </div>

      <CancelOrderModal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        order={order}
        isSubmitting={cancelMutation.isPending}
        onConfirm={(payload) => cancelMutation.mutate(payload)}
      />

      {podImageSrc && (
        <Modal
          isOpen={podPreviewOpen}
          onClose={() => setPodPreviewOpen(false)}
          size="lg"
          title={`Ảnh giao hàng đơn ${order.orderCode}`}
        >
          <img
            src={podImageSrc}
            alt={`Ảnh bằng chứng giao hàng đơn ${order.orderCode}`}
            width={800}
            height={600}
            className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain"
          />
        </Modal>
      )}
    </div>
  );
}
