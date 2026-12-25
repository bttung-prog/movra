import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Banknote,
  Bell,
  Calculator,
  CreditCard,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  UserCircle,
  Wallet,
  X,
} from "lucide-react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { toast } from "sonner";

import { ROUTES } from "@/constants/routes";
import { notificationApi } from "@/features/customer/api/notificationApi";
import { CUSTOMER_ROUTES } from "@/features/customer/constants/routes";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/useAuthStore";

const NAV_GROUPS = [
  {
    label: "Vận hành",
    items: [
      {
        label: "Tổng quan",
        to: CUSTOMER_ROUTES.ROOT,
        icon: LayoutDashboard,
        end: true,
      },
      {
        label: "Đơn hàng",
        to: CUSTOMER_ROUTES.ORDERS,
        icon: Package,
      },
      {
        label: "Tra cứu vận đơn",
        to: CUSTOMER_ROUTES.TRACKING,
        icon: Search,
      },
    ],
  },
  {
    label: "Tài chính",
    items: [
      {
        label: "Ví doanh nghiệp",
        to: CUSTOMER_ROUTES.WALLET,
        icon: Wallet,
      },
      {
        label: "Hóa đơn",
        to: CUSTOMER_ROUTES.INVOICES,
        icon: FileText,
      },
      {
        label: "Lịch sử thanh toán",
        to: CUSTOMER_ROUTES.PAYMENTS,
        icon: CreditCard,
      },
      {
        label: "Đối soát COD",
        to: CUSTOMER_ROUTES.COD_SETTLEMENTS,
        icon: Banknote,
      },
    ],
  },
  {
    label: "Công cụ & Danh bạ",
    items: [
      {
        label: "Ước tính cước",
        to: CUSTOMER_ROUTES.PRICING,
        icon: Calculator,
      },
      {
        label: "Sổ địa chỉ",
        to: CUSTOMER_ROUTES.ADDRESSES,
        icon: MapPin,
      },
    ],
  },
  {
    label: "Tài khoản & Hỗ trợ",
    items: [
      {
        label: "Đánh giá dịch vụ",
        to: CUSTOMER_ROUTES.FEEDBACKS,
        icon: MessageSquare,
      },
      {
        label: "Thông báo",
        to: CUSTOMER_ROUTES.NOTIFICATIONS,
        icon: Bell,
        showUnreadBadge: true,
      },
      {
        label: "Hồ sơ & Bảo mật",
        to: CUSTOMER_ROUTES.PROFILE,
        icon: UserCircle,
      },
    ],
  },
];

