import { Suspense, lazy } from "react";
import { Loader2 } from "lucide-react";

import { SkeletonBlock } from "@/components/common/Skeleton";
import { ROLES } from "@/constants/roles";
import { ROUTES } from "@/constants/routes";
import { CUSTOMER_ROUTE_SEGMENTS } from "@/features/customer/constants/routes";
import RoleRoute from "@/routes/RoleRoute";

const layoutFallback = (
  <div
    role="status"
    aria-live="polite"
    className="flex min-h-screen items-center justify-center bg-surface-muted"
  >
    <div className="flex items-center gap-2.5 text-sm font-medium text-ink-secondary">
      <Loader2
        className="h-5 w-5 animate-spin text-brand-600"
        aria-hidden="true"
      />
      <span>Đang tải cổng khách hàng...</span>
    </div>
  </div>
);

const pageFallback = (
  <div
    role="status"
    aria-live="polite"
    aria-label="Đang tải nội dung trang"
    className="space-y-5"
  >
    <SkeletonBlock className="h-8 w-56" />
    <SkeletonBlock className="h-32 w-full rounded-xl" />
    <SkeletonBlock className="h-64 w-full rounded-xl" />
  </div>
);

const lazyRouteElement = (loader, fallback) => {
  const LazyComponent = lazy(loader);
  return (
    <Suspense fallback={fallback}>
      <LazyComponent />
    </Suspense>
  );
};

export const customerRoutes = {
  element: <RoleRoute allowedRoles={[ROLES.CUSTOMER]} />,
  children: [
    {
      path: ROUTES.CUSTOMER,
      element: lazyRouteElement(
        () => import("@/layouts/CustomerLayout"),
        layoutFallback,
      ),
      children: [
        {
          index: true,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/CustomerDashboardPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.ORDERS,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/OrdersListPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.ORDER_CREATE,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/CreateOrderWizardPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.ORDER_DETAIL,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/OrderDetailPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.TRACKING,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/PublicTrackingPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.PRICING,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/PricingPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.ADDRESSES,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/AddressesPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.INVOICES,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/InvoicesPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.INVOICE_DETAIL,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/InvoiceDetailPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.PAYMENTS,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/PaymentsPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.WALLET,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/WalletPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.COD_SETTLEMENTS,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/CodSettlementsPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.FEEDBACKS,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/FeedbacksPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.NOTIFICATIONS,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/NotificationsPage"),
            pageFallback,
          ),
        },
        {
          path: CUSTOMER_ROUTE_SEGMENTS.PROFILE,
          element: lazyRouteElement(
            () => import("@/features/customer/pages/ProfilePage"),
            pageFallback,
          ),
        },
      ],
    },
  ],
};
