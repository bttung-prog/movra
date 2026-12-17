import express from "express";

import authorize from "../../middlewares/authorize.middleware.js";
import validate from "../../middlewares/validate.middleware.js";

import { ROLES } from "../../constants/user/roles.js";

import adminValidator from "./admin.validator.js";
import adminController from "./admin.controller.js";

const adminRouter = express.Router();

adminRouter.use(authorize(ROLES.ADMIN));

adminRouter.post(
  "/users",
  validate(adminValidator.createUserSchema),
  adminController.createUser,
);

adminRouter.get(
  "/users",
  validate(adminValidator.queryUserSchema, "query"),
  adminController.getAllUsers,
);

adminRouter.get(
  "/users/:userId",
  validate(adminValidator.paramUserIdSchema, "params"),
  adminController.getUserById,
);

adminRouter.patch(
  "/users/:userId/role",
  validate(adminValidator.paramUserIdSchema, "params"),
  validate(adminValidator.changeRoleUserSchema),
  adminController.changeRoleUser,
);

adminRouter.patch(
  "/users/:userId/status",
  validate(adminValidator.paramUserIdSchema, "params"),
  validate(adminValidator.changeStatusUserSchema),
  adminController.changeStatusUser,
);

adminRouter.patch(
  "/users/:userId/reset-password",
  validate(adminValidator.paramUserIdSchema, "params"),
  validate(adminValidator.resetPasswordSchema),
  adminController.resetPassword,
);

adminRouter.patch(
  "/users/:userId",
  validate(adminValidator.paramUserIdSchema, "params"),
  validate(adminValidator.updateUserSchema),
  adminController.updateUser,
);

export default adminRouter;
