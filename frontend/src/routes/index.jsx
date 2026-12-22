import { createBrowserRouter } from "react-router-dom";

import { ROLES } from "@/constants/roles";
import { ROUTES } from "@/constants/routes";
import ForgotPasswordPage from "@/features/auth/pages/ForgotPasswordPage";
import LoginPage from "@/features/auth/pages/LoginPage";
import RegisterPage from "@/features/auth/pages/RegisterPage";
import AccountantLayout from "@/layouts/AccountantLayout";
import AdminLayout from "@/layouts/AdminLayout";
import CustomerLayout from "@/layouts/CustomerLayout";
import DispatcherLayout from "@/layouts/DispatcherLayout";
import FleetLayout from "@/layouts/FleetLayout";
import WarehouseLayout from "@/layouts/WarehouseLayout";
import NotFoundPage from "@/pages/NotFoundPage";
import UnauthorizedPage from "@/pages/UnauthorizedPage";
import GuestRoute from "@/routes/GuestRoute";
import ProtectedRoute from "@/routes/ProtectedRoute";
import RoleRedirect from "@/routes/RoleRedirect";
import RoleRoute from "@/routes/RoleRoute";

export const router = createBrowserRouter([
  {
    path: ROUTES.HOME,
    element: <RoleRedirect />,
  },
  {
    element: <GuestRoute />,
    children: [
      {
        path: ROUTES.LOGIN,
        element: <LoginPage />,
      },
      {
        path: ROUTES.REGISTER,
        element: <RegisterPage />,
      },
      {
        path: ROUTES.FORGOT_PASSWORD,
        element: <ForgotPasswordPage />,
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <RoleRoute allowedRoles={[ROLES.ADMIN]} />,
        children: [
          {
            path: ROUTES.ADMIN,
            element: <AdminLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.DISPATCHER]} />,
        children: [
          {
            path: ROUTES.DISPATCHER,
            element: <DispatcherLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.WAREHOUSE_STAFF]} />,
        children: [
          {
            path: ROUTES.WAREHOUSE,
            element: <WarehouseLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.FLEET_MANAGER]} />,
        children: [
          {
            path: ROUTES.FLEET,
            element: <FleetLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.ACCOUNTANT]} />,
        children: [
          {
            path: ROUTES.ACCOUNTANT,
            element: <AccountantLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.CUSTOMER]} />,
        children: [
          {
            path: ROUTES.CUSTOMER,
            element: <CustomerLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
    ],
  },
  {
    path: ROUTES.UNAUTHORIZED,
    element: <UnauthorizedPage />,
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);
