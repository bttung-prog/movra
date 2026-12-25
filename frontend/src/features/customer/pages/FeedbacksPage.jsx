import { useQuery } from "@tanstack/react-query";
import { MessageSquare, RotateCcw, Star } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { SkeletonBlock } from "@/components/common/Skeleton";
import { feedbackApi } from "@/features/customer/api/feedbackApi";
import {
  RATING_FILTER_OPTIONS,
  RATING_LABELS,
} from "@/features/customer/constants/feedbackConfig";
import {
  CUSTOMER_ROUTES,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";
import { getApiErrorMessage } from "@/lib/axios";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

const STAR_VALUES = [1, 2, 3, 4, 5];

function StarRow({ rating }) {
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${rating} trên 5 sao`}
    >
      {STAR_VALUES.map((star) => (
        <Star
          key={star}
          className={cn(
            "h-4 w-4",
            star <= rating
              ? "fill-amber-400 text-amber-500"
              : "text-slate-300",
          )}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export default function FeedbacksPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const rating = searchParams.get("rating") || "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["customer", "feedbacks", { rating, page }],
    queryFn: () =>
      feedbackApi.getMyFeedbacks({
        page,
        limit: 10,
        ...(rating ? { rating } : {}),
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

  const feedbacks = data?.feedbacks ?? [];
  const pagination = data?.pagination ?? {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 1,
  };
  const hasFilters = Boolean(rating);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
            Đánh giá dịch vụ
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Theo dõi các đánh giá bạn đã gửi cho những đơn hàng giao thành công
            và phản hồi từ Movra.
          </p>
        </div>

        <Link
          to={`${CUSTOMER_ROUTES.ORDERS}?status=delivered`}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-lg border border-border-subtle bg-surface px-4 text-sm font-medium text-ink-primary transition-colors hover:bg-slate-100"
        >
          Xem đơn đã giao để đánh giá
        </Link>
      </div>

      {/* Filter Bar */}
      <section
        aria-label="Bộ lọc đánh giá"
        className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="w-full sm:w-64">
          <Select
            label="Mức đánh giá"
            placeholder="Tất cả mức đánh giá"
            value={rating}
            onChange={(event) =>
              updateParams({ rating: event.target.value, page: "1" })
            }
            options={RATING_FILTER_OPTIONS}
          />
        </div>

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => updateParams({ rating: "", page: "1" })}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Xóa bộ lọc
          </Button>
        )}
      </section>

      {/* Content */}
      {isLoading ? (
        <div
          className="space-y-4"
          aria-busy="true"
          aria-label="Đang tải danh sách đánh giá"
        >
          <SkeletonBlock className="h-32 w-full rounded-xl" />
          <SkeletonBlock className="h-32 w-full rounded-xl" />
          <SkeletonBlock className="h-32 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Không thể tải danh sách đánh giá"
          message={getApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : feedbacks.length === 0 ? (
        <EmptyState
          icon={MessageSquare}
          title={
            hasFilters
              ? "Không có đánh giá phù hợp bộ lọc"
              : "Bạn chưa gửi đánh giá nào"
          }
          description={
            hasFilters
              ? "Thử chọn mức sao khác hoặc xóa bộ lọc để xem lại toàn bộ đánh giá đã gửi."
              : "Khi đơn hàng ở trạng thái Đã giao thành công, bạn có thể mở chi tiết đơn để gửi đánh giá dịch vụ."
          }
          action={
            hasFilters ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => updateParams({ rating: "", page: "1" })}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Link
                to={`${CUSTOMER_ROUTES.ORDERS}?status=delivered`}
                className="inline-flex h-11 items-center justify-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
              >
                Xem các đơn đã giao
              </Link>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <ul className="divide-y divide-border-subtle">
            {feedbacks.map((item) => {
              const linkedOrder =
                item.orderId && typeof item.orderId === "object"
                  ? item.orderId
                  : null;
              const driverName =
                item.driverId?.userId?.fullName || item.driverId?.driverCode;

              return (
                <li key={item._id} className="space-y-3 p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        {linkedOrder ? (
                          <Link
                            to={buildCustomerOrderDetailPath(linkedOrder._id)}
                            className="text-sm font-semibold text-brand-700 hover:underline"
                          >
                            Đơn {linkedOrder.orderCode}
                          </Link>
                        ) : (
                          <span className="text-sm font-semibold text-ink-primary">
                            Đơn hàng
                          </span>
                        )}
                        <StarRow rating={item.rating} />
                        <span className="text-xs font-medium text-ink-secondary">
                          {item.rating}/5 · {RATING_LABELS[item.rating] || ""}
                        </span>
                      </div>

                      <p className="text-xs text-ink-muted">
                        Gửi lúc {formatDateTime(item.createdAt)}
                        {driverName ? ` · Tài xế: ${driverName}` : ""}
                        {item.tripId?.tripCode
                          ? ` · Chuyến: ${item.tripId.tripCode}`
                          : ""}
                      </p>
                    </div>

                    {linkedOrder && (
                      <Link
                        to={buildCustomerOrderDetailPath(linkedOrder._id)}
                        className="inline-flex h-9 shrink-0 items-center rounded-lg border border-border-subtle px-3 text-xs font-semibold text-ink-primary transition-colors hover:bg-slate-100"
                      >
                        Chi tiết đơn
                      </Link>
                    )}
                  </div>

                  {item.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((tag) => (
                        <Badge key={tag} tone="neutral">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  )}

                  {item.comment && (
                    <p className="text-sm leading-relaxed text-ink-secondary">
                      {item.comment}
                    </p>
                  )}

                  {item.driverResponse && (
                    <div className="rounded-lg border-l-2 border-brand-600 bg-surface-muted px-3.5 py-2.5">
                      <p className="text-xs font-semibold text-ink-primary">
                        Phản hồi từ Movra
                      </p>
                      <p className="mt-1 text-sm text-ink-secondary">
                        {item.driverResponse}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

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
  );
}
