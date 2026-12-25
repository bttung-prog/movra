import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Lock,
  Save,
  ShieldCheck,
  User as UserIcon,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import Button from "@/components/common/Button";
import ErrorState from "@/components/common/ErrorState";
import Input from "@/components/common/Input";
import { SkeletonBlock } from "@/components/common/Skeleton";
import { PAYMENT_TERMS_LABELS } from "@/constants/orderStatus";
import { ROUTES } from "@/constants/routes";
import { authApi } from "@/features/auth/api/authApi";
import { customerApi } from "@/features/customer/api/customerApi";
import {
  changePasswordSchema,
  updateAccountSchema,
  updateCompanyProfileSchema,
} from "@/features/customer/schemas/profileSchema";
import { getApiErrorMessage } from "@/lib/axios";
import {
  formatCurrency,
  formatDateTime,
  formatNumber,
} from "@/lib/formatters";
import { useAuthStore } from "@/stores/useAuthStore";

export default function ProfilePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const storeUser = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const clearAuth = useAuthStore((state) => state.clearAuth);

  const {
    data: userProfile,
    isLoading: isLoadingUser,
    isError: isUserError,
    error: userError,
    refetch: refetchUser,
  } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: async () => {
      const res = await authApi.getMe();
      return res?.data ?? null;
    },
    initialData: storeUser || undefined,
  });

  const {
    data: customerProfile,
    isLoading: isLoadingCustomer,
    isError: isCustomerError,
    error: customerError,
    refetch: refetchCustomer,
  } = useQuery({
    queryKey: ["customer", "me"],
    queryFn: customerApi.getMe,
  });

  const currentUser = userProfile || storeUser;

  const accountValues = useMemo(
    () => ({
      fullName: currentUser?.fullName || "",
      phone: currentUser?.phone || "",
    }),
    [currentUser?.fullName, currentUser?.phone],
  );

  const companyValues = useMemo(
    () => ({
      companyName: customerProfile?.companyName || "",
      taxCode: customerProfile?.taxCode || "",
      companyAddress: customerProfile?.companyAddress || "",
      contactPerson: customerProfile?.contactPerson || "",
      contactPhone: customerProfile?.contactPhone || "",
    }),
    [
      customerProfile?.companyName,
      customerProfile?.taxCode,
      customerProfile?.companyAddress,
      customerProfile?.contactPerson,
      customerProfile?.contactPhone,
    ],
  );

  const accountForm = useForm({
    resolver: zodResolver(updateAccountSchema),
    values: accountValues,
  });

  const companyForm = useForm({
    resolver: zodResolver(updateCompanyProfileSchema),
    values: companyValues,
  });

  const passwordForm = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      oldPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  const updateAccountMutation = useMutation({
    mutationFn: (values) =>
      authApi.updateMe({
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
      }),
    onSuccess: (response) => {
      const updatedUser = response?.data;
      if (updatedUser) {
        setUser(updatedUser);
        queryClient.setQueryData(["auth", "me"], updatedUser);
      } else {
        queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      }
      queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
      toast.success("Đã cập nhật thông tin tài khoản");
    },
    onError: (err) => {
      toast.error(
        getApiErrorMessage(err, "Không thể cập nhật thông tin tài khoản"),
      );
    },
  });

  const updateCompanyMutation = useMutation({
    mutationFn: (values) => {
      const payload = Object.fromEntries(
        Object.entries(values)
          .map(([key, value]) => [key, value.trim()])
          .filter(([, value]) => value !== ""),
      );
      return customerApi.updateMe(payload);
    },
    onSuccess: (updatedCustomer) => {
      if (updatedCustomer) {
        queryClient.setQueryData(["customer", "me"], updatedCustomer);
      } else {
        queryClient.invalidateQueries({ queryKey: ["customer", "me"] });
      }
      toast.success("Đã cập nhật hồ sơ doanh nghiệp");
    },
    onError: (err) => {
      toast.error(
        getApiErrorMessage(err, "Không thể cập nhật hồ sơ doanh nghiệp"),
      );
    },
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values) =>
      authApi.changePassword({
        oldPassword: values.oldPassword,
        newPassword: values.newPassword,
      }),
    onSuccess: () => {
      passwordForm.reset();
      toast.success("Đổi mật khẩu thành công. Vui lòng đăng nhập lại.");
      clearAuth();
      navigate(ROUTES.LOGIN, { replace: true });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, "Không thể đổi mật khẩu"));
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
          Hồ sơ & Bảo mật
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Quản lý thông tin tài khoản đăng nhập, hồ sơ xuất hóa đơn doanh nghiệp
          và mật khẩu bảo mật.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Account + Company Profile */}
        <div className="space-y-6 lg:col-span-7">
          {/* Account Info */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              <UserIcon className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Thông tin tài khoản
            </h2>

            {isLoadingUser && !currentUser ? (
              <div className="mt-4 space-y-3" aria-busy="true">
                <SkeletonBlock className="h-11 w-full" />
                <SkeletonBlock className="h-11 w-full" />
              </div>
            ) : isUserError && !currentUser ? (
              <div className="mt-4">
                <ErrorState
                  title="Không thể tải thông tin tài khoản"
                  message={getApiErrorMessage(userError)}
                  onRetry={refetchUser}
                />
              </div>
            ) : (
              <form
                onSubmit={accountForm.handleSubmit((values) =>
                  updateAccountMutation.mutate(values),
                )}
                className="mt-4 space-y-4"
                noValidate
              >
                <div className="space-y-1">
                  <Input
                    label="Email đăng nhập"
                    type="email"
                    value={currentUser?.email || ""}
                    disabled
                    readOnly
                  />
                  <p className="text-xs text-ink-muted">
                    Email đăng nhập dùng để định danh tài khoản và không thể tự
                    thay đổi.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Họ và tên"
                    placeholder="Nguyễn Văn A"
                    error={accountForm.formState.errors.fullName?.message}
                    {...accountForm.register("fullName")}
                  />

                  <Input
                    label="Số điện thoại"
                    type="tel"
                    inputMode="numeric"
                    placeholder="0901234567"
                    error={accountForm.formState.errors.phone?.message}
                    {...accountForm.register("phone")}
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    isLoading={updateAccountMutation.isPending}
                    disabled={!accountForm.formState.isDirty}
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Lưu thông tin tài khoản
                  </Button>
                </div>
              </form>
            )}
          </section>

          {/* Company Profile */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              <Building2
                className="h-4 w-4 text-brand-600"
                aria-hidden="true"
              />
              Hồ sơ doanh nghiệp
            </h2>

            {isLoadingCustomer ? (
              <div className="mt-4 space-y-3" aria-busy="true">
                <SkeletonBlock className="h-11 w-full" />
                <SkeletonBlock className="h-11 w-full" />
                <SkeletonBlock className="h-11 w-full" />
              </div>
            ) : isCustomerError ? (
              <div className="mt-4">
                <ErrorState
                  title="Không thể tải hồ sơ doanh nghiệp"
                  message={getApiErrorMessage(customerError)}
                  onRetry={refetchCustomer}
                />
              </div>
            ) : (
              <form
                onSubmit={companyForm.handleSubmit((values) =>
                  updateCompanyMutation.mutate(values),
                )}
                className="mt-4 space-y-4"
                noValidate
              >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Tên công ty / Đơn vị"
                    placeholder="Công ty TNHH Thương mại ABC"
                    error={companyForm.formState.errors.companyName?.message}
                    {...companyForm.register("companyName")}
                  />

                  <Input
                    label="Mã số thuế"
                    placeholder="0312345678 hoặc 0312345678-001"
                    error={companyForm.formState.errors.taxCode?.message}
                    {...companyForm.register("taxCode")}
                  />
                </div>

                <Input
                  label="Địa chỉ trụ sở / Xuất hóa đơn"
                  placeholder="Số nhà, tên đường, phường/xã, quận/huyện, tỉnh/thành"
                  error={companyForm.formState.errors.companyAddress?.message}
                  {...companyForm.register("companyAddress")}
                />

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    label="Người liên hệ phụ trách"
                    placeholder="Họ tên người phụ trách"
                    error={companyForm.formState.errors.contactPerson?.message}
                    {...companyForm.register("contactPerson")}
                  />

                  <Input
                    label="Số điện thoại liên hệ"
                    type="tel"
                    inputMode="numeric"
                    placeholder="0901234567"
                    error={companyForm.formState.errors.contactPhone?.message}
                    {...companyForm.register("contactPhone")}
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    isLoading={updateCompanyMutation.isPending}
                    disabled={!companyForm.formState.isDirty}
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    Lưu hồ sơ doanh nghiệp
                  </Button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Right Column: Contract Summary + Change Password */}
        <div className="space-y-6 lg:col-span-5">
          {/* Read-only Contract & Credit Summary */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              <ShieldCheck
                className="h-4 w-4 text-brand-600"
                aria-hidden="true"
              />
              Chính sách hợp đồng & Công nợ
            </h2>

            {isLoadingCustomer ? (
              <div className="mt-4 space-y-2.5" aria-busy="true">
                <SkeletonBlock className="h-5 w-full" />
                <SkeletonBlock className="h-5 w-full" />
                <SkeletonBlock className="h-5 w-full" />
              </div>
            ) : customerProfile ? (
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-secondary">Điều khoản thanh toán</dt>
                  <dd className="font-semibold text-ink-primary">
                    {PAYMENT_TERMS_LABELS[
                      customerProfile.defaultPaymentTerms
                    ] || customerProfile.defaultPaymentTerms}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-secondary">Hạn mức công nợ</dt>
                  <dd className="font-semibold text-ink-primary">
                    {formatCurrency(customerProfile.creditLimit)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-secondary">Chiết khấu hợp đồng</dt>
                  <dd className="font-semibold text-emerald-700">
                    {formatNumber(customerProfile.contractDiscountRate || 0)}%
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-3">
                  <dt className="text-ink-secondary">Số dư ví hiện tại</dt>
                  <dd className="font-semibold text-ink-primary">
                    {formatCurrency(customerProfile.walletBalance)}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-secondary">Tổng chi tiêu tích lũy</dt>
                  <dd className="font-medium text-ink-primary">
                    {formatCurrency(customerProfile.totalSpent)}
                  </dd>
                </div>

                {currentUser?.lastLoginAt && (
                  <div className="flex items-center justify-between gap-4 border-t border-border-subtle pt-3 text-xs">
                    <dt className="text-ink-muted">Đăng nhập gần nhất</dt>
                    <dd className="font-medium text-ink-secondary">
                      {formatDateTime(currentUser.lastLoginAt)}
                    </dd>
                  </div>
                )}
              </dl>
            ) : null}

            <p className="mt-4 rounded-lg bg-surface-muted px-3 py-2 text-xs text-ink-muted">
              Hạn mức công nợ, điều khoản thanh toán và chiết khấu hợp đồng được
              thiết lập bởi quản trị viên Movra.
            </p>
          </section>

          {/* Change Password */}
          <section className="rounded-xl border border-border-subtle bg-surface p-5">
            <h2 className="flex items-center gap-2 border-b border-border-subtle pb-3 text-base font-semibold text-ink-primary">
              <Lock className="h-4 w-4 text-brand-600" aria-hidden="true" />
              Đổi mật khẩu
            </h2>

            <form
              onSubmit={passwordForm.handleSubmit((values) =>
                changePasswordMutation.mutate(values),
              )}
              className="mt-4 space-y-4"
              noValidate
            >
              <Input
                label="Mật khẩu hiện tại"
                type="password"
                autoComplete="current-password"
                placeholder="Nhập mật khẩu đang sử dụng"
                error={passwordForm.formState.errors.oldPassword?.message}
                {...passwordForm.register("oldPassword")}
              />

              <Input
                label="Mật khẩu mới"
                type="password"
                autoComplete="new-password"
                placeholder="Từ 6 đến 24 ký tự"
                error={passwordForm.formState.errors.newPassword?.message}
                {...passwordForm.register("newPassword")}
              />

              <Input
                label="Xác nhận mật khẩu mới"
                type="password"
                autoComplete="new-password"
                placeholder="Nhập lại mật khẩu mới"
                error={
                  passwordForm.formState.errors.confirmNewPassword?.message
                }
                {...passwordForm.register("confirmNewPassword")}
              />

              <p className="text-xs text-ink-muted">
                Sau khi đổi mật khẩu thành công, phiên đăng nhập hiện tại sẽ kết
                thúc để đảm bảo an toàn và bạn cần đăng nhập lại.
              </p>

              <Button
                type="submit"
                variant="outline"
                fullWidth
                isLoading={changePasswordMutation.isPending}
              >
                Cập nhật mật khẩu
              </Button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
