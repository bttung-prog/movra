import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  Package,
  RefreshCw,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import Button from "@/components/common/Button";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import LocationMapPicker from "@/components/common/LocationMapPicker";
import Select from "@/components/common/Select";
import { SkeletonBlock } from "@/components/common/Skeleton";
import Textarea from "@/components/common/Textarea";
import {
  PAYMENT_TERMS_LABELS,
  SERVICE_TYPE_LABELS,
  SERVICE_TYPE_OPTIONS,
  SHIPPING_MODE_LABELS,
  SHIPPING_MODE_OPTIONS,
} from "@/constants/orderStatus";
import { addressApi } from "@/features/customer/api/addressApi";
import { customerApi } from "@/features/customer/api/customerApi";
import { orderApi } from "@/features/customer/api/orderApi";
import { pricingApi } from "@/features/customer/api/pricingApi";
import FeeBreakdownCard from "@/features/customer/components/FeeBreakdownCard";
import {
  CUSTOMER_ROUTES,
  buildCustomerOrderDetailPath,
} from "@/features/customer/constants/routes";
import {
  STEP_1_FIELDS,
  STEP_2_FIELDS,
  createOrderSchema,
} from "@/features/customer/schemas/orderSchema";
import { generateIdempotencyKey, getApiErrorMessage } from "@/lib/axios";
import {
  formatCurrency,
  formatFullAddress,
  formatNumber,
} from "@/lib/formatters";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/useAuthStore";

const STEPS = [
  { id: 1, title: "Địa chỉ gửi & nhận" },
  { id: 2, title: "Hàng hóa & Dịch vụ" },
  { id: 3, title: "Xem cước & Xác nhận" },
];

const getDraftStorageKey = (userId) =>
  `movra_customer_order_draft_${userId || "guest"}`;

const loadOrderDraft = (storageKey) => {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};

