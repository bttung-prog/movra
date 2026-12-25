import { useId } from "react";

import { cn } from "@/lib/utils";

export default function Textarea({
  label,
  error,
  id,
  rows = 3,
  className,
  containerClassName,
  ref,
  ...props
}) {
  const generatedId = useId();
  const textareaId = id || generatedId;

  return (
    <div className={cn("space-y-1.5", containerClassName)}>
      {label && (
        <label
          htmlFor={textareaId}
          className="block text-sm font-medium text-slate-700"
        >
          {label}
        </label>
      )}

      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${textareaId}-error` : undefined}
        className={cn(
          "w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:outline-none disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500",
          error
            ? "border-red-500 focus:border-red-600 focus:ring-4 focus:ring-red-100"
            : "border-slate-300 hover:border-slate-400 focus:border-brand-600 focus:ring-4 focus:ring-brand-100",
          className,
        )}
        {...props}
      />

      {error && (
        <p
          id={`${textareaId}-error`}
          className="text-xs font-medium text-danger"
        >
          {error}
        </p>
      )}
    </div>
  );
}
