import { Navigate } from "react-router-dom";

import { getRoleHomePath } from "@/constants/roles";
import { useAuthStore } from "@/stores/useAuthStore";

export default function RoleRedirect() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const user = useAuthStore((state) => state.user);

  if (!isInitialized) {
    return null;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={getRoleHomePath(user?.role)} replace />;
}
