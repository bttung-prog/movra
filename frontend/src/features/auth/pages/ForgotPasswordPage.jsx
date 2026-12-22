import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";

import Button from "@/components/common/Button";
import Input from "@/components/common/Input";
import { ROUTES } from "@/constants/routes";
import { authApi } from "@/features/auth/api/authApi";
import AuthLayout from "@/features/auth/components/AuthLayout";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
} from "@/features/auth/schemas/authSchemas";
import { getApiErrorMessage } from "@/lib/axios";

const OTP_RESEND_COOLDOWN_SECONDS = 60;

export default function ForgotPasswordPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState("request");
  const [targetEmail, setTargetEmail] = useState("");
  const [apiError, setApiError] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const requestForm = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const resetForm = useForm({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      otp: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  useEffect(() => {
    if (resendCooldown <= 0) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);

    return () => window.clearTimeout(timerId);
  }, [resendCooldown]);

  const handleRequestSubmit = async (values) => {
    setApiError("");

    try {
      const response = await authApi.forgotPassword({ email: values.email });
      setTargetEmail(values.email);
      resetForm.reset({
        otp: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      setStep("reset");
      toast.success(response?.message || "Mã OTP đặt lại mật khẩu đã được gửi");
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  };

  const handleResetSubmit = async (values) => {
    if (!targetEmail) {
      setStep("request");
      return;
    }

    setApiError("");

    try {
      // Exclude confirmNewPassword because backend Joi schema rejects unknown fields.
      const response = await authApi.resetPassword({
        email: targetEmail,
        otp: values.otp,
        newPassword: values.newPassword,
      });

      toast.success(response?.message || "Đặt lại mật khẩu thành công");
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: { email: targetEmail },
      });
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  };

  const handleResendOtp = async () => {
    if (!targetEmail || resendCooldown > 0 || isResending) {
      return;
    }

    setApiError("");
    setIsResending(true);

    try {
      const response = await authApi.forgotPassword({ email: targetEmail });
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      toast.success(response?.message || "Đã gửi lại mã OTP đến email của bạn");
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    } finally {
      setIsResending(false);
    }
  };

  const handleChangeEmail = () => {
    setApiError("");
    resetForm.reset({
      otp: "",
      newPassword: "",
      confirmNewPassword: "",
    });
    setStep("request");
  };

  if (step === "reset") {
    const {
      register: registerResetField,
      handleSubmit: handleResetFormSubmit,
      formState: { errors: resetErrors, isSubmitting: isResetting },
    } = resetForm;
    const otpField = registerResetField("otp");

    return (
      <AuthLayout
        title="Đặt lại mật khẩu"
        subtitle={`Nhập mã OTP 8 chữ số đã gửi đến ${targetEmail} (hiệu lực 5 phút).`}
        footer={
          <button
            type="button"
            onClick={handleChangeEmail}
            disabled={isResetting || isResending}
            className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Đổi email khác
          </button>
        }
      >
        <form
          onSubmit={handleResetFormSubmit(handleResetSubmit)}
          noValidate
          className="space-y-4"
        >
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
            label="Mã xác thực OTP"
            type="text"
            inputMode="numeric"
            maxLength={8}
            placeholder="00000000"
            autoComplete="one-time-code"
            leftIcon={KeyRound}
            error={resetErrors.otp?.message}
            disabled={isResetting}
            className="text-center font-mono text-base font-semibold tracking-[0.35em] placeholder:tracking-[0.35em]"
            {...otpField}
            onChange={(event) => {
              event.target.value = event.target.value
                .replace(/\D/g, "")
                .slice(0, 8);
              otpField.onChange(event);
            }}
          />

          <Input
            label="Mật khẩu mới"
            type="password"
            placeholder="Từ 6 đến 24 ký tự"
            autoComplete="new-password"
            leftIcon={Lock}
            error={resetErrors.newPassword?.message}
            disabled={isResetting}
            {...registerResetField("newPassword")}
          />

          <Input
            label="Xác nhận mật khẩu mới"
            type="password"
            placeholder="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            leftIcon={Lock}
            error={resetErrors.confirmNewPassword?.message}
            disabled={isResetting}
            {...registerResetField("confirmNewPassword")}
          />

          <div className="pt-1">
            <Button type="submit" isLoading={isResetting} className="w-full">
              {isResetting ? "Đang đặt lại..." : "Đặt lại mật khẩu"}
            </Button>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-ink-secondary">
            <span>Chưa nhận được mã?</span>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resendCooldown > 0 || isResending || isResetting}
              className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
            >
              <RefreshCw
                className={
                  isResending ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"
                }
                aria-hidden="true"
              />
              {isResending
                ? "Đang gửi lại..."
                : resendCooldown > 0
                  ? `Gửi lại mã sau ${resendCooldown}s`
                  : "Gửi lại mã OTP"}
            </button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  const {
    register: registerRequestField,
    handleSubmit: handleRequestFormSubmit,
    formState: { errors: requestErrors, isSubmitting: isRequesting },
  } = requestForm;

  return (
    <AuthLayout
      title="Quên mật khẩu"
      subtitle="Nhập email tài khoản để nhận mã OTP đặt lại mật khẩu."
      footer={
        <Link
          to={ROUTES.LOGIN}
          className="inline-flex items-center gap-1.5 font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Quay lại đăng nhập
        </Link>
      }
    >
      <form
        onSubmit={handleRequestFormSubmit(handleRequestSubmit)}
        noValidate
        className="space-y-4"
      >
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
          error={requestErrors.email?.message}
          disabled={isRequesting}
          {...registerRequestField("email")}
        />

        <div className="pt-1">
          <Button type="submit" isLoading={isRequesting} className="w-full">
            {isRequesting ? "Đang gửi mã OTP..." : "Gửi mã OTP"}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
