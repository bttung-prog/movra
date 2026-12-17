import express from "express";

import authMiddleware from "../../middlewares/auth.middleware.js";
import authorize from "../../middlewares/authorize.middleware.js";
import createRateLimiter from "../../middlewares/rateLimit.middleware.js";
import validate from "../../middlewares/validate.middleware.js";

import { COMMON_MESSAGES } from "../../constants/messages.js";
import { ROLES } from "../../constants/user/roles.js";

import { ApiError } from "../../utils/ApiError.js";

import authValidator from "./auth.validator.js";
import authController from "./auth.controller.js";

const allowedClientOrigin =
  process.env.CLIENT_ORIGIN || "http://localhost:5173";

const validateClientOrigin = (req, res, next) => {
  const origin = req.get("Origin");
  if (origin && origin !== allowedClientOrigin) {
    return next(new ApiError(403, COMMON_MESSAGES.FORBIDDEN));
  }
  next();
};

const authRouter = express.Router();

const otpRequestRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
});

const otpVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 15,
});

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
});

const ALL_ROLES = Object.values(ROLES);

authRouter.post(
  "/register",
  otpRequestRateLimiter,
  validate(authValidator.registerSchema),
  authController.register,
);

authRouter.post(
  "/register/verify-otp",
  otpVerifyRateLimiter,
  validate(authValidator.verifyRegisterOtpSchema),
  authController.verifyRegisterOtp,
);

authRouter.post(
  "/forgot-password",
  otpRequestRateLimiter,
  validate(authValidator.requestPasswordResetOtpSchema),
  authController.requestPasswordResetOtp,
);

authRouter.post(
  "/reset-password",
  otpVerifyRateLimiter,
  validate(authValidator.resetPasswordSchema),
  authController.resetPasswordWithOtp,
);

authRouter.patch(
  "/change-password",
  authMiddleware,
  authorize(...ALL_ROLES),
  validate(authValidator.changePasswordSchema),
  authController.changePassword,
);

authRouter.post(
  "/login",
  validateClientOrigin,
  loginRateLimiter,
  validate(authValidator.loginSchema),
  authController.login,
);

authRouter.post(
  "/refresh-token",
  validateClientOrigin,
  authController.refreshAccessToken,
);

authRouter.post("/logout", validateClientOrigin, authController.logout);

export default authRouter;
