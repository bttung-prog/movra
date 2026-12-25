import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { SkeletonBlock, TableSkeleton } from "@/components/common/Skeleton";
import { PAYMENT_TERMS_LABELS } from "@/constants/orderStatus";
import { customerApi } from "@/features/customer/api/customerApi";
import { walletApi } from "@/features/customer/api/walletApi";
import CodSettlementDetailModal from "@/features/customer/components/CodSettlementDetailModal";
import WalletTopUpModal from "@/features/customer/components/WalletTopUpModal";
import {
  WALLET_TX_STATUS_META,
  WALLET_TX_STATUS_OPTIONS,
  WALLET_TX_TYPE_META,
  WALLET_TX_TYPE_OPTIONS,
} from "@/features/customer/constants/financeStatus";
import {
  CUSTOMER_ROUTES,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const isDebitTransaction = (tx) => {
  if (tx.direction === "debit" || tx.adjustmentDirection === "debit") {
    return true;
  }
  if (tx.direction === "credit" || tx.adjustmentDirection === "credit") {
    return false;
  }
  return WALLET_TX_TYPE_META[tx.type]?.defaultDirection === "debit";
};

export default function WalletPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [selectedSettlementId, setSelectedSettlementId] = useState(null);

  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const txType = searchParams.get("type") || "";
  const txStatus = searchParams.get("status") || "";
  const startDate = searchParams.get("startDate") || "";
  const endDate = searchParams.get("endDate") || "";

  const { data: customerProfile, isLoading: isLoadingProfile } = useQuery({
    queryKey: ["customer", "me"],
    queryFn: customerApi.getMe,
  });

  const {
    data: walletData,
    isLoading: isLoadingWallet,
    isError: isWalletError,
    error: walletError,
    refetch: refetchWallet,
  } = useQuery({
    queryKey: [
      "customer",
      "wallet-transactions",
      { type: txType, status: txStatus, startDate, endDate, page },
    ],
    queryFn: () =>
      walletApi.getMyTransactions({
        page,
        limit: 10,
        ...(txType ? { type: txType } : {}),
        ...(txStatus ? { status: txStatus } : {}),
        ...(startDate ? { startDate } : {}),
        ...(endDate ? { endDate } : {}),
      }),
  });

  const updateParams = (updates) => {
    const nextParams = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === "" || value === null || value === undefined) {
        nextParams.delete(key);
      } else {
        nextParams.set(key, String(value));
      }
    });
    setSearchParams(nextParams);
  };

  const transactions = walletData?.transactions ?? [];
  const pagination = walletData?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  };
  const hasFilters = Boolean(txType || txStatus || startDate || endDate);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Ví doanh nghiệp
        </h1>
      </div>

      {/* Wallet Balance Summary Banner */}
      <section
        aria-label="Số dư ví hiện tại"
        className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface p-5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="space-y-1">
          <p className="text-xs font-medium text-ink-muted">
            Số dư ví Movra khả dụng
          </p>
          {isLoadingProfile ? (
            <SkeletonBlock className="h-8 w-44" />
          ) : (
            <p className="text-3xl font-bold tracking-tight text-ink-primary">
              {formatCurrency(customerProfile?.walletBalance)}
            </p>
          )}
          {customerProfile && (
            <p className="text-xs text-ink-secondary">
              Điều khoản:{" "}
              <strong>
                {PAYMENT_TERMS_LABELS[customerProfile.defaultPaymentTerms] ||
                  customerProfile.defaultPaymentTerms}
              </strong>{" "}
              | Hạn mức công nợ:{" "}
              <strong>{formatCurrency(customerProfile.creditLimit)}</strong>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to={`${CUSTOMER_ROUTES.PAYMENTS}?purpose=wallet_top_up&paymentStatus=pending`}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-border-subtle bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-slate-100"
          >
            Xem yêu cầu nạp đang chờ
          </Link>
          <Button type="button" onClick={() => setTopUpOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Yêu cầu nạp tiền
          </Button>
        </div>
      </section>

      <div className="space-y-4">
        {/* Wallet Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Loại giao dịch"
              placeholder="Tất cả loại"
              value={txType}
              onChange={(event) =>
                updateParams({ type: event.target.value, page: "1" })
              }
              options={WALLET_TX_TYPE_OPTIONS}
            />
            <Select
              label="Trạng thái"
              placeholder="Tất cả trạng thái"
              value={txStatus}
              onChange={(event) =>
                updateParams({ status: event.target.value, page: "1" })
              }
              options={WALLET_TX_STATUS_OPTIONS}
            />
            <Input
              label="Từ ngày"
              type="date"
              value={startDate}
              onChange={(event) =>
                updateParams({ startDate: event.target.value, page: "1" })
              }
            />
            <Input
              label="Đến ngày"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) =>
                updateParams({ endDate: event.target.value, page: "1" })
              }
            />
          </div>

          {hasFilters && (
            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  updateParams({
                    type: "",
                    status: "",
                    startDate: "",
                    endDate: "",
                    page: "1",
                  })
                }
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Xóa bộ lọc
              </Button>
            </div>
          )}
        </div>

        {/* Wallet Transactions Table */}
        {isLoadingWallet ? (
          <TableSkeleton rows={5} columns={6} />
        ) : isWalletError ? (
          <ErrorState
            title="Không thể tải lịch sử biến động ví"
            message={getApiErrorMessage(walletError)}
            onRetry={refetchWallet}
          />
        ) : transactions.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title={
              hasFilters
                ? "Không có giao dịch ví phù hợp bộ lọc"
                : "Chưa có giao dịch ví nào"
            }
            description={
              hasFilters
                ? "Thử điều chỉnh loại giao dịch hoặc khoảng thời gian lọc để xem các biến động khác."
                : "Biến động nạp tiền, thanh toán hóa đơn bằng ví và tiền COD được cộng vào ví sẽ hiển thị tại đây."
            }
            action={
              hasFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() =>
                    updateParams({
                      type: "",
                      status: "",
                      startDate: "",
                      endDate: "",
                      page: "1",
                    })
                  }
                >
                  Xóa bộ lọc
                </Button>
              ) : (
                <Button type="button" onClick={() => setTopUpOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Tạo yêu cầu nạp tiền
                </Button>
              )
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-200 border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                    <th className="px-4 py-3">Mã giao dịch</th>
                    <th className="px-4 py-3">Loại & Nội dung</th>
                    <th className="px-4 py-3 text-right">Biến động</th>
                    <th className="px-4 py-3 text-right">Số dư trước / sau</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Thời gian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {transactions.map((tx) => {
                    const typeMeta = WALLET_TX_TYPE_META[tx.type] || {
                      label: tx.type,
                      tone: "neutral",
                    };
                    const statusMeta = WALLET_TX_STATUS_META[tx.status] || {
                      label: tx.status,
                      tone: "neutral",
                    };
                    const debit = isDebitTransaction(tx);
                    const linkedOrder =
                      tx.orderId && typeof tx.orderId === "object"
                        ? tx.orderId
                        : null;
                    const linkedSettlement =
                      tx.settlementId && typeof tx.settlementId === "object"
                        ? tx.settlementId
                        : null;

                    return (
                      <tr
                        key={tx._id}
                        className="transition-colors hover:bg-surface-muted/60"
                      >
                        <td className="px-4 py-3.5 font-semibold text-ink-primary whitespace-nowrap">
                          {tx.transactionCode}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
                            {linkedOrder && (
                              <Link
                                to={buildCustomerOrderDetailPath(
                                  linkedOrder._id,
                                )}
                                className="text-xs font-semibold text-brand-700 hover:underline"
                              >
                                {linkedOrder.orderCode}
                              </Link>
                            )}
                            {linkedSettlement && (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedSettlementId(linkedSettlement._id)
                                }
                                className="text-xs font-semibold text-brand-700 hover:underline"
                              >
                                {linkedSettlement.settlementCode}
                              </button>
                            )}
                          </div>
                          {(tx.notes || tx.reason) && (
                            <p className="mt-1 max-w-80 truncate text-xs text-ink-muted">
                              {tx.notes || tx.reason}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 font-semibold",
                              debit ? "text-danger" : "text-emerald-700",
                            )}
                          >
                            {debit ? (
                              <ArrowUpRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            ) : (
                              <ArrowDownLeft
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            )}
                            {debit ? "-" : "+"}
                            {formatCurrency(tx.amount)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right text-xs whitespace-nowrap">
                          <span className="text-ink-muted">
                            {formatCurrency(tx.balanceBefore)}
                          </span>
                          <span className="mx-1 text-ink-muted">-&gt;</span>
                          <span className="font-semibold text-ink-primary">
                            {formatCurrency(tx.balanceAfter)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5">
                          <Badge tone={statusMeta.tone}>
                            {statusMeta.label}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-ink-secondary whitespace-nowrap">
                          {formatDateTime(tx.createdAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              total={pagination.total}
              limit={pagination.limit}
              onPageChange={(nextPage) =>
                updateParams({ page: String(nextPage) })
              }
            />
          </div>
        )}
      </div>

      <WalletTopUpModal
        isOpen={topUpOpen}
        onClose={() => setTopUpOpen(false)}
        currentBalance={customerProfile?.walletBalance ?? 0}
      />

      <CodSettlementDetailModal
        settlementId={selectedSettlementId}
        onClose={() => setSelectedSettlementId(null)}
      />
    </div>
  );
}
