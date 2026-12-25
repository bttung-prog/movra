import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Package, Plus, Wallet } from "lucide-react";
import { Link } from "react-router-dom";

import Badge from "@/components/common/Badge";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import { SkeletonBlock, TableSkeleton } from "@/components/common/Skeleton";
import {
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
  PAYMENT_TERMS_LABELS,
  SERVICE_TYPE_LABELS,
} from "@/constants/orderStatus";
import { customerApi } from "@/features/customer/api/customerApi";
import { invoiceApi } from "@/features/customer/api/invoiceApi";
import { orderApi } from "@/features/customer/api/orderApi";
import {
  CUSTOMER_ROUTES,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/formatters";
import { useAuthStore } from "@/stores/useAuthStore";

export default function CustomerDashboardPage() {
  const user = useAuthStore((state) => state.user);

  const {
    data: customerProfile,
    isLoading: isLoadingProfile,
  } = useQuery({
    queryKey: ["customer", "me"],
    queryFn: customerApi.getMe,
  });

  const {
    data: recentOrdersData,
    isLoading: isLoadingOrders,
    isError: isOrdersError,
    error: ordersError,
    refetch: refetchOrders,
  } = useQuery({
    queryKey: ["customer", "orders", { page: 1, limit: 5 }],
    queryFn: () => orderApi.getMyOrders({ page: 1, limit: 5 }),
  });

  const { data: failedOrdersData } = useQuery({
    queryKey: ["customer", "orders", { page: 1, limit: 1, status: "failed" }],
    queryFn: () => orderApi.getMyOrders({ page: 1, limit: 1, status: "failed" }),
  });

  const { data: outForDeliveryData } = useQuery({
    queryKey: [
      "customer",
      "orders",
      { page: 1, limit: 1, status: "out_for_delivery" },
    ],
    queryFn: () =>
      orderApi.getMyOrders({
        page: 1,
        limit: 1,
        status: "out_for_delivery",
      }),
  });

  const { data: overdueInvoicesData } = useQuery({
    queryKey: ["customer", "invoices", { page: 1, limit: 1, isOverdue: true }],
    queryFn: () =>
      invoiceApi.getMyInvoices({ page: 1, limit: 1, isOverdue: true }),
  });

  const recentOrders = recentOrdersData?.orders ?? [];
  const totalOrders = recentOrdersData?.pagination?.total ?? 0;
  const failedCount = failedOrdersData?.pagination?.total ?? 0;
  const deliveringCount = outForDeliveryData?.pagination?.total ?? 0;
  const overdueInvoiceCount = overdueInvoicesData?.pagination?.total ?? 0;

  const greetingName =
    customerProfile?.companyName ||
    customerProfile?.contactPerson ||
    user?.fullName ||
    "Quý khách";

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Xin chào, {greetingName} 👋
        </h1>
      </header>

      {/* Operational Alerts + Real Account Snapshot (Asymmetric Split) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Attention & Real Order Counts */}
        <section
          aria-label="Tình trạng vận hành"
          className="rounded-xl border border-border-subtle bg-surface p-5 lg:col-span-7"
        >
          <h2 className="text-base font-semibold text-ink-primary">
            Tình trạng vận hành hiện tại
          </h2>

          <div className="mt-4 divide-y divide-border-subtle">
            <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
              <div>
                <p className="text-sm font-medium text-ink-primary">
                  Đơn đang trên đường giao
                </p>
              </div>
              <Link
                to={`${CUSTOMER_ROUTES.ORDERS}?status=out_for_delivery`}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-brand-700 transition-colors hover:bg-brand-50"
              >
                <span className="text-lg font-bold">{deliveringCount}</span>
                <span>Xem</span>
              </Link>
            </div>

            <div className="flex items-center justify-between gap-4 py-3">
              <div className="flex items-start gap-2.5">
                {failedCount > 0 && (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    Đơn giao không thành công
                  </p>
                  <p className="text-xs text-ink-muted">
                    Kiểm tra lý do thất bại trước khi đạt mốc 3 lần hoàn hàng
                  </p>
                </div>
              </div>
              <Link
                to={`${CUSTOMER_ROUTES.ORDERS}?status=failed`}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-amber-800 transition-colors hover:bg-amber-50"
              >
                <span className="text-lg font-bold">{failedCount}</span>
                <span>Kiểm tra</span>
              </Link>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
              <div>
                <p className="text-sm font-medium text-ink-primary">
                  Tổng số đơn hàng của tài khoản
                </p>
                <p className="text-xs text-ink-muted">
                  {overdueInvoiceCount > 0 ? (
                    <Link
                      to={`${CUSTOMER_ROUTES.INVOICES}?isOverdue=true`}
                      className="font-medium text-danger hover:underline"
                    >
                      Lưu ý: hiện có {overdueInvoiceCount} hóa đơn quá hạn thanh
                      toán. Xem ngay
                    </Link>
                  ) : (
                    "Hiện chưa có hóa đơn quá hạn thanh toán."
                  )}
                </p>
              </div>
              <Link
                to={CUSTOMER_ROUTES.ORDERS}
                className="inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap text-ink-primary transition-colors hover:bg-slate-100"
              >
                <span className="text-lg font-bold">{totalOrders}</span>
                <span>Tất cả</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Real B2B Account & Wallet Snapshot */}
        <section
          aria-label="Thông tin tài khoản khách hàng"
          className="rounded-xl border border-border-subtle bg-surface p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-ink-primary">
                Ví & Chính sách B2B
              </h2>
            </div>
            <Link
              to={CUSTOMER_ROUTES.WALLET}
              className="text-xs font-semibold text-brand-700 hover:underline"
            >
              Quản lý ví
            </Link>
          </div>

          {isLoadingProfile ? (
            <div className="mt-4 space-y-3">
              <SkeletonBlock className="h-8 w-40" />
              <SkeletonBlock className="h-4 w-full" />
              <SkeletonBlock className="h-4 w-2/3" />
            </div>
          ) : customerProfile ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-xs text-ink-muted">Số dư ví hiện tại</p>
                <p className="mt-0.5 text-2xl font-bold tracking-tight text-ink-primary">
                  {formatCurrency(customerProfile.walletBalance)}
                </p>
              </div>

              <dl className="space-y-2 border-t border-border-subtle pt-3 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Điều khoản thanh toán</dt>
                  <dd className="font-medium text-ink-primary">
                    {PAYMENT_TERMS_LABELS[
                      customerProfile.defaultPaymentTerms
                    ] || customerProfile.defaultPaymentTerms}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Hạn mức công nợ</dt>
                  <dd className="font-medium text-ink-primary">
                    {formatCurrency(customerProfile.creditLimit)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Chiết khấu hợp đồng</dt>
                  <dd className="font-medium text-ink-primary">
                    {formatNumber(customerProfile.contractDiscountRate || 0)}%
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-secondary">Tổng cước đã hoàn tất</dt>
                  <dd className="font-medium text-ink-primary">
                    {formatCurrency(customerProfile.totalSpent)}
                  </dd>
                </div>
              </dl>
            </div>
          ) : (
            <p className="mt-4 text-sm text-ink-muted">
              Không tải được thông tin hồ sơ khách hàng.
            </p>
          )}
        </section>
      </div>

      {/* Recent Orders */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-ink-primary">
            Đơn hàng gần đây
          </h2>
          <Link
            to={CUSTOMER_ROUTES.ORDERS}
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline"
          >
            Xem toàn bộ
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {isLoadingOrders ? (
          <TableSkeleton rows={5} columns={5} />
        ) : isOrdersError ? (
          <ErrorState
            title="Không thể tải đơn hàng gần đây"
            message={getApiErrorMessage(ordersError)}
            onRetry={refetchOrders}
          />
        ) : recentOrders.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Chưa có đơn hàng nào"
            description="Tạo đơn hàng đầu tiên để bắt đầu vận chuyển và theo dõi hành trình trực tiếp tại đây."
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
        ) : (
          <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
            <div className="overflow-x-auto">
              <table className="w-full min-w-180 border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                    <th className="px-4 py-3">Mã vận đơn</th>
                    <th className="px-4 py-3">Người nhận</th>
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3">Cước phí & Thanh toán</th>
                    <th className="px-4 py-3 text-right">Chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {recentOrders.map((order) => {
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

                    return (
                      <tr key={order._id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3.5 align-top">
                          <Link
                            to={buildCustomerOrderDetailPath(order._id)}
                            className="font-semibold text-brand-700 hover:underline"
                          >
                            {order.orderCode}
                          </Link>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {formatDateTime(order.createdAt)} ·{" "}
                            {SERVICE_TYPE_LABELS[order.type] || order.type}
                          </p>
                        </td>
                        <td className="max-w-xs px-4 py-3.5 align-top">
                          <p className="font-medium text-ink-primary">
                            {order.recipientName}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-xs text-ink-secondary">
                            {order.recipientAddress}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <Badge tone={statusMeta.tone}>
                            {statusMeta.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-medium text-ink-primary">
                            {formatCurrency(order.shippingFee)}
                          </p>
                          <div className="mt-1">
                            <Badge tone={paymentMeta.tone}>
                              {paymentMeta.label}
                            </Badge>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right align-top">
                          <Link
                            to={buildCustomerOrderDetailPath(order._id)}
                            className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-slate-50"
                          >
                            Xem đơn
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