export default function CreateOrderWizardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const prefill = location.state?.prefillFromPricing || null;
  const draftStorageKey = getDraftStorageKey(user?._id || user?.id);

  const [initialDraft] = useState(() =>
    prefill ? null : loadOrderDraft(draftStorageKey),
  );
  const [step, setStep] = useState(() => {
    const savedStep = Number(initialDraft?.step);
    return savedStep === 2 ? 2 : 1;
  });
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState("");
  const [chosenSenderAddressId, setChosenSenderAddressId] = useState(
    () => initialDraft?.chosenSenderAddressId || "",
  );

  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey(),
  );
  const senderContactPrefilledRef = useRef(false);
  const hasSubmittedOrderRef = useRef(false);

  const { data: customerProfile } = useQuery({
    queryKey: ["customer", "me"],
    queryFn: customerApi.getMe,
  });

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

  const { data: categoriesData, isLoading: isLoadingCategories } = useQuery({
    queryKey: ["goods-categories", "active"],
    queryFn: () =>
      pricingApi.getGoodsCategories({ limit: 100, status: "active" }),
  });

  const categories = categoriesData?.categories ?? [];

  const {
    register,
    handleSubmit,
    trigger,
    setValue,
    getValues,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(createOrderSchema),
    mode: "onTouched",
    defaultValues: {
      senderName: initialDraft?.values?.senderName ?? "",
      senderPhone: initialDraft?.values?.senderPhone ?? "",
      senderAddress: initialDraft?.values?.senderAddress ?? "",
      pickupLatitude: initialDraft?.values?.pickupLatitude ?? "",
      pickupLongitude: initialDraft?.values?.pickupLongitude ?? "",
      recipientName: initialDraft?.values?.recipientName ?? "",
      recipientPhone: initialDraft?.values?.recipientPhone ?? "",
      recipientAddress: initialDraft?.values?.recipientAddress ?? "",
      deliveryLatitude:
        prefill?.deliveryLocation?.latitude ??
        initialDraft?.values?.deliveryLatitude ??
        "",
      deliveryLongitude:
        prefill?.deliveryLocation?.longitude ??
        initialDraft?.values?.deliveryLongitude ??
        "",
      goodCategory:
        prefill?.goodCategory || initialDraft?.values?.goodCategory || "",
      weight: prefill?.weight ?? initialDraft?.values?.weight ?? 1,
      length: prefill?.length ?? initialDraft?.values?.length ?? 20,
      width: prefill?.width ?? initialDraft?.values?.width ?? 20,
      height: prefill?.height ?? initialDraft?.values?.height ?? 15,
      quantity: prefill?.quantity ?? initialDraft?.values?.quantity ?? 1,
      codAmount: initialDraft?.values?.codAmount ?? 0,
      shippingMode:
        prefill?.shippingMode ||
        initialDraft?.values?.shippingMode ||
        "consolidated",
      type: prefill?.serviceType || initialDraft?.values?.type || "standard",
      notes: initialDraft?.values?.notes ?? "",
    },
  });

  const defaultSenderAddress = useMemo(() => {
    if (addresses.length === 0) {
      return null;
    }

    if (prefill?.pickupLocation) {
      const matched = addresses.find(
        (item) =>
          Math.abs(
            Number(item.latitude) - Number(prefill.pickupLocation.latitude),
          ) < 1e-5 &&
          Math.abs(
            Number(item.longitude) - Number(prefill.pickupLocation.longitude),
          ) < 1e-5,
      );
      if (matched) {
        return matched;
      }
    }

    return addresses.find((item) => item.isDefault) || addresses[0];
  }, [addresses, prefill]);

  const activeSenderAddress = useMemo(
    () =>
      addresses.find((item) => item._id === chosenSenderAddressId) ||
      defaultSenderAddress,
    [addresses, chosenSenderAddressId, defaultSenderAddress],
  );

  // Sync pickup address + coordinates strictly from the selected saved address
  useEffect(() => {
    if (!activeSenderAddress) {
      return;
    }

    setValue("senderAddress", formatFullAddress(activeSenderAddress));
    setValue("pickupLatitude", activeSenderAddress.latitude);
    setValue("pickupLongitude", activeSenderAddress.longitude);
  }, [activeSenderAddress, setValue]);

  // Pre-fill editable handover contact (name & phone) once from address & customer profile
  useEffect(() => {
    if (senderContactPrefilledRef.current) {
      return;
    }

    if (!customerProfile && !user && !activeSenderAddress) {
      return;
    }

    const current = getValues();

    if (!current.senderName) {
      const suggestedName =
        activeSenderAddress?.receiverName ||
        customerProfile?.contactPerson ||
        user?.fullName ||
        "";
      if (suggestedName) {
        setValue("senderName", suggestedName);
      }
    }

    if (!current.senderPhone) {
      const suggestedPhone = customerProfile?.contactPhone || user?.phone || "";
      if (suggestedPhone) {
        setValue("senderPhone", suggestedPhone);
      }
    }

    if (customerProfile && activeSenderAddress) {
      senderContactPrefilledRef.current = true;
    }
  }, [activeSenderAddress, customerProfile, getValues, setValue, user]);

  const watchedValues = useWatch({ control });

  // Persist draft in sessionStorage so accidental navigation doesn't lose progress
  useEffect(() => {
    if (hasSubmittedOrderRef.current) {
      return;
    }

    try {
      sessionStorage.setItem(
        draftStorageKey,
        JSON.stringify({
          step: step === 3 ? 2 : step,
          chosenSenderAddressId,
          values: watchedValues,
        }),
      );
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }, [chosenSenderAddressId, draftStorageKey, step, watchedValues]);

  const volumetricWeightPreview = useMemo(() => {
    const l = Number(watchedValues.length) || 0;
    const w = Number(watchedValues.width) || 0;
    const h = Number(watchedValues.height) || 0;
    const q = Number(watchedValues.quantity) || 1;
    if (l <= 0 || w <= 0 || h <= 0 || q <= 0) {
      return 0;
    }
    return Number((((l * w * h) / 3000) * q).toFixed(2));
  }, [
    watchedValues.length,
    watchedValues.width,
    watchedValues.height,
    watchedValues.quantity,
  ]);

  const quoteMutation = useMutation({
    mutationFn: pricingApi.calculate,
    onSuccess: (data) => {
      setQuote(data);
      setQuoteError("");
    },
    onError: (err) => {
      setQuote(null);
      setQuoteError(
        getApiErrorMessage(err, "Không thể tính cước cho lộ trình này"),
      );
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: ({ payload, idempotencyKey }) =>
      orderApi.create(payload, idempotencyKey),
    onSuccess: (createdOrder) => {
      hasSubmittedOrderRef.current = true;
      try {
        sessionStorage.removeItem(draftStorageKey);
      } catch {
        // Ignore storage errors
      }
      toast.success(
        `Đã tạo đơn hàng ${createdOrder?.orderCode || ""} thành công`,
      );
      queryClient.invalidateQueries({ queryKey: ["customer", "orders"] });
      queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
      if (createdOrder?._id) {
        navigate(buildCustomerOrderDetailPath(createdOrder._id), {
          replace: true,
        });
      } else {
        navigate(CUSTOMER_ROUTES.ORDERS, { replace: true });
      }
    },
    onError: (err) => {
      // Allow clean retry with a fresh key if the request failed with non-2xx
      setIdempotencyKey(generateIdempotencyKey());
      toast.error(getApiErrorMessage(err, "Không thể tạo đơn hàng"));
    },
  });

  const requestQuoteFromValues = (values) => {
    setQuoteError("");
    quoteMutation.mutate({
      serviceType: values.type,
      shippingMode: values.shippingMode,
      weight: Number(values.weight),
      length: Number(values.length),
      width: Number(values.width),
      height: Number(values.height),
      quantity: Number(values.quantity),
      goodsCategoryId: values.goodCategory || undefined,
      pickupLocation: {
        latitude: Number(values.pickupLatitude),
        longitude: Number(values.pickupLongitude),
      },
      deliveryLocation: {
        latitude: Number(values.deliveryLatitude),
        longitude: Number(values.deliveryLongitude),
      },
    });
  };

  const handleSelectSenderAddress = (addressId) => {
    setChosenSenderAddressId(addressId);
    const selected = addresses.find((item) => item._id === addressId);
    if (!selected) {
      return;
    }

    setValue("senderName", selected.receiverName, { shouldValidate: true });
    setValue("senderAddress", formatFullAddress(selected), {
      shouldValidate: true,
    });
    setValue("pickupLatitude", selected.latitude, { shouldValidate: true });
    setValue("pickupLongitude", selected.longitude, { shouldValidate: true });
    if (
      !getValues("senderPhone") &&
      (customerProfile?.contactPhone || user?.phone)
    ) {
      setValue(
        "senderPhone",
        customerProfile?.contactPhone || user?.phone || "",
        {
          shouldValidate: true,
        },
      );
    }
  };

  const handleNextStep = async () => {
    if (step === 1) {
      const valid = await trigger(STEP_1_FIELDS);
      if (valid) {
        setStep(2);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }

    if (step === 2) {
      const valid = await trigger(STEP_2_FIELDS);
      if (valid) {
        setIdempotencyKey(generateIdempotencyKey());
        setStep(3);
        requestQuoteFromValues(getValues());
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const handlePrevStep = () => {
    setStep((prev) => Math.max(1, prev - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onConfirmCreate = (values) => {
    const payload = {
      senderName: values.senderName.trim(),
      senderPhone: values.senderPhone.trim(),
      senderAddress: values.senderAddress.trim(),
      pickupLocation: {
        latitude: Number(values.pickupLatitude),
        longitude: Number(values.pickupLongitude),
      },
      recipientName: values.recipientName.trim(),
      recipientPhone: values.recipientPhone.trim(),
      recipientAddress: values.recipientAddress.trim(),
      deliveryLocation: {
        latitude: Number(values.deliveryLatitude),
        longitude: Number(values.deliveryLongitude),
      },
      goodCategory: values.goodCategory,
      weight: Number(values.weight),
      length: Number(values.length),
      width: Number(values.width),
      height: Number(values.height),
      quantity: Number(values.quantity),
      codAmount: Number(values.codAmount) || 0,
      shippingMode: values.shippingMode,
      type: values.type,
      notes: values.notes?.trim() || "",
    };

    createOrderMutation.mutate({
      payload,
      idempotencyKey,
    });
  };

  const selectedCategoryName =
    categories.find((cat) => cat._id === watchedValues.goodCategory)
      ?.goodsCategoryName || "-";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to={CUSTOMER_ROUTES.ORDERS}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-brand-700"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại danh sách đơn hàng
          </Link>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink-primary">
            Tạo đơn hàng mới
          </h1>
        </div>
      </div>

      {/* Stepper */}
      <nav aria-label="Tiến trình tạo đơn hàng">
        <ol className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {STEPS.map((item) => {
            const isCompleted = step > item.id;
            const isCurrent = step === item.id;

            return (
              <li
                key={item.id}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-xl border px-4 py-3 text-sm transition-colors",
                  isCurrent
                    ? "border-brand-600 bg-brand-50/70 text-brand-900"
                    : isCompleted
                      ? "border-emerald-200 bg-emerald-50/50 text-emerald-900"
                      : "border-border-subtle bg-surface text-ink-muted",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    isCurrent
                      ? "bg-brand-600 text-white"
                      : isCompleted
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200 text-slate-600",
                  )}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : item.id}
                </span>
                <span className="font-semibold">
                  Bước {item.id}: {item.title}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Form Body */}
      <form onSubmit={handleSubmit(onConfirmCreate)} noValidate>
        {/* STEP 1: Sender & Recipient */}
        {step === 1 && (
          <div className="space-y-6">
            {/* Sender Section */}
            <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <MapPin
                    className="h-5 w-5 text-brand-600"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-ink-primary">
                    Thông tin người gửi (Điểm lấy hàng)
                  </h2>
                </div>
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
                  <SkeletonBlock className="h-16 w-full" />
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
                      Vui lòng thêm ít nhất 1 địa chỉ gửi hàng trong mục Sổ địa
                      chỉ trước khi tạo đơn hàng mới.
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
                    value={activeSenderAddress?._id || ""}
                    onChange={(event) =>
                      handleSelectSenderAddress(event.target.value)
                    }
                    error={
                      errors.senderAddress?.message ||
                      errors.pickupLatitude?.message ||
                      errors.pickupLongitude?.message
                    }
                    options={addresses.map((addr) => ({
                      value: addr._id,
                      label: `${addr.isDefault ? "[Mặc định] " : ""}${addr.label || addr.receiverName} (${formatFullAddress(addr)})`,
                    }))}
                  />

                  {activeSenderAddress && (
                    <div className="rounded-lg border border-border-subtle bg-surface-muted px-4 py-3 text-sm">
                      <p className="text-xs font-medium text-ink-muted">
                        Địa chỉ lấy hàng đã chọn
                      </p>
                      <p className="mt-1 font-medium text-ink-primary">
                        {formatFullAddress(activeSenderAddress)}
                      </p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Tên người gửi / bàn giao *"
                      placeholder="Nhập họ tên người bàn giao hàng"
                      error={errors.senderName?.message}
                      {...register("senderName")}
                    />
                    <Input
                      label="Số điện thoại người gửi *"
                      placeholder="10 đến 11 chữ số"
                      error={errors.senderPhone?.message}
                      {...register("senderPhone")}
                    />
                  </div>
                </>
              )}
            </section>

            {/* Recipient Section */}
            <section className="space-y-4 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <MapPin
                    className="h-5 w-5 text-emerald-600"
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold text-ink-primary">
                    Thông tin người nhận (Điểm giao hàng)
                  </h2>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Tên người nhận *"
                  placeholder="Nhập họ tên người nhận"
                  error={errors.recipientName?.message}
                  {...register("recipientName")}
                />
                <Input
                  label="Số điện thoại người nhận *"
                  placeholder="10 đến 11 chữ số"
                  error={errors.recipientPhone?.message}
                  {...register("recipientPhone")}
                />
              </div>

              <LocationMapPicker
                label="Địa chỉ giao hàng *"
                searchValue={watchedValues.recipientAddress || ""}
                onSearchChange={(nextAddress) =>
                  setValue("recipientAddress", nextAddress, {
                    shouldValidate: true,
                  })
                }
                searchPlaceholder="Nhập số nhà, tên đường, phường/xã, quận/huyện và chọn gợi ý..."
                searchFieldError={errors.recipientAddress?.message}
                latitude={watchedValues.deliveryLatitude}
                longitude={watchedValues.deliveryLongitude}
                onChange={({ latitude, longitude }) => {
                  setValue("deliveryLatitude", latitude, {
                    shouldValidate: true,
                  });
                  setValue("deliveryLongitude", longitude, {
                    shouldValidate: true,
                  });
                }}
                error={
                  errors.deliveryLatitude?.message ||
                  errors.deliveryLongitude?.message
                }
                heightClass="h-56"
              />
            </section>

            <div className="flex items-center justify-end gap-3">
              <Button
                type="button"
                disabled={!isLoadingAddresses && addresses.length === 0}
                onClick={handleNextStep}
              >
                Tiếp tục: Hàng hóa & Dịch vụ
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Cargo & Service */}
        {step === 2 && (
          <div className="space-y-6">
            <section className="space-y-5 rounded-xl border border-border-subtle bg-surface p-5 sm:p-6">
              <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
                <Package
                  className="h-5 w-5 text-brand-600"
                  aria-hidden="true"
                />
                <h2 className="text-base font-semibold text-ink-primary">
                  Thông số kiện hàng, COD & Gói dịch vụ
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Select
                  label="Loại hàng hóa *"
                  placeholder={
                    isLoadingCategories
                      ? "Đang tải danh mục..."
                      : "-- Chọn loại hàng hóa --"
                  }
                  disabled={isLoadingCategories}
                  options={categories.map((cat) => ({
                    value: cat._id,
                    label: cat.goodsCategoryName,
                  }))}
                  error={errors.goodCategory?.message}
                  {...register("goodCategory")}
                />

                <Select
                  label="Hình thức vận chuyển *"
                  options={SHIPPING_MODE_OPTIONS}
                  error={errors.shippingMode?.message}
                  {...register("shippingMode")}
                />

                <Select
                  label="Gói dịch vụ *"
                  options={SERVICE_TYPE_OPTIONS}
                  error={errors.type?.message}
                  {...register("type")}
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <Input
                  label="Cân nặng / kiện (kg) *"
                  type="number"
                  step="any"
                  min="0.1"
                  error={errors.weight?.message}
                  {...register("weight")}
                />
                <Input
                  label="Dài (cm) *"
                  type="number"
                  step="any"
                  min="1"
                  error={errors.length?.message}
                  {...register("length")}
                />
                <Input
                  label="Rộng (cm) *"
                  type="number"
                  step="any"
                  min="1"
                  error={errors.width?.message}
                  {...register("width")}
                />
                <Input
                  label="Cao (cm) *"
                  type="number"
                  step="any"
                  min="1"
                  error={errors.height?.message}
                  {...register("height")}
                />
                <Input
                  label="Số lượng kiện *"
                  type="number"
                  step="1"
                  min="1"
                  error={errors.quantity?.message}
                  {...register("quantity")}
                />
              </div>

              {/* Live weight preview */}
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg bg-surface-muted px-4 py-3 text-xs text-ink-secondary">
                <span>
                  Tổng cân nặng thực:{" "}
                  <strong className="text-ink-primary">
                    {formatNumber(
                      (Number(watchedValues.weight) || 0) *
                        (Number(watchedValues.quantity) || 1),
                    )}{" "}
                    kg
                  </strong>
                </span>
                <span>
                  Trọng lượng quy đổi (D×R×C / 3000):{" "}
                  <strong className="text-ink-primary">
                    {formatNumber(volumetricWeightPreview)} kg
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Tiền thu hộ COD (VNĐ)"
                  type="number"
                  step="1000"
                  min="0"
                  placeholder="0 nếu không thu hộ"
                  error={errors.codAmount?.message}
                  {...register("codAmount")}
                />

                {customerProfile && (
                  <div className="flex flex-col justify-center rounded-lg border border-border-subtle bg-surface-muted px-4 py-2.5 text-xs">
                    <span className="text-ink-muted">
                      Điều khoản thanh toán áp dụng
                    </span>
                    <span className="mt-0.5 text-sm font-semibold text-ink-primary">
                      {PAYMENT_TERMS_LABELS[
                        customerProfile.defaultPaymentTerms
                      ] || customerProfile.defaultPaymentTerms}
                    </span>
                    {customerProfile.defaultPaymentTerms !== "immediate" && (
                      <span className="mt-0.5 text-ink-secondary">
                        Hạn mức công nợ:{" "}
                        {formatCurrency(customerProfile.creditLimit)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <Textarea
                label="Ghi chú giao nhận (tùy chọn)"
                placeholder="Ví dụ: Hàng dễ vỡ, gọi trước 15 phút khi đến cổng kho..."
                error={errors.notes?.message}
                {...register("notes")}
              />
            </section>

            <div className="flex items-center justify-between gap-3">
              <Button type="button" variant="outline" onClick={handlePrevStep}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Quay lại Bước 1
              </Button>
              <Button type="button" onClick={handleNextStep}>
                Tiếp tục: Xem cước & Xác nhận
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 3: Review Quote & Confirm */}
        {step === 3 && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Summary Column */}
            <div className="space-y-5 lg:col-span-7">
              <section className="rounded-xl border border-border-subtle bg-surface p-5">
                <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                  <h2 className="text-base font-semibold text-ink-primary">
                    1. Địa chỉ giao nhận
                  </h2>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    Chỉnh sửa
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1 text-sm">
                    <p className="text-xs font-semibold text-ink-muted">
                      NGƯỜI GỬI
                    </p>
                    <p className="font-semibold text-ink-primary">
                      {watchedValues.senderName}
                    </p>
                    <p className="text-ink-secondary">
                      {watchedValues.senderPhone}
                    </p>
                    <p className="text-ink-secondary">
                      {watchedValues.senderAddress}
                    </p>
                  </div>
                  <div className="space-y-1 text-sm">
                    <p className="text-xs font-semibold text-ink-muted">
                      NGƯỜI NHẬN
                    </p>
                    <p className="font-semibold text-ink-primary">
                      {watchedValues.recipientName}
                    </p>
                    <p className="text-ink-secondary">
                      {watchedValues.recipientPhone}
                    </p>
                    <p className="text-ink-secondary">
                      {watchedValues.recipientAddress}
                    </p>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-border-subtle bg-surface p-5">
                <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                  <h2 className="text-base font-semibold text-ink-primary">
                    2. Kiện hàng & Dịch vụ
                  </h2>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="text-xs font-semibold text-brand-700 hover:underline"
                  >
                    Chỉnh sửa
                  </button>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-ink-muted">Loại hàng hóa</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {selectedCategoryName}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Hình thức</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {SHIPPING_MODE_LABELS[watchedValues.shippingMode]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Gói dịch vụ</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {SERVICE_TYPE_LABELS[watchedValues.type]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Kích thước (cm)</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {watchedValues.length} × {watchedValues.width} ×{" "}
                      {watchedValues.height}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">
                      Khối lượng / Số kiện
                    </dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {watchedValues.weight} kg × {watchedValues.quantity} kiện
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">Tiền thu hộ COD</dt>
                    <dd className="mt-0.5 font-medium text-ink-primary">
                      {formatCurrency(watchedValues.codAmount)}
                    </dd>
                  </div>
                </dl>

                {watchedValues.notes && (
                  <p className="mt-4 rounded-lg bg-surface-muted px-3.5 py-2.5 text-sm text-ink-secondary">
                    <span className="font-medium text-ink-primary">
                      Ghi chú:{" "}
                    </span>
                    {watchedValues.notes}
                  </p>
                )}
              </section>
            </div>

            {/* Pricing & Confirm Column */}
            <div className="space-y-4 lg:col-span-5">
              {quoteMutation.isPending ? (
                <div className="space-y-3 rounded-xl border border-border-subtle bg-surface p-5">
                  <p className="text-sm font-medium text-ink-secondary">
                    Đang tính cước vận chuyển...
                  </p>
                  <SkeletonBlock className="h-7 w-1/2" />
                  <SkeletonBlock className="h-4 w-full" />
                  <SkeletonBlock className="h-4 w-4/5" />
                  <SkeletonBlock className="h-11 w-full" />
                </div>
              ) : quoteError ? (
                <ErrorState
                  title="Chưa tính được cước cho lộ trình này"
                  message={`${quoteError}. Nếu tuyến hàng ghép chưa hỗ trợ giữa 2 khu vực này, hãy quay lại Bước 2 và thử chuyển sang Nguyên chuyến (FTL).`}
                  onRetry={() => requestQuoteFromValues(getValues())}
                />
              ) : (
                <FeeBreakdownCard
                  quote={quote}
                  codAmount={watchedValues.codAmount}
                  title="Xác nhận cước phí đơn hàng"
                  footer={
                    <div className="space-y-3">
                      <p className="text-xs text-ink-muted">
                        Đơn hàng sau khi tạo sẽ ở trạng thái{" "}
                        <strong>Mới tạo</strong> và chưa trừ tiền ví ngay.
                      </p>
                      <Button
                        type="submit"
                        className="w-full"
                        isLoading={createOrderMutation.isPending}
                      >
                        Xác nhận tạo đơn hàng
                      </Button>
                    </div>
                  }
                />
              )}

              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePrevStep}
                  disabled={createOrderMutation.isPending}
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Quay lại Bước 2
                </Button>

                {!quoteMutation.isPending && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => requestQuoteFromValues(getValues())}
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Tính lại cước
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
