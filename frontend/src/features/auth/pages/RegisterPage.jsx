import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  KeyRound,
  Lock,
  Mail,
  Phone,
  RefreshCw,
  User,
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
  registerSchema,
  verifyRegisterOtpSchema,
} from "@/features/auth/schemas/authSchemas";
import { getApiErrorMessage } from "@/lib/axios";

const OTP_RESEND_COOLDOWN_SECONDS = 60;

export default function RegisterPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState("form");
  // Kept in RAM only so Step 2 can re-call POST /auth/register when resending OTP.
  const [pendingPayload, setPendingPayload] = useState(null);
  const [apiError, setApiError] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [isResending, setIsResending] = useState(false);

  const registerForm = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      phone: "",
      password: "",
      confirmPassword: "",
    },
  });

  const otpForm = useForm({
    resolver: zodResolver(verifyRegisterOtpSchema),
    defaultValues: {
      otp: "",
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

  const handleRegisterSubmit = async (values) => {
    setApiError("");

    // Exclude confirmPassword because backend Joi schema rejects unknown fields.
    const payload = {
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      password: values.password,
    };

    try {
      const response = await authApi.register(payload);
      setPendingPayload(payload);
      otpForm.reset({ otp: "" });
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      setStep("otp");
      toast.success(
        response?.message || "Mã OTP đã được gửi đến email của bạn",
      );
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  };

  const handleVerifyOtpSubmit = async (values) => {
    if (!pendingPayload?.email) {
      setStep("form");
      return;
    }

    setApiError("");

    try {
      const response = await authApi.verifyRegisterOtp({
        email: pendingPayload.email,
        otp: values.otp,
      });

      toast.success(response?.message || "Đăng ký tài khoản thành công");
      navigate(ROUTES.LOGIN, {
        replace: true,
        state: { email: pendingPayload.email },
      });
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    }
  };

  const handleResendOtp = async () => {
    if (!pendingPayload || resendCooldown > 0 || isResending) {
      return;
    }

    setApiError("");
    setIsResending(true);

    try {
      const response = await authApi.register(pendingPayload);
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      toast.success(response?.message || "Đã gửi lại mã OTP đến email của bạn");
    } catch (error) {
      setApiError(getApiErrorMessage(error));
    } finally {
      setIsResending(false);
    }
  };

  const handleBackToForm = () => {
    setApiError("");
    otpForm.reset({ otp: "" });
    setStep("form");
  };

  if (step === "otp") {
    const {
      register: registerOtpField,
      handleSubmit: handleOtpSubmit,
      formState: { errors: otpErrors, isSubmitting: isVerifying },
    } = otpForm;
    const otpField = registerOtpField("otp");

    return (
      <AuthLayout
        title="Xác thực OTP"
        subtitle={`Nhập mã 8 chữ số đã gửi đến ${pendingPayload?.email || ""}. Mã có hiệu lực trong 5 phút.`}
        footer={
          <button
            type="button"
            onClick={handleBackToForm}
            disabled={isVerifying || isResending}
            className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại sửa thông tin
          </button>
        }
      >
        <form
          onSubmit={handleOtpSubmit(handleVerifyOtpSubmit)}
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
            error={otpErrors.otp?.message}
            disabled={isVerifying}
            className="text-center font-mono text-base font-semibold tracking-[0.35em] placeholder:tracking-[0.35em]"
            {...otpField}
            onChange={(event) => {
              event.target.value = event.target.value
                .replace(/\D/g, "")
                .slice(0, 8);
              otpField.onChange(event);
            }}
          />

          <div className="pt-1">
            <Button type="submit" isLoading={isVerifying} className="w-full">
              {isVerifying ? "Đang xác thực..." : "Xác nhận đăng ký"}
            </Button>
          </div>

          <div className="flex items-center justify-between pt-1 text-xs text-ink-secondary">
            <span>Chưa nhận được mã?</span>
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resendCooldown > 0 || isResending || isVerifying}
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
    register: registerField,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = registerForm;
  const phoneField = registerField("phone");

  return (
    <AuthLayout
      title="Đăng ký"
      footer={
        <>
          Đã có tài khoản?{" "}
          <Link
            to={ROUTES.LOGIN}
            className="font-semibold text-brand-600 transition-colors hover:text-brand-700 hover:underline"
          >
            Đăng nhập
          </Link>
        </>
      }
    >
      <form
        onSubmit={handleSubmit(handleRegisterSubmit)}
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
          label="Họ và tên"
          type="text"
          placeholder="Nguyễn Văn A"
          autoComplete="name"
          leftIcon={User}
          error={errors.fullName?.message}
          disabled={isSubmitting}
          {...registerField("fullName")}
        />

        <Input
          label="Email"
          type="email"
          placeholder="name@movra.vn"
          autoComplete="email"
          leftIcon={Mail}
          error={errors.email?.message}
          disabled={isSubmitting}
          {...registerField("email")}
        />

        <Input
          label="Số điện thoại"
          type="tel"
          inputMode="numeric"
          maxLength={10}
          placeholder="0912345678"
          autoComplete="tel"
          leftIcon={Phone}
          error={errors.phone?.message}
          disabled={isSubmitting}
          {...phoneField}
          onChange={(event) => {
            event.target.value = event.target.value
              .replace(/\D/g, "")
              .slice(0, 10);
            phoneField.onChange(event);
          }}
        />

        <Input
          label="Mật khẩu"
          type="password"
          placeholder="Từ 6 đến 24 ký tự"
          autoComplete="new-password"
          leftIcon={Lock}
          error={errors.password?.message}
          disabled={isSubmitting}
          {...registerField("password")}
        />

        <Input
          label="Xác nhận mật khẩu"
          type="password"
          placeholder="Nhập lại mật khẩu"
          autoComplete="new-password"
          leftIcon={Lock}
          error={errors.confirmPassword?.message}
          disabled={isSubmitting}
          {...registerField("confirmPassword")}
        />

        <div className="pt-1">
          <Button type="submit" isLoading={isSubmitting} className="w-full">
            {isSubmitting ? "Đang gửi mã OTP..." : "Tiếp tục"}
          </Button>
        </div>
      </form>
    </AuthLayout>
  );
}
