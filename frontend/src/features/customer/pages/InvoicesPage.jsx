import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, FileText, RotateCcw, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { TableSkeleton } from "@/components/common/Skeleton";
import { invoiceApi } from "@/features/customer/api/invoiceApi";
import {
  INVOICE_STATUS_META,
  INVOICE_STATUS_OPTIONS,
} from "@/features/customer/constants/financeStatus";
import { buildCustomerInvoiceDetailPath } from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDate } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function InvoicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [nowMs] = useState(() => Date.now());
  const [draftSearch, setDraftSearch] = useState(null);

  const urlSearch = searchParams.get("search") || "";
  const invoiceStatus = searchParams.get("status") || "";
  const isOverdueOnly = searchParams.get("isOverdue") === "true";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const searchInput = draftSearch ?? urlSearch;

  const {
    data: invoicesData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "customer",
      "invoices",
      {
        search: urlSearch,
        status: invoiceStatus,
        isOverdue: isOverdueOnly,
        page,
      },
    ],
    queryFn: () =>
      invoiceApi.getMyInvoices({
        page,
        limit: 10,
        ...(urlSearch ? { search: urlSearch } : {}),
        ...(invoiceStatus ? { status: invoiceStatus } : {}),
        ...(isOverdueOnly ? { isOverdue: true } : {}),
      }),
  });

  const updateParams = (updates) => {
    const nextParams = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (
        value === "" ||
        value === null ||
        value === undefined ||
        value === false
      ) {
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
    updateParams({ search: "", status: "", isOverdue: "", page: "1" });
  };

  const invoices = invoicesData?.invoices ?? [];
  const pagination = invoicesData?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  };
  const hasFilters = Boolean(urlSearch || invoiceStatus || isOverdueOnly);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Hóa đơn
        </h1>
      </div>

      <div className="space-y-4">
        {/* Filter Bar */}
        <section
          aria-label="Bộ lọc hóa đơn"
          className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <Input
              label="Tìm kiếm hóa đơn"
              type="search"
              leftIcon={Search}
              value={searchInput}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder="Mã hóa đơn (INV...), ghi chú..."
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

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="w-full sm:w-56">
              <Select
                label="Trạng thái hóa đơn"
                placeholder="Tất cả trạng thái"
                value={invoiceStatus}
                onChange={(event) =>
                  updateParams({ status: event.target.value, page: "1" })
                }
                options={INVOICE_STATUS_OPTIONS}
              />
            </div>

            <label className="inline-flex h-11 cursor-pointer items-center gap-2.5 rounded-lg border border-slate-300 bg-surface px-3.5 text-sm font-medium text-ink-primary transition-colors hover:bg-surface-muted has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600">
              <input
                type="checkbox"
                checked={isOverdueOnly}
                onChange={(event) =>
                  updateParams({
                    isOverdue: event.target.checked ? "true" : "",
                    page: "1",
                  })
                }
                className="h-4 w-4 rounded accent-brand-600"
              />
              <span>Chỉ hóa đơn quá hạn</span>
            </label>
          </div>
        </section>

        {/* Invoices Table */}
        {isLoading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : isError ? (
          <ErrorState
            title="Không thể tải danh sách hóa đơn"
            message={getApiErrorMessage(error)}
            onRetry={refetch}
          />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon={FileText}
            title={
              hasFilters
                ? "Không có hóa đơn phù hợp bộ lọc"
                : "Chưa có hóa đơn nào"
            }
            description={
              hasFilters
                ? "Thử thay đổi từ khóa tìm kiếm, trạng thái hoặc hạn thanh toán để xem lại toàn bộ hóa đơn."
                : "Hóa đơn VAT sẽ hiển thị tại đây khi kế toán phát hành cho các đơn hàng hoặc kỳ cước của bạn."
            }
            action={
              hasFilters ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleResetFilters}
                >
                  Hiển thị tất cả hóa đơn
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-190 border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                    <th className="px-4 py-3">Mã hóa đơn</th>
                    <th className="px-4 py-3">Hạn thanh toán</th>
                    <th className="px-4 py-3 text-right">Tổng tiền</th>
                    <th className="px-4 py-3 text-right">Đã trả / Còn lại</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {invoices.map((inv) => {
                    const statusMeta = INVOICE_STATUS_META[inv.status] || {
                      label: inv.status,
                      tone: "neutral",
                    };
                    const isPastDue =
                      inv.status === "overdue" ||
                      (["issued", "partially_paid"].includes(inv.status) &&
                        inv.dueDate &&
                        new Date(inv.dueDate).getTime() < nowMs);

                    return (
                      <tr
                        key={inv._id}
                        className="transition-colors hover:bg-surface-muted/60"
                      >
                        <td className="px-4 py-3.5">
                          <Link
                            to={buildCustomerInvoiceDetailPath(inv._id)}
                            className="font-semibold text-brand-700 hover:underline"
                          >
                            {inv.invoiceCode}
                          </Link>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {inv.billingPeriod?.fromDate &&
                            inv.billingPeriod?.toDate
                              ? `Kỳ ${formatDate(inv.billingPeriod.fromDate)} - ${formatDate(inv.billingPeriod.toDate)}`
                              : `Phát hành ${formatDate(inv.issueDate || inv.createdAt)}`}
                          </p>
                        </td>

                        <td className="px-4 py-3.5">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 font-medium",
                              isPastDue ? "text-danger" : "text-ink-secondary",
                            )}
                          >
                            {isPastDue && (
                              <AlertTriangle
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {formatDate(inv.dueDate)}
                          </span>
                        </td>

                        <td className="px-4 py-3.5 text-right font-semibold whitespace-nowrap text-ink-primary">
                          {formatCurrency(inv.totalAmount)}
                        </td>

                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <p className="font-medium text-ink-primary">
                            {formatCurrency(inv.paidAmount)} /{" "}
                            <span
                              className={cn(
                                inv.remainingAmount > 0
                                  ? "font-semibold text-amber-800"
                                  : "text-ink-muted",
                              )}
                            >
                              {formatCurrency(inv.remainingAmount)}
                            </span>
                          </p>
                          {Number(inv.pendingAmount || 0) > 0 && (
                            <p className="mt-0.5 text-xs text-amber-700">
                              Đang chờ duyệt:{" "}
                              {formatCurrency(inv.pendingAmount)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <Badge tone={statusMeta.tone}>
                            {statusMeta.label}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          <Link
                            to={buildCustomerInvoiceDetailPath(inv._id)}
                            className="inline-flex h-9 items-center rounded-lg border border-border-subtle px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-slate-100"
                          >
                            Chi tiết
                          </Link>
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
    </div>
  );
}
