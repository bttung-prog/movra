import {
  SERVICE_TYPE_LABELS,
  SHIPPING_MODE_LABELS,
} from "@/constants/orderStatus";
import { formatCurrency, formatNumber } from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function FeeBreakdownCard({
  quote,
  codAmount = 0,
  title = "Chi tiết cước dự kiến",
  footer,
  className,
}) {
  if (!quote) {
    return null;
  }

  const breakdown = quote.breakdown || {};
  const totalShippingFee =
    quote.totalShippingFee ?? breakdown.totalShippingFee ?? 0;
  const discountAmount = quote.discountAmount ?? breakdown.discountAmount ?? 0;
  const discountRate = quote.discountRate ?? breakdown.discountRate ?? 0;
  const routing = quote.routingBreakdown;
  const numericCod = Number(codAmount) > 0 ? Number(codAmount) : 0;

  return (
    <section
      aria-label={title}
      className={cn(
        "rounded-xl border border-border-subtle bg-surface p-5",
        className,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-subtle pb-4">
        <div>
          <h3 className="text-base font-semibold text-ink-primary">{title}</h3>
          <p className="mt-0.5 text-xs text-ink-muted">
            {quote.rateName ||
              SERVICE_TYPE_LABELS[quote.serviceType] ||
              "Tiêu chuẩn"}
            {" · "}
            {SHIPPING_MODE_LABELS[quote.shippingMode] || quote.shippingMode}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-ink-muted">Cước vận chuyển</p>
          <p className="text-xl font-bold tracking-tight text-brand-700">
            {formatCurrency(totalShippingFee)}
          </p>
        </div>
      </div>

      {/* Physical metrics */}
      <dl className="grid grid-cols-2 gap-3 border-b border-border-subtle py-4 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-ink-muted">Cân nặng thực</dt>
          <dd className="mt-0.5 font-semibold text-ink-primary">
            {formatNumber(quote.actualWeight)} kg
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Quy đổi thể tích</dt>
          <dd className="mt-0.5 font-semibold text-ink-primary">
            {formatNumber(quote.volumetricWeight)} kg
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Cân tính cước</dt>
          <dd className="mt-0.5 font-semibold text-ink-primary">
            {formatNumber(quote.billableWeight)} kg
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Quãng đường</dt>
          <dd className="mt-0.5 font-semibold text-ink-primary">
            {formatNumber(quote.distance)} km
          </dd>
        </div>
      </dl>

      {routing && (
        <div className="border-b border-border-subtle py-3 text-xs text-ink-secondary">
          <p className="font-medium text-ink-primary">Phân bổ chặng tuyến</p>
          <p className="mt-1">
            Lấy hàng: {formatNumber(routing.pickupDistanceKm)} km
            {routing.routeDistanceKm > 0 &&
              ` · Trung chuyển kho: ${formatNumber(routing.routeDistanceKm)} km`}
            {` · Giao hàng: ${formatNumber(routing.deliveryDistanceKm)} km`}
          </p>
        </div>
      )}

      {/* Fee lines */}
      <dl className="space-y-2.5 py-4 text-sm">
        <div className="flex items-center justify-between gap-4">
          <dt className="text-ink-secondary">Cước cơ bản</dt>
          <dd className="font-medium text-ink-primary">
            {formatCurrency(breakdown.basePrice)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-ink-secondary">Phụ phí trọng lượng vượt mức</dt>
          <dd className="font-medium text-ink-primary">
            {formatCurrency(breakdown.weightFee)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-4">
          <dt className="text-ink-secondary">Phụ phí quãng đường</dt>
          <dd className="font-medium text-ink-primary">
            {formatCurrency(breakdown.distanceFee)}
          </dd>
        </div>
        {Number(breakdown.surchargeAmount) > 0 && (
          <div className="flex items-center justify-between gap-4">
            <dt className="text-ink-secondary">Phụ phí loại hàng hóa</dt>
            <dd className="font-medium text-ink-primary">
              {formatCurrency(breakdown.surchargeAmount)}
            </dd>
          </div>
        )}
        {discountAmount > 0 && (
          <div className="flex items-center justify-between gap-4 text-emerald-700">
            <dt>Chiết khấu hợp đồng ({formatNumber(discountRate)}%)</dt>
            <dd className="font-medium">-{formatCurrency(discountAmount)}</dd>
          </div>
        )}
        {numericCod > 0 && (
          <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-2.5">
            <dt className="text-ink-secondary">Tiền thu hộ COD</dt>
            <dd className="font-medium text-ink-primary">
              {formatCurrency(numericCod)}
            </dd>
          </div>
        )}
        <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-2.5 text-base font-semibold text-ink-primary">
          <dt>
            {numericCod > 0
              ? "Tổng giá trị đơn (Cước + COD)"
              : "Tổng cước dự kiến"}
          </dt>
          <dd className="text-brand-700">
            {formatCurrency(totalShippingFee + numericCod)}
          </dd>
        </div>
      </dl>

      {footer && <div className="pt-2">{footer}</div>}
    </section>
  );
}
