import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

export default function Pagination({
  page = 1,
  totalPages = 1,
  total = 0,
  limit = 10,
  onPageChange,
  className,
}) {
  if (totalPages <= 1 && total <= limit) {
    return null;
  }

  const safeTotalPages = Math.max(1, totalPages);
  const startItem = total === 0 ? 0 : (page - 1) * limit + 1;
  const endItem = Math.min(total, page * limit);

  return (
    <nav
      aria-label="Phân trang"
      className={cn(
        "flex flex-col items-center justify-between gap-3 border-t border-border-subtle px-4 py-3 sm:flex-row sm:px-5",
        className,
      )}
    >
      <p className="text-sm text-ink-secondary">
        Hiển thị{" "}
        <span className="font-medium text-ink-primary">{startItem}</span>
        {" - "}
        <span className="font-medium text-ink-primary">
          {endItem}
        </span> trên{" "}
        <span className="font-medium text-ink-primary">{total}</span> kết quả
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Trang trước"
          className="inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-ink-primary transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none disabled:opacity-50"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span>Trước</span>
        </button>

        <span className="px-2 text-sm font-medium text-ink-secondary">
          Trang {page} / {safeTotalPages}
        </span>

        <button
          type="button"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Trang sau"
          className="inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-ink-primary transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none disabled:opacity-50"
        >
          <span>Sau</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
