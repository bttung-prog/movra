import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Bell, Check, CheckCheck, Mail } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Pagination from "@/components/common/Pagination";
import { SkeletonBlock } from "@/components/common/Skeleton";
import { notificationApi } from "@/features/customer/api/notificationApi";
import {
  NOTIFICATION_READ_FILTER_OPTIONS,
  NOTIFICATION_TYPE_META,
  resolveNotificationTarget,
} from "@/features/customer/constants/notificationMeta";
import { getApiErrorMessage } from "@/lib/axios";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const isReadFilter = searchParams.get("isRead") || "";
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["customer", "notifications", { isRead: isReadFilter, page }],
    queryFn: () =>
      notificationApi.getMyNotifications({
        page,
        limit: 15,
        ...(isReadFilter ? { isRead: isReadFilter } : {}),
      }),
  });

  const markAsReadMutation = useMutation({
    mutationFn: (notificationId) => notificationApi.markAsRead(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["customer", "notifications"],
      });
    },
    onError: (err) => {
      toast.error(
        getApiErrorMessage(err, "Không thể cập nhật trạng thái thông báo"),
      );
    },
  });

  const markAsUnreadMutation = useMutation({
    mutationFn: (notificationId) =>
      notificationApi.markAsUnread(notificationId),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["customer", "notifications"],
      });
    },
    onError: (err) => {
      toast.error(
        getApiErrorMessage(err, "Không thể đánh dấu thông báo là chưa đọc"),
      );
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => {
      toast.success("Đã đánh dấu tất cả thông báo là đã đọc");
      queryClient.invalidateQueries({
        queryKey: ["customer", "notifications"],
      });
    },
    onError: (err) => {
      toast.error(
        getApiErrorMessage(err, "Không thể đánh dấu tất cả thông báo"),
      );
    },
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

  const handleOpenTarget = (item, target) => {
    if (!item.isRead) {
      markAsReadMutation.mutate(item._id);
    }
    navigate(target.to);
  };

  const notifications = data?.notifications ?? [];
  const unreadCount = data?.unreadCount ?? 0;
  const pagination = data?.pagination ?? {
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
              Thông báo
            </h1>
            {unreadCount > 0 && (
              <Badge tone="info">{unreadCount} chưa đọc</Badge>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Cập nhật trạng thái vận đơn, hóa đơn, thanh toán và đối soát COD
            theo thời gian thực.
          </p>
        </div>

        {unreadCount > 0 && (
          <Button
            type="button"
            variant="outline"
            isLoading={markAllMutation.isPending}
            onClick={() => markAllMutation.mutate()}
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Đánh dấu tất cả đã đọc
          </Button>
        )}
      </div>

      {/* Filter Bar */}
      <section
        aria-label="Bộ lọc trạng thái đọc thông báo"
        className="flex flex-wrap items-center gap-2"
      >
        {NOTIFICATION_READ_FILTER_OPTIONS.map((option) => {
          const isSelected = isReadFilter === option.value;
          return (
            <button
              key={option.value || "all"}
              type="button"
              aria-pressed={isSelected}
              onClick={() => updateParams({ isRead: option.value, page: "1" })}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none",
                isSelected
                  ? "border-brand-600 bg-brand-50 font-semibold text-brand-800"
                  : "border-border-subtle bg-surface text-ink-secondary hover:bg-slate-100 hover:text-ink-primary",
              )}
            >
              {option.label}
              {option.value === "false" && unreadCount > 0
                ? ` (${unreadCount})`
                : ""}
            </button>
          );
        })}
      </section>

      {/* Notification List */}
      {isLoading ? (
        <div
          className="space-y-3"
          aria-busy="true"
          aria-label="Đang tải danh sách thông báo"
        >
          <SkeletonBlock className="h-24 w-full rounded-xl" />
          <SkeletonBlock className="h-24 w-full rounded-xl" />
          <SkeletonBlock className="h-24 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Không thể tải danh sách thông báo"
          message={getApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={
            isReadFilter === "false"
              ? "Bạn không có thông báo chưa đọc"
              : isReadFilter === "true"
                ? "Chưa có thông báo đã đọc"
                : "Chưa có thông báo nào"
          }
          description={
            isReadFilter
              ? "Chuyển sang mục Tất cả để xem toàn bộ lịch sử thông báo của tài khoản."
              : "Thông báo về vận đơn, hóa đơn và thanh toán sẽ xuất hiện tại đây khi có cập nhật mới."
          }
          action={
            isReadFilter ? (
              <Button
                type="button"
                variant="secondary"
                onClick={() => updateParams({ isRead: "", page: "1" })}
              >
                Xem tất cả thông báo
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
          <ul className="divide-y divide-border-subtle">
            {notifications.map((item) => {
              const typeMeta = NOTIFICATION_TYPE_META[item.type] || {
                label: "Thông báo",
                tone: "neutral",
                icon: Bell,
              };
              const TypeIcon = typeMeta.icon;
              const target = resolveNotificationTarget(item);
              const isUpdatingReadState =
                (markAsReadMutation.isPending &&
                  markAsReadMutation.variables === item._id) ||
                (markAsUnreadMutation.isPending &&
                  markAsUnreadMutation.variables === item._id);

              return (
                <li
                  key={item._id}
                  className={cn(
                    "flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:p-5",
                    !item.isRead
                      ? "bg-brand-50/35 hover:bg-brand-50/60"
                      : "bg-surface hover:bg-surface-muted/50",
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3.5">
                    <div
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        !item.isRead
                          ? "bg-brand-100 text-brand-700"
                          : "bg-slate-100 text-slate-600",
                      )}
                    >
                      <TypeIcon className="h-4 w-4" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {!item.isRead && (
                          <span
                            aria-label="Chưa đọc"
                            className="h-2 w-2 shrink-0 rounded-full bg-brand-600"
                          />
                        )}
                        <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
                        <span className="text-xs text-ink-muted">
                          {formatDateTime(item.createdAt)}
                        </span>
                      </div>

                      <p
                        className={cn(
                          "text-sm text-ink-primary",
                          !item.isRead ? "font-semibold" : "font-medium",
                        )}
                      >
                        {item.title}
                      </p>

                      <p className="text-sm leading-relaxed text-ink-secondary">
                        {item.message}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                    {target && (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleOpenTarget(item, target)}
                      >
                        <span>{target.label}</span>
                        <ArrowUpRight
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Button>
                    )}

                    {!item.isRead ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 sm:min-h-0"
                        isLoading={isUpdatingReadState}
                        disabled={markAllMutation.isPending}
                        onClick={() => markAsReadMutation.mutate(item._id)}
                      >
                        {!isUpdatingReadState && (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Đã đọc
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 sm:min-h-0"
                        isLoading={isUpdatingReadState}
                        disabled={markAllMutation.isPending}
                        onClick={() => markAsUnreadMutation.mutate(item._id)}
                      >
                        {!isUpdatingReadState && (
                          <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Đánh dấu chưa đọc
                      </Button>
                    )}
                  </div>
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
