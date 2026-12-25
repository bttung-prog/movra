import { Clock, MapPin } from "lucide-react";

import Badge from "@/components/common/Badge";
import { ORDER_STATUS_META } from "@/constants/orderStatus";
import { formatDateTime } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function TrackingTimeline({ logs = [], className }) {
  if (!logs || logs.length === 0) {
    return (
      <p className="text-sm text-ink-muted">
        Chưa có bản ghi hành trình nào cho đơn hàng này.
      </p>
    );
  }

  return (
    <ol
      className={cn(
        "relative space-y-5 border-l-2 border-slate-200 pl-5",
        className,
      )}
    >
      {logs.map((log, index) => {
        const meta = ORDER_STATUS_META[log.status] || {
          label: log.status,
          tone: "neutral",
        };
        const isFirst = index === 0;

        return (
          <li
            key={log._id || `${log.status}-${log.createdAt}-${index}`}
            className="relative"
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1.5 -left-[27px] h-3 w-3 rounded-full border-2 border-white",
                isFirst ? "bg-brand-600" : "bg-slate-400",
              )}
            />

            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={meta.tone}>{meta.label}</Badge>
                <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {formatDateTime(log.createdAt || log.timestamp)}
                </span>
              </div>

              {log.address && (
                <p className="flex items-start gap-1.5 text-sm text-ink-primary">
                  <MapPin
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                  <span>{log.address}</span>
                </p>
              )}

              {log.notes && (
                <p className="text-sm text-ink-secondary">{log.notes}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
