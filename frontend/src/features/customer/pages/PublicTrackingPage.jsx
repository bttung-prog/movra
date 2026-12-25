import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PackageSearch, Search } from "lucide-react";
import { useSearchParams } from "react-router-dom";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import { SkeletonBlock } from "@/components/common/Skeleton";
import {
  ORDER_STATUS_META,
  SERVICE_TYPE_LABELS,
} from "@/constants/orderStatus";
import { orderApi } from "@/features/customer/api/orderApi";
import TrackingTimeline from "@/features/customer/components/TrackingTimeline";
import { getApiErrorMessage } from "@/lib/axios";
import { formatDateTime, formatNumber } from "@/lib/formatters";

export default function PublicTrackingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const codeFromUrl = (searchParams.get("code") || "").trim();
  const [draftCode, setDraftCode] = useState(null);
  const codeInput = draftCode ?? codeFromUrl;

  const {
    data: trackingInfo,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["orders", "public-tracking", codeFromUrl],
    queryFn: () => orderApi.getPublicTracking(codeFromUrl),
    enabled: Boolean(codeFromUrl),
    retry: false,
  });

  const handleSubmit = (event) => {
    event.preventDefault();
    const cleaned = codeInput.trim();
    setDraftCode(null);
    if (!cleaned) {
      setSearchParams({});
      return;
    }
    setSearchParams({ code: cleaned });
  };

  const statusMeta = trackingInfo
    ? ORDER_STATUS_META[trackingInfo.status] || {
        label: trackingInfo.status,
        tone: "neutral",
      }
    : null;

  const sortedLogs = trackingInfo?.trackingLogs
    ? [...trackingInfo.trackingLogs].reverse()
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
        Tra cứu hành trình vận đơn
      </h1>

      {/* Search Form */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface p-4 sm:flex-row"
      >
        <div className="relative flex-1">
          <label htmlFor="tracking-code-input" className="sr-only">
            Mã vận đơn
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            id="tracking-code-input"
            type="text"
            value={codeInput}
            onChange={(event) => setDraftCode(event.target.value)}
            placeholder="Nhập mã vận đơn (ví dụ: ORD-...)"
            className="h-11 w-full rounded-lg border border-slate-300 bg-white pr-4 pl-10 text-sm text-ink-primary placeholder:text-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100 focus:outline-none"
          />
        </div>
        <Button type="submit">Tra cứu vận đơn</Button>
      </form>

      {/* Result */}
      {!codeFromUrl ? (
        <EmptyState
          icon={PackageSearch}
          title="Nhập mã vận đơn để bắt đầu tra cứu"
          description="Mã vận đơn có dạng ORD-... hiển thị trong danh sách đơn hàng hoặc hóa đơn của bạn."
        />
      ) : isLoading ? (
        <div
          aria-busy="true"
          aria-label="Đang tra cứu vận đơn"
          className="space-y-4 rounded-xl border border-border-subtle bg-surface p-5"
        >
          <SkeletonBlock className="h-6 w-44" />
          <SkeletonBlock className="h-16 w-full" />
          <SkeletonBlock className="h-24 w-full" />
        </div>
      ) : isError ? (
        <ErrorState
          title={`Không tìm thấy vận đơn "${codeFromUrl}"`}
          message={getApiErrorMessage(
            error,
            "Kiểm tra lại mã vận đơn và thử tra cứu lại.",
          )}
          onRetry={refetch}
        />
      ) : trackingInfo ? (
        <div className="space-y-6">
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <p className="text-xs font-medium text-ink-muted">MÃ VẬN ĐƠN</p>
                <h2 className="mt-0.5 text-xl font-bold text-ink-primary">
                  {trackingInfo.orderCode}
                </h2>
              </div>
              {statusMeta && (
                <Badge tone={statusMeta.tone} className="px-3 py-1 text-sm">
                  {statusMeta.label}
                </Badge>
              )}
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-xs text-ink-muted">Gói dịch vụ</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {SERVICE_TYPE_LABELS[trackingInfo.type] || trackingInfo.type}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Khối lượng</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {formatNumber(trackingInfo.weight)} kg
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Ngày tạo đơn</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {formatDateTime(trackingInfo.createdAt)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">Ngày giao thành công</dt>
                <dd className="mt-0.5 font-medium text-ink-primary">
                  {formatDateTime(trackingInfo.deliveredAt)}
                </dd>
              </div>
            </dl>
          </section>

          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h3 className="mb-4 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              Chi tiết các mốc hành trình
            </h3>
            <TrackingTimeline logs={sortedLogs} />
          </section>
        </div>
      ) : null}
    </div>
  );
}
