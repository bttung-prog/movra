import { ArrowLeft, Compass, Home, LogIn } from "lucide-react";
import { useNavigate } from "react-router-dom";

import Button from "@/components/common/Button";
import { ROLE_HOME_PATHS } from "@/constants/roles";
import { ROUTES } from "@/constants/routes";
import { useAuthStore } from "@/stores/useAuthStore";

export default function NotFoundPage() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);

  const homePath = user?.role ? ROLE_HOME_PATHS[user.role] : null;
  const primaryTarget = isAuthenticated && homePath ? homePath : ROUTES.LOGIN;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-linear-to-b from-brand-50 via-surface-muted to-surface-muted px-4 py-10 sm:px-6">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-600 ring-1 ring-brand-200">
          <Compass className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold tracking-wider text-brand-600 uppercase">
          Lỗi 404
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary">
          Không tìm thấy trang
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Đường dẫn bạn truy cập không tồn tại hoặc đã bị thay đổi.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Button
            onClick={() => navigate(primaryTarget, { replace: true })}
            className="w-full sm:w-auto"
          >
            {isAuthenticated && homePath ? (
              <>
                <Home className="h-4 w-4" aria-hidden="true" />
                Về trang chính
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" aria-hidden="true" />
                Đi tới đăng nhập
              </>
            )}
          </Button>

          <Button
            variant="outline"
            onClick={() => navigate(-1)}
            className="w-full sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Quay lại
          </Button>
        </div>
      </div>
    </main>
  );
}
