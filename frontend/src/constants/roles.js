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
  [ROLES.ADMIN]: "/admin",
  [ROLES.DISPATCHER]: "/dispatcher",
  [ROLES.WAREHOUSE_STAFF]: "/warehouse",
  [ROLES.FLEET_MANAGER]: "/fleet",
  [ROLES.ACCOUNTANT]: "/accountant",
  [ROLES.CUSTOMER]: "/customer",
};

export const getRoleHomePath = (role) =>
  ROLE_HOME_PATHS[role] || "/unauthorized";
