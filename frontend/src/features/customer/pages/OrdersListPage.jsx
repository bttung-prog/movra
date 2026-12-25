import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Package, Plus, RotateCcw, Search, XCircle } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { TableSkeleton } from "@/components/common/Skeleton";
import {
  CANCELLABLE_ORDER_STATUSES,
  ORDER_STATUS_META,
  ORDER_STATUS_OPTIONS,
  PAYMENT_STATUS_META,
  PAYMENT_STATUS_OPTIONS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPE_OPTIONS,
  SHIPPING_MODE_LABELS,
  SHIPPING_MODE_OPTIONS,
} from "@/constants/orderStatus";
import { orderApi } from "@/features/customer/api/orderApi";
import CancelOrderModal from "@/features/customer/components/CancelOrderModal";
import {
  CUSTOMER_ROUTES,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDateTime } from "@/lib/formatters";

export default function OrdersListPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const status = searchParams.get("status") || "";
  const paymentStatus = searchParams.get("paymentStatus") || "";
  const type = searchParams.get("type") || "";
  const shippingMode = searchParams.get("shippingMode") || "";
  const urlSearch = searchParams.get("search") || "";

  const [draftSearch, setDraftSearch] = useState(null);
  const [cancellingOrder, setCancellingOrder] = useState(null);
  const searchInput = draftSearch ?? urlSearch;

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    next.set("page", "1");
    setSearchParams(next);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setDraftSearch(null);
    updateFilter("search", searchInput.trim());
  };

  const handleResetFilters = () => {
    setDraftSearch(null);
    setSearchParams({});
  };

  const hasActiveFilters = Boolean(
    urlSearch || status || paymentStatus || type || shippingMode,
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: [
      "customer",
      "orders",
      { page, search: urlSearch, status, paymentStatus, type, shippingMode },
    ],
    queryFn: () =>
      orderApi.getMyOrders({
        page,
        limit: 10,
        search: urlSearch,
        status,
        paymentStatus,
        type,
        shippingMode,
      }),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ orderId, payload }) => orderApi.cancel(orderId, payload),
    onSuccess: () => {
      toast.success("Đã hủy đơn hàng thành công");
      queryClient.invalidateQueries({ queryKey: ["customer", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
      setCancellingOrder(null);
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể hủy đơn hàng"));
    },
  });

  const orders = data?.orders ?? [];
  const pagination = data?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Đơn hàng của tôi
        </h1>
        
        <Link
          to={CUSTOMER_ROUTES.ORDER_CREATE}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700 active:bg-brand-800 focus-visible:ring-4 focus-visible:ring-brand-500/35 focus-visible:outline-none"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Tạo đơn hàng mới
        </Link>
      </div>

      {/* Filters */}
      <section
        aria-label="Bộ lọc đơn hàng"
        className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
      >
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <label htmlFor="orders-search" className="sr-only">
              Tìm kiếm đơn hàng
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="orders-search"
              type="search"
              value={searchInput}
              onChange={(event) => setDraftSearch(event.target.value)}
              placeholder="Tìm theo mã vận đơn (ORD-...), tên hoặc SĐT người gửi/nhận..."
              className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-4 pl-10 text-sm text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100 focus:outline-none"
            />
          </div>
          <Button type="submit" variant="outline">
            Tìm kiếm
          </Button>
          {hasActiveFilters && (
            <Button
              type="button"
              variant="ghost"
              onClick={handleResetFilters}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Đặt lại
            </Button>
          )}
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            aria-label="Lọc trạng thái đơn"
            placeholder="Tất cả trạng thái đơn"
            value={status}
            onChange={(event) => updateFilter("status", event.target.value)}
            options={ORDER_STATUS_OPTIONS}
          />
          <Select
            aria-label="Lọc trạng thái thanh toán"
            placeholder="Tất cả trạng thái thanh toán"
            value={paymentStatus}
            onChange={(event) =>
              updateFilter("paymentStatus", event.target.value)
            }
            options={PAYMENT_STATUS_OPTIONS}
          />
          <Select
            aria-label="Lọc gói dịch vụ"
            placeholder="Tất cả gói dịch vụ"
            value={type}
            onChange={(event) => updateFilter("type", event.target.value)}
            options={SERVICE_TYPE_OPTIONS}
          />
          <Select
            aria-label="Lọc hình thức gửi"
            placeholder="Tất cả hình thức gửi"
            value={shippingMode}
            onChange={(event) =>
              updateFilter("shippingMode", event.target.value)
            }
            options={SHIPPING_MODE_OPTIONS}
          />
        </div>
      </section>

      {/* Table / States */}
      {isLoading ? (
        <TableSkeleton rows={6} columns={5} />
      ) : isError ? (
        <ErrorState
          title="Không thể tải danh sách đơn hàng"
          message={getApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : orders.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={Search}
            title="Không tìm thấy đơn hàng phù hợp"
            description="Thử bỏ bớt điều kiện lọc hoặc kiểm tra lại mã vận đơn bạn vừa nhập."
            action={
              <Button variant="outline" onClick={handleResetFilters}>
                Xóa toàn bộ bộ lọc
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={Package}
            title="Bạn chưa có đơn hàng nào"
            description="Tạo đơn hàng đầu tiên để hệ thống ước tính cước, định tuyến kho và điều phối tài xế lấy hàng."
            action={
              <Link
                to={CUSTOMER_ROUTES.ORDER_CREATE}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tạo đơn hàng đầu tiên
              </Link>
            }
          />
        )
      ) : (
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                  <th className="px-4 py-3">Mã vận đơn & Dịch vụ</th>
                  <th className="px-4 py-3">Người nhận & Điểm giao</th>
                  <th className="px-4 py-3">Trạng thái vận đơn</th>
                  <th className="px-4 py-3">Cước phí & COD</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {orders.map((order) => {
                  const statusMeta = ORDER_STATUS_META[order.status] || {
                    label: order.status,
                    tone: "neutral",
                  };
                  const paymentMeta = PAYMENT_STATUS_META[
                    order.paymentStatus
                  ] || {
                    label: order.paymentStatus,
                    tone: "neutral",
                  };
                  const canCancel = CANCELLABLE_ORDER_STATUSES.includes(
                    order.status,
                  );

                  return (
                    <tr key={order._id} className="hover:bg-surface-muted/50">
                      <td className="px-4 py-3.5 align-top">
                        <Link
                          to={buildCustomerOrderDetailPath(order._id)}
                          className="font-semibold text-brand-700 hover:underline"
                        >
                          {order.orderCode}
                        </Link>
                        <p className="mt-1 text-xs text-ink-muted">
                          {formatDateTime(order.createdAt)}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-secondary">
                          {SERVICE_TYPE_LABELS[order.type] || order.type} ·{" "}
                          {SHIPPING_MODE_LABELS[order.shippingMode] ||
                            order.shippingMode}
                        </p>
                      </td>

                      <td className="max-w-xs px-4 py-3.5 align-top">
                        <p className="font-medium text-ink-primary">
                          {order.recipientName} · {order.recipientPhone}
                        </p>
                        <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                          {order.recipientAddress}
                        </p>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex flex-col items-start gap-1.5">
                          <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                          {Number(order.deliveryAttempts) > 0 && (
                            <span className="text-xs text-amber-700">
                              Đã thử giao: {order.deliveryAttempts}/3 lần
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-ink-primary">
                          Cước: {formatCurrency(order.shippingFee)}
                        </p>
                        {Number(order.codAmount) > 0 && (
                          <p className="mt-0.5 text-xs text-ink-secondary">
                            COD: {formatCurrency(order.codAmount)}
                          </p>
                        )}
                        <div className="mt-1.5">
                          <Badge tone={paymentMeta.tone}>
                            {paymentMeta.label}
                          </Badge>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            to={buildCustomerOrderDetailPath(order._id)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Chi tiết
                          </Link>

                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => setCancellingOrder(order)}
                              className="inline-flex h-9 items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-danger transition-colors hover:bg-red-50 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none"
                            >
                              <XCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              Hủy
                            </button>
                          )}
                        </div>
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
            onPageChange={(nextPage) => {
              const next = new URLSearchParams(searchParams);
              next.set("page", String(nextPage));
              setSearchParams(next);
            }}
          />
        </div>
      )}

      <CancelOrderModal
        isOpen={Boolean(cancellingOrder)}
        onClose={() => setCancellingOrder(null)}
        order={cancellingOrder}
        isSubmitting={cancelMutation.isPending}
        onConfirm={(payload) =>
          cancelMutation.mutate({ orderId: cancellingOrder._id, payload })
        }
      />
    </div>
  );
}
