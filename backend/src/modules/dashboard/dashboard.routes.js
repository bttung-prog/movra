import express from "express";

import authorize from "../../middlewares/authorize.middleware.js";
import validate from "../../middlewares/validate.middleware.js";

import { ROLES } from "../../constants/user/roles.js";

import dashboardController from "./dashboard.controller.js";
import dashboardValidator from "./dashboard.validator.js";

const dashboardRouter = express.Router();

dashboardRouter.get(
  "/overview",
  authorize(ROLES.ADMIN, ROLES.ACCOUNTANT),
  dashboardController.getOverview,
);

dashboardRouter.get(
  "/driver-performance",
  authorize(ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.FLEET_MANAGER),
  validate(dashboardValidator.driverPerformanceQuerySchema, "query"),
  dashboardController.getDriverPerformance,
);

dashboardRouter.get(
  "/fleet-status",
  authorize(ROLES.ADMIN, ROLES.ACCOUNTANT, ROLES.FLEET_MANAGER),
  dashboardController.getFleetStatus,
);

export default dashboardRouter;
