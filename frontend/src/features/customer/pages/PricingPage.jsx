import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Calculator, FileText, MapPin, PackagePlus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";

import Badge from "@/components/common/Badge";
import Button from "@/components/common/Button";
import EmptyState from "@/components/common/EmptyState";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import LocationMapPicker from "@/components/common/LocationMapPicker";
import Pagination from "@/components/common/Pagination";
import Select from "@/components/common/Select";
import { SkeletonBlock, TableSkeleton } from "@/components/common/Skeleton";
import {
  SERVICE_TYPE_LABELS,
  SERVICE_TYPE_OPTIONS,
  SHIPPING_MODE_OPTIONS,
} from "@/constants/orderStatus";
import { addressApi } from "@/features/customer/api/addressApi";
import { pricingApi } from "@/features/customer/api/pricingApi";
import FeeBreakdownCard from "@/features/customer/components/FeeBreakdownCard";
import { CUSTOMER_ROUTES } from "@/features/customer/constants/routes";
import { pricingSchema } from "@/features/customer/schemas/pricingSchema";
import { getApiErrorMessage } from "@/lib/axios";
import {
  formatCurrency,
  formatFullAddress,
  formatNumber,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";

export default function PricingPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "rates" ? "rates" : "calculate";
  const rateServiceFilter = searchParams.get("serviceType") || "";
  const ratePage = Math.max(1, Number(searchParams.get("page")) || 1);

  const [quoteResult, setQuoteResult] = useState(null);
  const [chosenPickupAddressId, setChosenPickupAddressId] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");

  const {
    data: addresses = [],
    isLoading: isLoadingAddresses,
    isError: isAddressesError,
    error: addressesError,
    refetch: refetchAddresses,
  } = useQuery({
    queryKey: ["customer", "addresses"],
    queryFn: addressApi.getAll,
  });

  const { data: categoriesData } = useQuery({
    queryKey: ["goods-categories", "active"],
    queryFn: () =>
      pricingApi.getGoodsCategories({ limit: 100, status: "active" }),
  });

  const categories = categoriesData?.categories ?? [];

  const {
    data: ratesData,
    isLoading: isLoadingRates,
    isError: isRatesError,
    error: ratesError,
    refetch: refetchRates,
  } = useQuery({
    queryKey: ["pricing", "rates", rateServiceFilter, ratePage],
    queryFn: () =>
      pricingApi.getRates({
        page: ratePage,
        limit: 10,
        isActive: true,
        ...(rateServiceFilter ? { serviceType: rateServiceFilter } : {}),
      }),
    enabled: activeTab === "rates",
  });

  const {
    register,
    handleSubmit,
    setValue,
    control,
    getValues,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(pricingSchema),
    defaultValues: {
      inputMode: "coordinates",
      serviceType: "standard",
      shippingMode: "consolidated",
      goodsCategoryId: "",
      weight: 5,
      length: 30,
      width: 20,
      height: 15,
      quantity: 1,
      distance: "",
      pickupLatitude: "",
      pickupLongitude: "",
      deliveryLatitude: "",
      deliveryLongitude: "",
    },
  });

  const inputMode = useWatch({ control, name: "inputMode" });
  const deliveryLat = useWatch({ control, name: "deliveryLatitude" });
  const deliveryLng = useWatch({ control, name: "deliveryLongitude" });

  const defaultPickupAddress = useMemo(() => {
    if (addresses.length === 0) {
      return null;
    }
    return addresses.find((item) => item.isDefault) || addresses[0];
  }, [addresses]);

  const activePickupAddress = useMemo(
    () =>
      addresses.find((item) => item._id === chosenPickupAddressId) ||
      defaultPickupAddress,
    [addresses, chosenPickupAddressId, defaultPickupAddress],
  );

  // Sync pickup coordinates strictly from the selected saved pickup address
  useEffect(() => {
    if (!activePickupAddress) {
      return;
    }

    setValue("pickupLatitude", activePickupAddress.latitude);
    setValue("pickupLongitude", activePickupAddress.longitude);
  }, [activePickupAddress, setValue]);

  const calculateMutation = useMutation({
    mutationFn: pricingApi.calculate,
    onSuccess: (data) => {
      setQuoteResult(data);
    },
    onError: (err) => {
      setQuoteResult(null);
      toast.error(getApiErrorMessage(err, "Không thể tính cước lúc này"));
    },
  });

  const handleTabChange = (nextTab) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("tab", nextTab);
    if (nextTab !== "rates") {
      nextParams.delete("page");
      nextParams.delete("serviceType");
    }
    setSearchParams(nextParams);
  };

  const handlePickSavedPickupAddress = (addressId) => {
    setChosenPickupAddressId(addressId);
    const selected = addresses.find((item) => item._id === addressId);
    if (!selected) {
      return;
    }

    setValue("pickupLatitude", selected.latitude, { shouldValidate: true });
    setValue("pickupLongitude", selected.longitude, { shouldValidate: true });
  };

  const onSubmit = (values) => {
    const payload = {
      serviceType: values.serviceType,
      shippingMode: values.shippingMode,
      weight: Number(values.weight),
      length: Number(values.length),
      width: Number(values.width),
      height: Number(values.height),
      quantity: Number(values.quantity),
      ...(values.goodsCategoryId
        ? { goodsCategoryId: values.goodsCategoryId }
        : {}),
    };

    if (values.inputMode === "distance") {
      payload.distance = Number(values.distance);
    } else {
      payload.pickupLocation = {
        latitude: Number(values.pickupLatitude),
        longitude: Number(values.pickupLongitude),
      };
      payload.deliveryLocation = {
        latitude: Number(values.deliveryLatitude),
        longitude: Number(values.deliveryLongitude),
      };
    }

    calculateMutation.mutate(payload);
  };

  const handleProceedToCreateOrder = () => {
    const values = getValues();
    navigate(CUSTOMER_ROUTES.ORDER_CREATE, {
      state: {
        prefillFromPricing: {
          serviceType: values.serviceType,
          shippingMode: values.shippingMode,
          goodCategory: values.goodsCategoryId || "",
          weight: Number(values.weight),
          length: Number(values.length),
          width: Number(values.width),
          height: Number(values.height),
          quantity: Number(values.quantity),
          pickupLocation:
            Number.isFinite(Number(values.pickupLatitude)) &&
            Number.isFinite(Number(values.pickupLongitude)) &&
            values.pickupLatitude !== ""
              ? {
                  latitude: Number(values.pickupLatitude),
                  longitude: Number(values.pickupLongitude),
                }
              : null,
          deliveryLocation:
            Number.isFinite(Number(values.deliveryLatitude)) &&
            Number.isFinite(Number(values.deliveryLongitude)) &&
            values.deliveryLatitude !== ""
              ? {
                  latitude: Number(values.deliveryLatitude),
                  longitude: Number(values.deliveryLongitude),
                }
              : null,
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Ước tính cước & Bảng giá
        </h1>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Chế độ xem giá cước"
          className="inline-flex rounded-lg border border-border-subtle bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "calculate"}
            onClick={() => handleTabChange("calculate")}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors",
              activeTab === "calculate"
                ? "bg-brand-600 text-white"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            <Calculator className="h-4 w-4" aria-hidden="true" />
            Ước tính cước
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rates"}
            onClick={() => handleTabChange("rates")}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors",
              activeTab === "rates"
                ? "bg-brand-600 text-white"
                : "text-ink-secondary hover:text-ink-primary",
            )}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Bảng giá dịch vụ
          </button>
        </div>
      </div>

      {activeTab === "calculate" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-6 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6 lg:col-span-7"
            noValidate
          >
            {/* Package & Service */}
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-ink-primary">
                1. Thông số kiện hàng & Dịch vụ
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select
                  label="Hình thức vận chuyển"
                  options={SHIPPING_MODE_OPTIONS}
                  error={errors.shippingMode?.message}
                  {...register("shippingMode")}
                />
                <Select
                  label="Gói dịch vụ"
                  options={SERVICE_TYPE_OPTIONS}
                  error={errors.serviceType?.message}
                  {...register("serviceType")}
                />
                <Select
                  label="Loại hàng hóa"
                  placeholder="Không chọn (tùy chọn)"
                  options={categories.map((cat) => ({
                    value: cat._id,
                    label: cat.goodsCategoryName,
                  }))}
                  error={errors.goodsCategoryId?.message}
                  {...register("goodsCategoryId")}
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <Input
                  label="Cân nặng (kg)"
                  type="number"
                  step="any"
                  min="0.1"
                  error={errors.weight?.message}
                  {...register("weight")}
                />
                <Input
                  label="Dài (cm)"
                  type="number"
                  step="any"
                  min="1"
                  error={errors.length?.message}
                  {...register("length")}
                />
                <Input
                  label="Rộng (cm)"
                  type="number"
                  step="any"
                  min="1"
                  error={errors.width?.message}
                  {...register("width")}
                />
                <Input
                  label="Cao (cm)"
                  type="number"
                  step="any"
                  min="1"
                  error={errors.height?.message}
                  {...register("height")}
                />
                <Input
                  label="Số kiện"
                  type="number"
                  min="1"
                  step="1"
                  error={errors.quantity?.message}
                  {...register("quantity")}
                />
              </div>
            </div>

            {/* Route / Distance */}
            <div className="space-y-4 border-t border-border-subtle pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-ink-primary">
                  2. Điểm lấy & giao hàng
                </h2>

                <div className="inline-flex rounded-lg border border-slate-300 bg-surface-muted p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setValue("inputMode", "coordinates")}
                    className={cn(
                      "rounded-md px-3 py-1.5 font-medium transition-colors",
                      inputMode === "coordinates"
                        ? "bg-white text-ink-primary shadow-xs"
                        : "text-ink-secondary hover:text-ink-primary",
                    )}
                  >
                    Theo tọa độ thực tế
                  </button>
                  <button
                    type="button"
                    onClick={() => setValue("inputMode", "distance")}
                    className={cn(
                      "rounded-md px-3 py-1.5 font-medium transition-colors",
                      inputMode === "distance"
                        ? "bg-white text-ink-primary shadow-xs"
                        : "text-ink-secondary hover:text-ink-primary",
                    )}
                  >
                    Nhập nhanh số km
                  </button>
                </div>
              </div>

              {inputMode === "distance" ? (
                <div className="max-w-xs">
                  <Input
                    label="Quãng đường dự kiến (km)"
                    type="number"
                    step="0.1"
                    min="0.1"
                    placeholder="Ví dụ: 15"
                    error={errors.distance?.message}
                    {...register("distance")}
                  />
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Pickup */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                        <MapPin
                          className="h-4 w-4 text-brand-600"
                          aria-hidden="true"
                        />
                        Điểm lấy hàng
                      </span>
                      <Link
                        to={CUSTOMER_ROUTES.ADDRESSES}
                        className="text-xs font-semibold text-brand-700 hover:underline"
                      >
                        Quản lý Sổ địa chỉ
                      </Link>
                    </div>

                    {isLoadingAddresses ? (
                      <div className="space-y-3" aria-busy="true">
                        <SkeletonBlock className="h-11 w-full" />
                        <SkeletonBlock className="h-14 w-full" />
                      </div>
                    ) : isAddressesError ? (
                      <ErrorState
                        title="Không thể tải Sổ địa chỉ"
                        message={getApiErrorMessage(addressesError)}
                        onRetry={refetchAddresses}
                      />
                    ) : addresses.length === 0 ? (
                      <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="space-y-1">
                          <p className="text-sm font-semibold text-amber-950">
                            Chưa có địa chỉ lấy hàng trong Sổ địa chỉ
                          </p>
                          <p className="text-xs text-amber-900/80">
                            Thêm ít nhất 1 địa chỉ gửi hàng để tính cước theo
                            tọa độ thực tế, hoặc chuyển sang chế độ Nhập nhanh
                            số km.
                          </p>
                        </div>
                        <Link
                          to={CUSTOMER_ROUTES.ADDRESSES}
                          className="inline-flex h-10 shrink-0 items-center justify-center rounded-lg bg-brand-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-brand-700"
                        >
                          Đi tới Sổ địa chỉ
                        </Link>
                      </div>
                    ) : (
                      <>
                        <Select
                          label="Chọn địa chỉ lấy hàng từ Sổ địa chỉ *"
                          value={activePickupAddress?._id || ""}
                          onChange={(event) =>
                            handlePickSavedPickupAddress(event.target.value)
                          }
                          error={
                            errors.pickupLatitude?.message ||
                            errors.pickupLongitude?.message
                          }
                          options={addresses.map((addr) => ({
                            value: addr._id,
                            label: `${addr.isDefault ? "[Mặc định] " : ""}${addr.label || addr.receiverName} (${formatFullAddress(addr)})`,
                          }))}
                        />

                        {activePickupAddress && (
                          <div className="rounded-lg border border-border-subtle bg-surface-muted px-4 py-3 text-sm">
                            <p className="text-xs font-medium text-ink-muted">
                              Địa chỉ lấy hàng đã chọn
                            </p>
                            <p className="mt-1 font-medium text-ink-primary">
                              {formatFullAddress(activePickupAddress)}
                            </p>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {/* Delivery */}
                  <div className="space-y-3 border-t border-border-subtle pt-5">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
                      <MapPin
                        className="h-4 w-4 text-emerald-600"
                        aria-hidden="true"
                      />
                      Điểm giao hàng
                    </span>

                    <LocationMapPicker
                      label="Địa chỉ giao hàng *"
                      searchValue={deliveryAddress}
                      onSearchChange={setDeliveryAddress}
                      searchPlaceholder="Nhập số nhà, tên đường, phường/xã, quận/huyện và chọn gợi ý..."
                      latitude={deliveryLat}
                      longitude={deliveryLng}
                      onChange={({ latitude, longitude }) => {
                        setValue("deliveryLatitude", latitude, {
                          shouldValidate: true,
                        });
                        setValue("deliveryLongitude", longitude, {
                          shouldValidate: true,
                        });
                      }}
                      onAddressSelect={(addr) => {
                        if (!deliveryAddress.trim() && addr.displayName) {
                          setDeliveryAddress(addr.displayName);
                        }
                      }}
                      error={errors.deliveryLatitude?.message}
                      heightClass="h-56"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button
                type="submit"
                isLoading={calculateMutation.isPending}
                disabled={
                  inputMode === "coordinates" &&
                  (isLoadingAddresses || addresses.length === 0)
                }
              >
                <Calculator className="h-4 w-4" aria-hidden="true" />
                Tính cước vận chuyển
              </Button>
            </div>
          </form>

          {/* Sticky Quote Result */}
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-22">
              {quoteResult ? (
                <FeeBreakdownCard
                  quote={quoteResult}
                  footer={
                    <Button
                      className="w-full"
                      onClick={handleProceedToCreateOrder}
                    >
                      <PackagePlus className="h-4 w-4" aria-hidden="true" />
                      Tạo đơn hàng với thông số này
                    </Button>
                  }
                />
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-6 text-center">
                  <Calculator
                    className="mx-auto mb-3 h-7 w-7 text-slate-400"
                    aria-hidden="true"
                  />
                  <h3 className="text-base font-semibold text-ink-primary">
                    Chưa có kết quả ước tính
                  </h3>
                  <p className="mt-1.5 text-sm text-ink-secondary">
                    Điền kích thước, cân nặng và điểm lấy/giao hàng bên trái rồi
                    nhấn <strong>Tính cước vận chuyển</strong> để xem phân rã
                    cước chi tiết.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Shipping Rates Table */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:w-64">
              <Select
                label="Lọc theo gói dịch vụ"
                placeholder="Tất cả gói dịch vụ"
                value={rateServiceFilter}
                onChange={(event) => {
                  const nextParams = new URLSearchParams(searchParams);
                  if (event.target.value) {
                    nextParams.set("serviceType", event.target.value);
                  } else {
                    nextParams.delete("serviceType");
                  }
                  nextParams.set("page", "1");
                  setSearchParams(nextParams);
                }}
                options={SERVICE_TYPE_OPTIONS}
              />
            </div>
          </div>

          {isLoadingRates ? (
            <TableSkeleton rows={4} columns={5} />
          ) : isRatesError ? (
            <ErrorState
              title="Không thể tải bảng giá"
              message={getApiErrorMessage(ratesError)}
              onRetry={refetchRates}
            />
          ) : (ratesData?.rates ?? []).length === 0 ? (
            <EmptyState
              icon={FileText}
              title="Chưa có biểu phí đang hoạt động"
              description="Hệ thống đang áp dụng biểu phí tiêu chuẩn mặc định khi ước tính cước."
            />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface">
              <div className="overflow-x-auto">
                <table className="w-full min-w-170 border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-secondary">
                      <th className="px-4 py-3">Tên biểu phí</th>
                      <th className="px-4 py-3">Gói dịch vụ</th>
                      <th className="px-4 py-3">Giá cơ bản</th>
                      <th className="px-4 py-3">Cước vượt trọng lượng</th>
                      <th className="px-4 py-3">Cước vượt khoảng cách</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {ratesData.rates.map((rate) => (
                      <tr key={rate._id} className="hover:bg-surface-muted/50">
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-ink-primary">
                            {rate.name}
                          </p>
                          {rate.description && (
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {rate.description}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge tone="info">
                            {SERVICE_TYPE_LABELS[rate.serviceType] ||
                              rate.serviceType}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-ink-primary">
                          {formatCurrency(rate.basePrice)}
                        </td>
                        <td className="px-4 py-3.5 text-ink-secondary">
                          {formatCurrency(rate.extraWeightPrice)} / tấn (trên{" "}
                          {formatNumber(rate.baseWeight)} kg)
                        </td>
                        <td className="px-4 py-3.5 text-ink-secondary">
                          {formatCurrency(rate.extraDistancePrice)} / km (trên{" "}
                          {formatNumber(rate.baseDistance)} km)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={ratesData.pagination.page}
                totalPages={ratesData.pagination.totalPages}
                total={ratesData.pagination.total}
                limit={ratesData.pagination.limit}
                onPageChange={(nextPage) => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set("page", String(nextPage));
                  setSearchParams(nextParams);
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
