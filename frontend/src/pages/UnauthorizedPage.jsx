import { useState } from "react";
import { Home, LogIn, LogOut, ShieldAlert } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import Button from "@/components/common/Button";
import { ROLE_HOME_PATHS } from "@/constants/roles";
import { ROUTES } from "@/constants/routes";
import { useAuthStore } from "@/stores/useAuthStore";

export default function UnauthorizedPage() {
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const homePath = user?.role ? ROLE_HOME_PATHS[user.role] : null;

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success("Đã đăng xuất");
      navigate(ROUTES.LOGIN, { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-brand-50 via-surface-muted to-surface-muted px-4 py-10 sm:px-6">
      <div className="w-full max-w-md rounded-2xl border border-border-subtle bg-surface p-6 text-center shadow-sm sm:p-8">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-danger ring-1 ring-red-100">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>

        <p className="text-xs font-semibold tracking-wider text-danger uppercase">
          Lỗi 403
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-ink-primary">
          Không có quyền truy cập
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Tài khoản của bạn không được phép truy cập vào trang này. Vui lòng
          quay về khu vực làm việc hoặc đăng nhập bằng tài khoản khác.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          {isAuthenticated && homePath && (
            <Button
              onClick={() => navigate(homePath, { replace: true })}
              disabled={isLoggingOut}
              className="w-full sm:w-auto"
            >
              <Home className="h-4 w-4" aria-hidden="true" />
              Về trang chính
            </Button>
          )}

          {isAuthenticated ? (
            <Button
              variant={homePath ? "outline" : "primary"}
              isLoading={isLoggingOut}
              onClick={handleLogout}
              className="w-full sm:w-auto"
            >
              {!isLoggingOut && (
                <LogOut className="h-4 w-4" aria-hidden="true" />
              )}
              {isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất"}
            </Button>
          ) : (
            <Button
              onClick={() => navigate(ROUTES.LOGIN, { replace: true })}
              className="w-full sm:w-auto"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              Đi tới đăng nhập
            </Button>
          )}
        </div>
      </div>
    </main>
  );
}
