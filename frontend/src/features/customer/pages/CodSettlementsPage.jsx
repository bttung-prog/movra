import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Banknote, RotateCcw, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { TableSkeleton } from "@/components/common/Skeleton";
import { codSettlementApi } from "@/features/customer/api/codSettlementApi";
import CodSettlementDetailModal from "@/features/customer/components/CodSettlementDetailModal";
import {
  COD_PAYOUT_METHOD_LABELS,
  COD_PAYOUT_METHOD_OPTIONS,
  COD_SETTLEMENT_STATUS_META,
  COD_SETTLEMENT_STATUS_OPTIONS,
} from "@/features/customer/constants/financeStatus";
import { buildCustomerOrderDetailPath } from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDateTime } from "@/lib/formatters";

export default function CodSettlementsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedSettlementId, setSelectedSettlementId] = useState(null);
  const [draftSearch, setDraftSearch] = useState(null);

  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const urlSearch = searchParams.get("search") || "";
  const status = searchParams.get("status") || "";
  const payoutMethod = searchParams.get("payoutMethod") || "";
  const startDate = searchParams.get("startDate") || "";
  const endDate = searchParams.get("endDate") || "";
  const searchInput = draftSearch ?? urlSearch;

  const {
    data: codData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "customer",
      "cod-settlements",
      { search: urlSearch, status, payoutMethod, startDate, endDate, page },
    ],
    queryFn: () =>
      codSettlementApi.getMySettlements({
        page,
        limit: 10,
        ...(urlSearch ? { search: urlSearch } : {}),
        ...(status ? { status } : {}),
        ...(payoutMethod ? { payoutMethod } : {}),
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

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setDraftSearch(null);
    updateParams({ search: searchInput.trim(), page: "1" });
  };

  const handleResetFilters = () => {
    setDraftSearch(null);
    updateParams({
      search: "",
      status: "",
      payoutMethod: "",
      startDate: "",
      endDate: "",
      page: "1",
    });
  };

  const settlements = codData?.settlements ?? [];
  const pagination = codData?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  };
  const hasFilters = Boolean(
    urlSearch || status || payoutMethod || startDate || endDate,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Đối soát COD
        </h1>
      </div>

      <div className="space-y-4">
        {/* COD Settlements Filter Bar */}
        <section
          aria-label="Bộ lọc đối soát COD"
          className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <Input
              label="Tìm kiếm đối soát"
              type="search"
              leftIcon={Search}
              value={searchInput}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder="Mã đối soát (SET...), mã chuyển khoản, ghi chú..."
              containerClassName="flex-1"
            />
            <Button type="submit" variant="outline">
              Tìm kiếm
            </Button>
            {hasFilters && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleResetFilters}
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Xóa bộ lọc
              </Button>
            )}
          </form>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Select
              label="Trạng thái đối soát"
              placeholder="Tất cả trạng thái"
              value={status}
              onChange={(event) =>
                updateParams({ status: event.target.value, page: "1" })
              }
              options={COD_SETTLEMENT_STATUS_OPTIONS}
            />
            <Select
              label="Hình thức chi trả"
              placeholder="Tất cả hình thức"
              value={payoutMethod}
              onChange={(event) =>
                updateParams({ payoutMethod: event.target.value, page: "1" })
              }
              options={COD_PAYOUT_METHOD_OPTIONS}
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
        </section>

        {/* COD Settlements Table */}
        {isLoading ? (
          <TableSkeleton rows={5} columns={7} />
        ) : isError ? (
          <ErrorState
            title="Không thể tải danh sách đối soát COD"
            message={getApiErrorMessage(error)}
            onRetry={refetch}
          />
        ) : settlements.length === 0 ? (
          <EmptyState
            icon={Banknote}
            title={
              hasFilters
                ? "Không có phiên đối soát COD phù hợp bộ lọc"
                : "Chưa có phiên đối soát COD nào"
            }
            description={
              hasFilters
                ? "Thử thay đổi từ khóa tìm kiếm, trạng thái, hình thức chi trả hoặc khoảng ngày."
                : "Khi đơn hàng có thu hộ COD được giao thành công và kế toán lập phiếu đối soát, thông tin sẽ hiển thị tại đây."
            }
            action={
              hasFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleResetFilters}
                >
                  Xóa bộ lọc
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-210 border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                    <th className="px-4 py-3">Mã đối soát</th>
                    <th className="px-4 py-3">Đơn hàng</th>
                    <th className="px-4 py-3 text-right">Tiền COD</th>
                    <th className="px-4 py-3 text-right">Thực nhận</th>
                    <th className="px-4 py-3">Chi trả</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Ngày tất toán</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {settlements.map((item) => {
                    const statusMeta = COD_SETTLEMENT_STATUS_META[
                      item.status
                    ] || {
                      label: item.status,
                      tone: "neutral",
                    };
                    const linkedOrder =
                      item.orderId && typeof item.orderId === "object"
                        ? item.orderId
                        : null;

                    return (
                      <tr
                        key={item._id}
                        className="transition-colors hover:bg-surface-muted/60"
                      >
                        <td className="px-4 py-3.5 font-semibold text-ink-primary whitespace-nowrap">
                          {item.settlementCode}
                        </td>

                        <td className="px-4 py-3.5">
                          {linkedOrder ? (
                            <>
                              <Link
                                to={buildCustomerOrderDetailPath(
                                  linkedOrder._id,
                                )}
                                className="font-semibold text-brand-700 hover:underline"
                              >
                                {linkedOrder.orderCode}
                              </Link>
                              {linkedOrder.recipientName && (
                                <p className="mt-0.5 text-xs text-ink-muted">
                                  {linkedOrder.recipientName}
                                </p>
                              )}
                            </>
                          ) : (
                            "-"
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right text-ink-secondary">
                          {formatCurrency(item.codAmount)}
                        </td>

                        <td className="px-4 py-3.5 text-right font-semibold text-ink-primary">
                          {formatCurrency(item.netPayoutAmount)}
                        </td>

                        <td className="px-4 py-3.5 text-ink-secondary">
                          {COD_PAYOUT_METHOD_LABELS[item.payoutMethod] ||
                            item.payoutMethod}
                        </td>

                        <td className="px-4 py-3.5">
                          <Badge tone={statusMeta.tone}>
                            {statusMeta.label}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-ink-secondary whitespace-nowrap">
                          {item.settledAt
                            ? formatDateTime(item.settledAt)
                            : formatDateTime(item.createdAt)}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => setSelectedSettlementId(item._id)}
                          >
                            Chi tiết
                          </Button>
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

      <CodSettlementDetailModal
        settlementId={selectedSettlementId}
        onClose={() => setSelectedSettlementId(null)}
      />
    </div>
  );
}
