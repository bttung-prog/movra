import { createBrowserRouter } from "react-router-dom";

import { ROLES } from "@/constants/roles";
import AccountantLayout from "@/layouts/AccountantLayout";
import AdminLayout from "@/layouts/AdminLayout";
import CustomerLayout from "@/layouts/CustomerLayout";
import DispatcherLayout from "@/layouts/DispatcherLayout";
import FleetLayout from "@/layouts/FleetLayout";
import WarehouseLayout from "@/layouts/WarehouseLayout";
import GuestRoute from "@/routes/GuestRoute";
import ProtectedRoute from "@/routes/ProtectedRoute";
import RoleRedirect from "@/routes/RoleRedirect";
import RoleRoute from "@/routes/RoleRoute";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <RoleRedirect />,
  },
  {
    element: <GuestRoute />,
    children: [
      {
        path: "/login",
        element: null,
      },
      {
        path: "/register",
        element: null,
      },
      {
        path: "/forgot-password",
        element: null,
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
            path: "/admin",
            element: <AdminLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.DISPATCHER]} />,
        children: [
          {
            path: "/dispatcher",
            element: <DispatcherLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.WAREHOUSE_STAFF]} />,
        children: [
          {
            path: "/warehouse",
            element: <WarehouseLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.FLEET_MANAGER]} />,
        children: [
          {
            path: "/fleet",
            element: <FleetLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.ACCOUNTANT]} />,
        children: [
          {
            path: "/accountant",
            element: <AccountantLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
      {
        element: <RoleRoute allowedRoles={[ROLES.CUSTOMER]} />,
        children: [
          {
            path: "/customer",
            element: <CustomerLayout />,
            children: [{ index: true, element: null }],
          },
        ],
      },
    ],
  },
  {
    path: "/unauthorized",
    element: null,
  },
  {
    path: "*",
    element: null,
  },
]);
