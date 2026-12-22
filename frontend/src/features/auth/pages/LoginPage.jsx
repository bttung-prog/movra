import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import Button from "@/components/common/Button";
import Input from "@/components/common/Input";
import { getRoleHomePath, ROLE_HOME_PATHS, ROLES } from "@/constants/roles";
import { ROUTES } from "@/constants/routes";
import { authApi } from "@/features/auth/api/authApi";
import AuthLayout from "@/features/auth/components/AuthLayout";
import { loginSchema } from "@/features/auth/schemas/authSchemas";
import { getApiErrorMessage } from "@/lib/axios";
import { useAuthStore } from "@/stores/useAuthStore";

const resolvePostLoginPath = (role, fromLocation) => {
  const homePath = getRoleHomePath(role);
  const fromPath = fromLocation?.pathname;

  if (
    typeof fromPath === "string" &&
    (fromPath === homePath || fromPath.startsWith(`${homePath}/`))
  ) {
    return `${fromPath}${fromLocation.search || ""}${fromLocation.hash || ""}`;
  }

  return homePath;
};

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  // Zustand selector: Zustand passes the current store state into `state`.
  // Select only the actions needed to avoid unnecessary re-renders when other fields change.
  const setAuth = useAuthStore((state) => state.setAuth);
  const logout = useAuthStore((state) => state.logout);

  const [apiError, setApiError] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: location.state?.email || "",
      password: "",
    },
  });

  const onSubmit = async (values) => {
    setApiError("");

    try {
      const response = await authApi.login(values);
      const user = response?.data?.user;
      const accessToken = response?.data?.tokens?.accessToken;

      if (!user || !accessToken) {
        setApiError("Phản hồi đăng nhập không hợp lệ. Vui lòng thử lại.");
        return;
      }

      if (user.role === ROLES.DRIVER || !ROLE_HOME_PATHS[user.role]) {
        await logout();
        setApiError(
          user.role === ROLES.DRIVER
            ? "Tài khoản tài xế chỉ hỗ trợ trên ứng dụng di động."
            : "Tài khoản này chưa được cấp quyền truy cập trên hệ thống.",
        );
        return;
      }

      setAuth({ user, accessToken });
      toast.success(response?.message || "Đăng nhập thành công");

      const targetPath = resolvePostLoginPath(user.role, location.state?.from);
      navigate(targetPath, { replace: true });
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  };

  return (
    <AuthLayout
      title="Đăng nhập"
      footer={
        <>
          Chưa có tài khoản?{" "}
          <Link
            to={ROUTES.REGISTER}
            className="font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline"
          >
            Đăng ký ngay
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {apiError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span>{apiError}</span>
          </div>
        )}

        <Input
          label="Email"
          type="email"
          placeholder="name@movra.vn"
          autoComplete="email"
          leftIcon={Mail}
          error={errors.email?.message}
          disabled={isSubmitting}
          {...register("email")}
        />

        <div className="space-y-2">
          <Input
            label="Mật khẩu"
            type="password"
            placeholder="Nhập mật khẩu"
            autoComplete="current-password"
            leftIcon={Lock}
            error={errors.password?.message}
            disabled={isSubmitting}
            {...register("password")}
          />

          <div className="flex justify-end">
            <Link
              to={ROUTES.FORGOT_PASSWORD}
              className="text-xs font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
        </div>

        <div className="pt-1">
          <Button type="submit" isLoading={isSubmitting} className="w-full">
            {isSubmitting ? "Đang đăng nhập..." : "Đăng nhập"}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
