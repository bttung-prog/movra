import { cn } from "@/lib/utils";

export function SkeletonBlock({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-slate-200/80", className)}
    />
  );
}

export function TableSkeleton({ rows = 5, columns = 5 }) {
  return (
    <div
      aria-busy="true"
      aria-label="Đang tải danh sách dữ liệu"
      className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface"
    >
      <div className="px-4 py-3 text-xs font-medium text-ink-muted">
        Đang tải dữ liệu...
      </div>
      {Array.from({ length: rows }).map((_, rowIdx) => (
        <div
          key={rowIdx}
          className="grid gap-3 px-4 py-4 sm:grid-cols-5"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
          }}
        >
          {Array.from({ length: columns }).map((__, colIdx) => (
            <SkeletonBlock key={colIdx} className="h-4 w-4/5" />
          ))}
        </div>
      ))}
    </div>
  );
}
