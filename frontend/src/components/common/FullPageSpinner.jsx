import { Loader2 } from "lucide-react";

export default function FullPageSpinner({
  message = "Đang tải phiên làm việc...",
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface-muted px-4"
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-100 text-brand-600">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-ink-secondary">{message}</p>
    </div>
  );
}
