import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import ErrorState from "@/components/common/ErrorState";
import Modal from "@/components/common/Modal";
import { SkeletonBlock } from "@/components/common/Skeleton";
import { codSettlementApi } from "@/features/customer/api/codSettlementApi";
import {
  COD_PAYOUT_METHOD_LABELS,
  COD_SETTLEMENT_STATUS_META,
} from "@/features/customer/constants/financeStatus";
import { buildCustomerOrderDetailPath } from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDateTime } from "@/lib/formatters";

export default function CodSettlementDetailModal({ settlementId, onClose }) {
  const {
    data: settlement,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["customer", "cod-settlement", settlementId],
    queryFn: () => codSettlementApi.getById(settlementId),
    enabled: Boolean(settlementId),
  });

  const statusMeta = settlement
    ? COD_SETTLEMENT_STATUS_META[settlement.status] || {
        label: settlement.status,
        tone: "neutral",
      }
    : null;

  const order =
    settlement?.orderId && typeof settlement.orderId === "object"
      ? settlement.orderId
      : null;

  return (
    <Modal
      isOpen={Boolean(settlementId)}
      onClose={onClose}
      title={
        settlement
          ? `Chi tiết đối soát ${settlement.settlementCode}`
          : "Chi tiết phiên đối soát COD"
      }
      size="md"
      footer={
        <Button type="button" onClick={onClose}>
          Đóng
        </Button>
      }
    >
      {isLoading ? (
        <div className="space-y-3" aria-busy="true">
          <SkeletonBlock className="h-14 w-full" />
          <SkeletonBlock className="h-28 w-full" />
          <SkeletonBlock className="h-24 w-full" />
        </div>
      ) : isError || !settlement ? (
        <ErrorState
          title="Không thể tải chi tiết đối soát COD"
          message={getApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : (
        <div className="space-y-5">
          {/* Status & Payout Summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-muted px-4 py-3.5">
            <div>
              <p className="text-xs text-ink-muted">Số tiền thực nhận</p>
              <p className="mt-0.5 text-xl font-bold text-ink-primary">
                {formatCurrency(settlement.netPayoutAmount)}
              </p>
            </div>
            {statusMeta && (
              <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            )}
          </div>

          <dl className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface text-sm">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Đơn hàng liên kết</dt>
              <dd className="font-semibold">
                {order ? (
                  <Link
                    to={buildCustomerOrderDetailPath(order._id)}
                    onClick={onClose}
                    className="text-brand-700 hover:underline"
                  >
                    {order.orderCode}
                  </Link>
                ) : (
                  "-"
                )}
              </dd>
            </div>

            {order?.recipientName && (
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <dt className="text-ink-secondary">Người nhận hàng</dt>
                <dd className="font-medium text-ink-primary">
                  {order.recipientName}
                  {order.recipientPhone ? ` (${order.recipientPhone})` : ""}
                </dd>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Tiền COD đơn hàng</dt>
              <dd className="font-medium text-ink-primary">
                {formatCurrency(settlement.codAmount)}
              </dd>
            </div>

            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Phương thức chi trả</dt>
              <dd className="font-medium text-ink-primary">
                {COD_PAYOUT_METHOD_LABELS[settlement.payoutMethod] ||
                  settlement.payoutMethod}
              </dd>
            </div>

            {settlement.payoutMethod === "bank_transfer" &&
              settlement.bankDetails?.bankName && (
                <>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <dt className="text-ink-secondary">Ngân hàng nhận</dt>
                    <dd className="font-medium text-ink-primary">
                      {settlement.bankDetails.bankName}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <dt className="text-ink-secondary">Số tài khoản</dt>
                    <dd className="font-mono text-xs font-semibold text-ink-primary">
                      {settlement.bankDetails.accountNumber}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <dt className="text-ink-secondary">Chủ tài khoản</dt>
                    <dd className="font-medium text-ink-primary">
                      {settlement.bankDetails.accountHolder}
                    </dd>
                  </div>
                </>
              )}

            {settlement.bankTransferReference && (
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <dt className="text-ink-secondary">
                  Mã tham chiếu chuyển khoản
                </dt>
                <dd className="font-mono text-xs font-semibold text-ink-primary">
                  {settlement.bankTransferReference}
                </dd>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-ink-secondary">Ngày tạo phiên</dt>
              <dd className="text-ink-primary">
                {formatDateTime(settlement.createdAt)}
              </dd>
            </div>

            {settlement.settledAt && (
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <dt className="text-ink-secondary">Thời điểm tất toán</dt>
                <dd className="font-medium text-emerald-700">
                  {formatDateTime(settlement.settledAt)}
                </dd>
              </div>
            )}

            {settlement.handledBy?.fullName && (
              <div className="flex items-center justify-between gap-3 px-4 py-3">
                <dt className="text-ink-secondary">Kế toán xử lý</dt>
                <dd className="text-ink-primary">
                  {settlement.handledBy.fullName}
                </dd>
              </div>
            )}
          </dl>

          {settlement.notes && (
            <div className="rounded-xl bg-surface-muted p-4 text-sm">
              <p className="text-xs font-medium text-ink-muted">Ghi chú</p>
              <p className="mt-1 whitespace-pre-wrap text-ink-secondary">
                {settlement.notes}
              </p>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
