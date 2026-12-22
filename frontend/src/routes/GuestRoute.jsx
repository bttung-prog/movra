import { Navigate, Outlet } from "react-router-dom";

import FullPageSpinner from "@/components/common/FullPageSpinner";
import { getRoleHomePath } from "@/constants/roles";
import { useAuthStore } from "@/stores/useAuthStore";

export default function GuestRoute() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const user = useAuthStore((state) => state.user);

  if (!isInitialized) {
    return <FullPageSpinner />;
  }

  if (isAuthenticated) {
    return <Navigate to={getRoleHomePath(user?.role)} replace />;
  }

  return <Outlet />;
}
