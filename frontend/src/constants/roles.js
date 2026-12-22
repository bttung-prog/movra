import { ROUTES } from "@/constants/routes";

export const ROLES = {
  ADMIN: "admin",
  DRIVER: "driver",
  DISPATCHER: "dispatcher",
  ACCOUNTANT: "accountant",
  FLEET_MANAGER: "fleet_manager",
  WAREHOUSE_STAFF: "warehouse_staff",
  CUSTOMER: "customer",
};

export const ROLE_HOME_PATHS = {
  [ROLES.ADMIN]: ROUTES.ADMIN,
  [ROLES.DISPATCHER]: ROUTES.DISPATCHER,
  [ROLES.WAREHOUSE_STAFF]: ROUTES.WAREHOUSE,
  [ROLES.FLEET_MANAGER]: ROUTES.FLEET,
  [ROLES.ACCOUNTANT]: ROUTES.ACCOUNTANT,
  [ROLES.CUSTOMER]: ROUTES.CUSTOMER,
};

export const getRoleHomePath = (role) =>
  ROLE_HOME_PATHS[role] || ROUTES.UNAUTHORIZED;
