import express from "express";

import authorize from "../../middlewares/authorize.middleware.js";
import validate from "../../middlewares/validate.middleware.js";

import { ROLES } from "../../constants/roles.js";

import fleetManagerValidator from "./fleetManager.validator.js";
import fleetManagerController from "./fleetManager.controller.js";

const fleetManagerRouter = express.Router();

fleetManagerRouter.get(
  "/me",
  authorize(ROLES.FLEET_MANAGER),
  fleetManagerController.getMyProfile,
);

fleetManagerRouter.post(
  "/",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.createFleetManagerSchema),
  fleetManagerController.create,
);

fleetManagerRouter.get(
  "/",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.queryFleetManagerSchema, "query"),
  fleetManagerController.getAll,
);

fleetManagerRouter.get(
  "/code/:fleetManagerCode",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.paramCodeSchema, "params"),
  fleetManagerController.getByCode,
);

fleetManagerRouter.get(
  "/user/:userId",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.paramUserIdSchema, "params"),
  fleetManagerController.getByUserId,
);

fleetManagerRouter.get(
  "/:fleetManagerId",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.paramFleetManagerIdSchema, "params"),
  fleetManagerController.getById,
);

fleetManagerRouter.patch(
  "/:fleetManagerId/status",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.paramFleetManagerIdSchema, "params"),
  validate(fleetManagerValidator.updateStatusSchema),
  fleetManagerController.updateStatus,
);

fleetManagerRouter.delete(
  "/:fleetManagerId",
  authorize(ROLES.ADMIN),
  validate(fleetManagerValidator.paramFleetManagerIdSchema, "params"),
  fleetManagerController.deleteById,
);

export default fleetManagerRouter;
