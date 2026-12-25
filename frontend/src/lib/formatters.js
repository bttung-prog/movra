import { API_BASE_URL } from "@/lib/axios";

const vndFormatter = new Intl.NumberFormat("vi-VN");

const dateTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const dateFormatter = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatCurrency(amount) {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) {
    return "0 đ";
  }
  return `${vndFormatter.format(Math.round(Number(amount)))} đ`;
}

export function formatNumber(value, maxFractionDigits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "0";
  }
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: maxFractionDigits,
  }).format(Number(value));
}

export function formatDateTime(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return dateTimeFormatter.format(date);
}

export function formatDate(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return dateFormatter.format(date);
}

export function formatFullAddress(address) {
  if (!address) {
    return "";
  }
  return [address.detail, address.ward, address.district, address.province]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(", ");
}

export function resolveBackendAssetUrl(assetPath) {
  if (!assetPath) {
    return null;
  }
  if (/^https?:\/\//i.test(assetPath)) {
    return assetPath;
  }
  const origin = API_BASE_URL.replace(/\/api\/v1\/?$/i, "");
  const normalizedPath = assetPath.startsWith("/")
    ? assetPath
    : `/${assetPath}`;
  return `${origin}${normalizedPath}`;
}
