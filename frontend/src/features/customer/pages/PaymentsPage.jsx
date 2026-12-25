import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CreditCard, QrCode, RotateCcw, Search } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { TableSkeleton } from "@/components/common/Skeleton";
import { paymentApi } from "@/features/customer/api/paymentApi";
import PayInvoiceModal from "@/features/customer/components/PayInvoiceModal";
import {
  CUSTOMER_PAYMENT_METHOD_OPTIONS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_PURPOSE_LABELS,
  PAYMENT_PURPOSE_OPTIONS,
  PAYMENT_TX_STATUS_META,
  PAYMENT_TX_STATUS_OPTIONS,
} from "@/features/customer/constants/financeStatus";
import { buildCustomerInvoiceDetailPath } from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDateTime } from "@/lib/formatters";

export default function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedQrPayment, setSelectedQrPayment] = useState(null);
  const [draftSearch, setDraftSearch] = useState(null);

  const urlSearch = searchParams.get("search") || "";
  const purpose = searchParams.get("purpose") || "";
  const paymentStatus = searchParams.get("paymentStatus") || "";
  const paymentMethod = searchParams.get("paymentMethod") || "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const searchInput = draftSearch ?? urlSearch;

  const {
    data: paymentsData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "customer",
      "payments",
      { search: urlSearch, purpose, paymentStatus, paymentMethod, page },
    ],
    queryFn: () =>
      paymentApi.getMyPayments({
        page,
        limit: 10,
        ...(urlSearch ? { search: urlSearch } : {}),
        ...(purpose ? { purpose } : {}),
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(paymentMethod ? { paymentMethod } : {}),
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
      purpose: "",
      paymentStatus: "",
      paymentMethod: "",
      page: "1",
    });
  };

  const payments = paymentsData?.payments ?? [];
  const pagination = paymentsData?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  };
  const hasFilters = Boolean(
    urlSearch || purpose || paymentStatus || paymentMethod,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Lịch sử thanh toán
        </h1>
      </div>

      <div className="space-y-4">
        {/* Filter Bar */}
        <section
          aria-label="Bộ lọc lịch sử thanh toán"
          className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <Input
              label="Tìm kiếm giao dịch"
              type="search"
              leftIcon={Search}
              value={searchInput}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder="Mã giao dịch (PAY...), mã tham chiếu, ghi chú..."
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Mục đích"
              placeholder="Tất cả mục đích"
              value={purpose}
              onChange={(event) =>
                updateParams({ purpose: event.target.value, page: "1" })
              }
              options={PAYMENT_PURPOSE_OPTIONS}
            />
            <Select
              label="Trạng thái thanh toán"
              placeholder="Tất cả trạng thái"
              value={paymentStatus}
              onChange={(event) =>
                updateParams({ paymentStatus: event.target.value, page: "1" })
              }
              options={PAYMENT_TX_STATUS_OPTIONS}
            />
            <Select
              label="Phương thức"
              placeholder="Tất cả phương thức"
              value={paymentMethod}
              onChange={(event) =>
                updateParams({ paymentMethod: event.target.value, page: "1" })
              }
              options={CUSTOMER_PAYMENT_METHOD_OPTIONS}
            />
          </div>
        </section>

        {/* Payments Table */}
        {isLoading ? (
          <TableSkeleton rows={5} columns={6} />
        ) : isError ? (
          <ErrorState
            title="Không thể tải lịch sử thanh toán"
            message={getApiErrorMessage(error)}
            onRetry={refetch}
          />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={CreditCard}
            title={
              hasFilters
                ? "Không có giao dịch phù hợp bộ lọc"
                : "Chưa có giao dịch thanh toán nào"
            }
            description={
              hasFilters
                ? "Thử thay đổi từ khóa tìm kiếm, mục đích, trạng thái hoặc phương thức để xem các giao dịch khác."
                : "Các giao dịch thanh toán hóa đơn và yêu cầu nạp ví của bạn sẽ xuất hiện tại đây."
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
              <table className="w-full min-w-195 border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                    <th className="px-4 py-3">Mã giao dịch</th>
                    <th className="px-4 py-3">Mục đích & Chứng từ</th>
                    <th className="px-4 py-3">Phương thức</th>
                    <th className="px-4 py-3 text-right">Số tiền</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Thời gian</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {payments.map((payment) => {
                    const statusMeta = PAYMENT_TX_STATUS_META[
                      payment.paymentStatus
                    ] || {
                      label: payment.paymentStatus,
                      tone: "neutral",
                    };
                    const linkedInvoice =
                      payment.invoiceId && typeof payment.invoiceId === "object"
                        ? payment.invoiceId
                        : null;

                    return (
                      <tr
                        key={payment._id}
                        className="transition-colors hover:bg-surface-muted/60"
                      >
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-ink-primary">
                            {payment.paymentCode}
                          </p>
                          {payment.transactionReference && (
                            <p className="mt-0.5 text-xs text-ink-muted">
                              Ref: {payment.transactionReference}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="font-medium text-ink-primary">
                            {PAYMENT_PURPOSE_LABELS[payment.purpose] ||
                              "Thanh toán"}
                          </p>
                          {linkedInvoice ? (
                            <Link
                              to={buildCustomerInvoiceDetailPath(
                                linkedInvoice._id,
                              )}
                              className="mt-0.5 inline-block text-xs font-medium text-brand-700 hover:underline"
                            >
                              Hóa đơn {linkedInvoice.invoiceCode}
                            </Link>
                          ) : payment.notes ? (
                            <p className="mt-0.5 max-w-60 truncate text-xs text-ink-muted">
                              {payment.notes}
                            </p>
                          ) : null}
                        </td>

                        <td className="px-4 py-3.5 text-ink-secondary">
                          {PAYMENT_METHOD_LABELS[payment.paymentMethod] ||
                            payment.paymentMethod}
                        </td>

                        <td className="px-4 py-3.5 text-right font-semibold text-ink-primary">
                          {formatCurrency(payment.paymentAmount)}
                        </td>

                        <td className="px-4 py-3.5">
                          <Badge tone={statusMeta.tone}>
                            {statusMeta.label}
                          </Badge>
                        </td>

                        <td className="px-4 py-3.5 text-xs text-ink-secondary whitespace-nowrap">
                          {formatDateTime(
                            payment.paymentDate || payment.createdAt,
                          )}
                        </td>

                        <td className="px-4 py-3.5 text-right">
                          {payment.paymentStatus === "pending" &&
                          payment.qrCodeUrl ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setSelectedQrPayment(payment)}
                            >
                              <QrCode
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Xem QR
                            </Button>
                          ) : (
                            <span className="text-xs text-ink-muted">-</span>
                          )}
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

      <PayInvoiceModal
        isOpen={Boolean(selectedQrPayment)}
        onClose={() => setSelectedQrPayment(null)}
        initialPayment={selectedQrPayment}
      />
    </div>
  );
}