function SidebarNav({ collapsed = false, unreadCount = 0, onNavigate }) {
  const unreadLabel = unreadCount > 99 ? "99+" : String(unreadCount);

  return (
    <nav
      aria-label="Điều hướng khách hàng"
      className="flex-1 space-y-6 overflow-y-auto px-3 py-4"
    >
      {NAV_GROUPS.map((group) => (
        <div key={group.label} className="space-y-1">
          {!collapsed && (
            <p className="px-3 pb-1 text-xs font-medium text-ink-muted">
              {group.label}
            </p>
          )}

          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const hasUnread = Boolean(
                item.showUnreadBadge && unreadCount > 0,
              );
              const accessibleLabel = hasUnread
                ? `${item.label} (${unreadCount} chưa đọc)`
                : item.label;

              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    title={collapsed ? accessibleLabel : undefined}
                    aria-label={collapsed ? accessibleLabel : undefined}
                    className={({ isActive }) =>
                      cn(
                        "group relative flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none",
                        collapsed && "justify-center px-0",
                        isActive
                          ? "bg-brand-50 font-semibold text-brand-800 ring-1 ring-brand-200"
                          : "font-medium text-ink-secondary hover:bg-slate-100 hover:text-ink-primary active:bg-slate-200/70",
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-brand-600"
                          />
                        )}
                        <Icon
                          className={cn(
                            "h-5 w-5 shrink-0",
                            isActive
                              ? "text-brand-700"
                              : "text-slate-500 group-hover:text-ink-primary",
                          )}
                          aria-hidden="true"
                        />
                        {!collapsed && (
                          <span className="min-w-0 flex-1 truncate">
                            {item.label}
                          </span>
                        )}
                        {hasUnread && !collapsed && (
                          <span className="shrink-0 rounded-full bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white">
                            {unreadLabel}
                          </span>
                        )}
                        {hasUnread && collapsed && (
                          <span
                            aria-hidden="true"
                            className="absolute top-1.5 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white"
                          >
                            {unreadLabel}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export default function CustomerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [openMenuLocationKey, setOpenMenuLocationKey] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const { data: unreadData } = useQuery({
    queryKey: ["customer", "notifications", "unread-count"],
    queryFn: () => notificationApi.getMyNotifications({ page: 1, limit: 1 }),
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const unreadCount = unreadData?.unreadCount ?? 0;
  const unreadBadgeText = unreadCount > 99 ? "99+" : String(unreadCount);

  const mobileMenuOpen = openMenuLocationKey === location.key;
  const mobileTriggerRef = useRef(null);
  const mobileDrawerRef = useRef(null);

  // Escape key & focus restoration for mobile drawer
  useEffect(() => {
    if (!mobileMenuOpen) {
      return undefined;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileDrawerRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpenMenuLocationKey(null);
        mobileTriggerRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [mobileMenuOpen]);

  const handleCloseMobileDrawer = () => {
    setOpenMenuLocationKey(null);
    mobileTriggerRef.current?.focus();
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
      toast.success("Đã đăng xuất tài khoản");
      navigate(ROUTES.LOGIN, { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  const displayName = user?.fullName || user?.username || "Khách hàng";
  const displaySub = user?.email || user?.phone || "";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="flex min-h-screen bg-surface-muted text-ink-primary">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-r border-border-subtle bg-surface transition-[width] duration-200 lg:sticky lg:top-0 lg:flex lg:h-screen lg:self-start",
          sidebarCollapsed ? "w-20" : "w-64",
        )}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center border-b border-border-subtle px-4",
            sidebarCollapsed ? "justify-center" : "justify-between",
          )}
        >
          {!sidebarCollapsed && (
            <Link
              to={ROUTES.CUSTOMER}
              className="flex items-baseline gap-2 rounded-md px-1 py-1 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
            >
              <span className="text-xl font-bold tracking-tight text-brand-700">
                Movra
              </span>
              <span className="text-xs font-medium text-ink-muted">
                Khách hàng
              </span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setSidebarCollapsed((prev) => !prev)}
            aria-expanded={!sidebarCollapsed}
            aria-label={
              sidebarCollapsed
                ? "Mở rộng thanh điều hướng"
                : "Thu gọn thanh điều hướng"
            }
            className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        <SidebarNav collapsed={sidebarCollapsed} unreadCount={unreadCount} />

        <div className="shrink-0 border-t border-border-subtle p-3">
          {!sidebarCollapsed ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-muted px-2 py-2">
              <Link
                to={CUSTOMER_ROUTES.PROFILE}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1 py-0.5 transition-colors hover:bg-slate-200/60 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
              >
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-xs font-semibold text-brand-800"
                >
                  {initials || "KH"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-primary">
                    {displayName}
                  </p>
                  {displaySub && (
                    <p className="truncate text-xs text-ink-muted">
                      {displaySub}
                    </p>
                  )}
                </div>
              </Link>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-danger focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={isLoggingOut}
              onClick={handleLogout}
              aria-label="Đăng xuất"
              title="Đăng xuất"
              className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-danger focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none disabled:opacity-50"
            >
              <LogOut className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              handleCloseMobileDrawer();
            }
          }}
        >
          <div className="fixed inset-0 bg-slate-900/50" aria-hidden="true" />
          <div
            ref={mobileDrawerRef}
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng khách hàng"
            tabIndex={-1}
            className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-surface shadow-xl focus:outline-none"
          >
            <div className="flex h-16 items-center justify-between border-b border-border-subtle px-4">
              <Link
                to={ROUTES.CUSTOMER}
                className="flex items-baseline gap-2"
                onClick={() => setOpenMenuLocationKey(null)}
              >
                <span className="text-xl font-bold tracking-tight text-brand-700">
                  Movra
                </span>
                <span className="text-xs font-medium text-ink-muted">
                  Khách hàng
                </span>
              </Link>
              <button
                type="button"
                onClick={handleCloseMobileDrawer}
                aria-label="Đóng menu điều hướng"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <SidebarNav
              unreadCount={unreadCount}
              onNavigate={() => setOpenMenuLocationKey(null)}
            />

            <div className="border-t border-border-subtle p-4">
              <Link
                to={CUSTOMER_ROUTES.PROFILE}
                onClick={() => setOpenMenuLocationKey(null)}
                className="mb-3 flex items-center gap-3 rounded-lg p-1.5 transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
              >
                <div
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-sm font-semibold text-brand-800"
                >
                  {initials || "KH"}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-ink-primary">
                    {displayName}
                  </p>
                  {displaySub && (
                    <p className="truncate text-xs text-ink-muted">
                      {displaySub}
                    </p>
                  )}
                </div>
              </Link>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 text-sm font-medium text-danger transition-colors hover:bg-red-100 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:outline-none disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{isLoggingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border-subtle bg-surface px-4 sm:px-6 lg:hidden">
          <button
            ref={mobileTriggerRef}
            type="button"
            onClick={() => setOpenMenuLocationKey(location.key)}
            aria-label="Mở menu điều hướng"
            aria-expanded={mobileMenuOpen}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            to={ROUTES.CUSTOMER}
            className="text-lg font-bold tracking-tight text-brand-700"
          >
            Movra
          </Link>

          <Link
            to={CUSTOMER_ROUTES.NOTIFICATIONS}
            aria-label={
              unreadCount > 0
                ? `Thông báo (${unreadCount} chưa đọc)`
                : "Thông báo"
            }
            className="relative ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-ink-primary focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:outline-none"
          >
            <Bell className="h-5 w-5" aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white"
              >
                {unreadBadgeText}
              </span>
            )}
          </Link>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
