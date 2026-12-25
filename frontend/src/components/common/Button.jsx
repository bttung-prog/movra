import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const VARIANT_CLASSES = {
  primary:
    "bg-brand-600 text-white shadow-xs hover:bg-brand-700 active:bg-brand-800 focus-visible:ring-brand-500/35",
  secondary:
    "border border-slate-200 bg-slate-100 text-ink-primary hover:bg-slate-200/80 active:bg-slate-200 focus-visible:ring-brand-500/30",
  outline:
    "border border-slate-300 bg-white text-ink-primary hover:bg-slate-50 active:bg-slate-100 focus-visible:ring-brand-500/30",
  ghost:
    "bg-transparent text-ink-secondary hover:bg-slate-100 hover:text-ink-primary focus-visible:ring-brand-500/30",
};

const SIZE_CLASSES = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm",
  lg: "h-12 px-5 text-base",
};

export default function Button({
  children,
  type = "button",
  variant = "primary",
  size = "md",
  fullWidth = false,
  isLoading = false,
  disabled = false,
  className,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={cn(
        "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:ring-4 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className,
      )}
      {...props}
    >
      {isLoading && (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}
