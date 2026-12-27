import mongoose from "mongoose";

import {
  MAX_OTP_ATTEMPTS,
  OTP_EXPIRY_MS,
  OTP_RESEND_COOLDOWN_MS,
} from "../../constants/auth/auth.js";
import { USER_STATUSES } from "../../constants/user/userStatuses.js";
import { WAREHOUSE_STATUSES } from "../../constants/warehouse/warehouseStatuses.js";
import { ROLES } from "../../constants/user/roles.js";
import { AUTH_MESSAGES, USER_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
} from "../../utils/jwt.js";
import { comparePassword, hashPassword } from "../../utils/password.js";
import { generateOtp } from "../../utils/generateCode.js";
import {
  sendPasswordResetOtpEmail,
  sendRegisterOtpEmail,
} from "../../utils/email.js";

import userService from "../user/user.service.js";
import customerService from "../customer/customer.service.js";
import driverService from "../driver/driver.service.js";
import staffService from "../staff/staff.service.js";
import dispatcherService from "../dispatcher/dispatcher.service.js";
import accountantService from "../accountant/accountant.service.js";
import fleetManagerService from "../fleetManager/fleetManager.service.js";

import authRepository from "./auth.repository.js";

const assertOtpCooldown = (existingOtp) => {
  if (!existingOtp?.updatedAt) {
    return;
  }

  const elapsedMs = Date.now() - new Date(existingOtp.updatedAt).getTime();
  if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000),
    );
    throw new ApiError(
      429,
      AUTH_MESSAGES.OTP_RESEND_TOO_SOON(retryAfterSeconds),
    );
  }
};

const createUser = async ({ password, ...userData }) => {
  const passwordHash = await hashPassword(password);
  return userService.createWithHashedPassword({ ...userData, passwordHash });
};

const changePassword = async (userId, oldPassword, newPassword) => {
  const user = await userService.getPasswordHash(userId);

  if (!user) {
    throw new ApiError(404, USER_MESSAGES.NOT_FOUND);
  }

  const isMatchPassword = await comparePassword(oldPassword, user.password);
  if (!isMatchPassword) {
    throw new ApiError(401, USER_MESSAGES.OLD_PASSWORD_INCORRECT);
  }

  const passwordHash = await hashPassword(newPassword);
  const updatedUser = await userService.updatePasswordHash(
    userId,
    passwordHash,
  );

  await authRepository.deleteRefreshTokenByUserId(userId);
  return updatedUser;
};

const updateLastLoginAt = (userId) => {
  return userService.updateLastLoginAt(userId);
};

const assertOtpValid = async ({ email, otp, findOtp, incrementAttempts }) => {
  const savedOtp = await findOtp(email);

  if (
    !savedOtp ||
    savedOtp.expiresAt <= new Date() ||
    savedOtp.attempts >= MAX_OTP_ATTEMPTS
  ) {
    throw new ApiError(400, AUTH_MESSAGES.INVALID_OR_EXPIRED_OTP);
  }

  if (savedOtp.otp !== otp) {
    await incrementAttempts(email);
    throw new ApiError(400, AUTH_MESSAGES.INVALID_OR_EXPIRED_OTP);
  }
};

const verifyOtp = async ({
  email,
  otp,
  findOtp,
  incrementAttempts,
  consumeOtp,
}) => {
  await assertOtpValid({ email, otp, findOtp, incrementAttempts });

  const consumedOtp = await consumeOtp(email, otp);
  if (!consumedOtp) {
    throw new ApiError(400, AUTH_MESSAGES.INVALID_OR_EXPIRED_OTP);
  }

  return consumedOtp;
};

const getRoleSpecificInfo = async (user) => {
  const roleInfo = {};

  switch (user.role) {
    case ROLES.CUSTOMER: {
      try {
        const customer = await customerService.getByUserId(user._id);
        roleInfo.customerId = customer._id;
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) {
          throw new ApiError(403, AUTH_MESSAGES.CUSTOMER_PROFILE_MISSING);
        }
        throw error;
      }
      break;
    }

    case ROLES.DRIVER: {
      let driver;
      try {
        driver = await driverService.getByUserId(user._id);
        roleInfo.driverId = driver._id;
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) {
          throw new ApiError(403, AUTH_MESSAGES.DRIVER_PROFILE_MISSING);
        }
        throw error;
      }

      if (driver.status !== USER_STATUSES.ACTIVE) {
        throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
      }
      break;
    }

    case ROLES.WAREHOUSE_STAFF: {
      let staff;
      try {
        staff = await staffService.getByUserId(user._id);
        if (staff.status !== USER_STATUSES.ACTIVE) {
          throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
        }

        roleInfo.staffId = staff._id;
        roleInfo.warehouseId = staff.warehouseId?._id;
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) {
          throw new ApiError(403, AUTH_MESSAGES.STAFF_PROFILE_MISSING);
        }
        throw error;
      }

      if (!roleInfo.warehouseId) {
        throw new ApiError(403, AUTH_MESSAGES.STAFF_NO_WAREHOUSE);
      }

      if (
        staff.warehouseId.status !== WAREHOUSE_STATUSES.ACTIVE ||
        (staff.warehouseId.deletedAt !== null &&
          staff.warehouseId.deletedAt !== undefined)
      ) {
        throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
      }
      break;
    }

    case ROLES.DISPATCHER: {
      let dispatcher;
      try {
        dispatcher = await dispatcherService.getByUserId(user._id);
        roleInfo.dispatcherId = dispatcher._id;
        roleInfo.warehouseId = dispatcher.warehouseId?._id;
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) {
          throw new ApiError(403, AUTH_MESSAGES.DISPATCHER_PROFILE_MISSING);
        }
        throw error;
      }

      if (dispatcher.status !== USER_STATUSES.ACTIVE) {
        throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
      }

      if (!roleInfo.warehouseId) {
        throw new ApiError(403, AUTH_MESSAGES.DISPATCHER_NO_WAREHOUSE);
      }

      if (
        dispatcher.warehouseId.status !== WAREHOUSE_STATUSES.ACTIVE ||
        (dispatcher.warehouseId.deletedAt !== null &&
          dispatcher.warehouseId.deletedAt !== undefined)
      ) {
        throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
      }
      break;
    }

    case ROLES.ACCOUNTANT: {
      let accountant;
      try {
        accountant = await accountantService.getByUserId(user._id);
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) {
          throw new ApiError(403, AUTH_MESSAGES.ACCOUNTANT_PROFILE_MISSING);
        }
        throw error;
      }

      if (accountant.status !== USER_STATUSES.ACTIVE) {
        throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
      }

      roleInfo.accountantId = accountant._id;
      break;
    }

    case ROLES.FLEET_MANAGER: {
      let fleetManager;
      try {
        fleetManager = await fleetManagerService.getByUserId(user._id);
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 404) {
          throw new ApiError(403, AUTH_MESSAGES.FLEET_MANAGER_PROFILE_MISSING);
        }
        throw error;
      }

      if (fleetManager.status !== USER_STATUSES.ACTIVE) {
        throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
      }

      roleInfo.fleetManagerId = fleetManager._id;
      break;
    }

    default:
      break;
  }

  return roleInfo;
};

const register = async ({ email, password, fullName, phone }) => {
  if (await userService.getByEmail(email)) {
    throw new ApiError(409, USER_MESSAGES.EMAIL_EXISTS);
  }

  if (await userService.getByPhone(phone)) {
    throw new ApiError(409, USER_MESSAGES.PHONE_EXISTS);
  }

  const existingOtp = await authRepository.findRegisterOtpByEmail(email);
  assertOtpCooldown(existingOtp);

  const otp = generateOtp();
  await authRepository.createRegisterOtp({
    email,
    otp,
    expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    attempts: 0,
    pendingRegistration: {
      passwordHash: await hashPassword(password),
      fullName,
      phone,
    },
  });

  try {
    await sendRegisterOtpEmail(email, otp);
  } catch (error) {
    await authRepository.deleteRegisterOtpByEmail(email, otp);
    throw error;
  }

  return {
    email,
  };
};

const verifyRegisterOtp = async ({ email, otp }) => {
  await assertOtpValid({
    email,
    otp,
    findOtp: authRepository.findRegisterOtpByEmail,
    incrementAttempts: authRepository.incrementRegisterOtpAttempts,
  });

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let verifiedOtp;
    try {
      verifiedOtp = await authRepository.consumeRegisterOtp(
        email,
        otp,
        session,
      );
    } catch (error) {
      if (error?.code === 112) {
        throw new ApiError(400, AUTH_MESSAGES.INVALID_OR_EXPIRED_OTP);
      }
      throw error;
    }

    if (!verifiedOtp) {
      throw new ApiError(400, AUTH_MESSAGES.INVALID_OR_EXPIRED_OTP);
    }

    const newUser = await userService.createWithHashedPassword(
      {
        email,
        ...verifiedOtp.pendingRegistration,
        role: ROLES.CUSTOMER,
      },
      session,
    );

    await session.commitTransaction();

    return {
      _id: newUser._id,
      email: newUser.email,
      fullName: newUser.fullName,
      phone: newUser.phone,
      role: ROLES.CUSTOMER,
      status: newUser.status,
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

const requestPasswordResetOtp = async ({ email }) => {
  const user = await userService.getByEmail(email);

  if (user && user.status === USER_STATUSES.ACTIVE) {
    const existingOtp = await authRepository.findPasswordResetOtpByEmail(email);
    assertOtpCooldown(existingOtp);

    const otp = generateOtp();
    await authRepository.createPasswordResetOtp({
      email,
      otp,
      expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
      attempts: 0,
    });

    try {
      await sendPasswordResetOtpEmail(email, otp);
    } catch (error) {
      await authRepository.deletePasswordResetOtpByEmail(email, otp);
      throw error;
    }
  }
};

const resetPasswordWithOtp = async ({ email, otp, newPassword }) => {
  const user = await userService.getByEmail(email);

  if (!user || user.status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(400, AUTH_MESSAGES.INVALID_OR_EXPIRED_OTP);
  }

  await verifyOtp({
    email,
    otp,
    findOtp: authRepository.findPasswordResetOtpByEmail,
    incrementAttempts: authRepository.incrementPasswordResetOtpAttempts,
    consumeOtp: authRepository.consumePasswordResetOtp,
  });

  const passwordHash = await hashPassword(newPassword);
  await userService.updatePasswordHash(user._id, passwordHash);
  await authRepository.deleteRefreshTokenByUserId(user._id);
};

const login = async ({ email, password }) => {
  const user = await userService.getByEmail(email);

  if (!user) {
    throw new ApiError(401, AUTH_MESSAGES.INVALID_CREDENTIALS);
  }

  const isPasswordValid = await comparePassword(password, user.password);

  if (!isPasswordValid) {
    throw new ApiError(401, AUTH_MESSAGES.INVALID_CREDENTIALS);
  }

  if (user.status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
  }

  const roleSpecificInfo = await getRoleSpecificInfo(user);

  const payload = {
    userId: user._id,
    role: user.role,
    ...roleSpecificInfo,
  };

  const accessToken = generateAccessToken(payload);
  const refreshToken = generateRefreshToken({ userId: user._id });

  await authRepository.createRefreshToken(user._id, refreshToken);

  await updateLastLoginAt(user._id);

  return {
    user: {
      _id: user._id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      ...roleSpecificInfo,
    },
    tokens: {
      accessToken,
      refreshToken,
    },
  };
};

const refreshAccessToken = async (refreshToken) => {
  let payload;

  try {
    payload = verifyRefreshToken(refreshToken);
  } catch (error) {
    if (error?.name === "TokenExpiredError") {
      await authRepository.deleteRefreshToken(refreshToken);
    }

    throw new ApiError(401, AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN);
  }

  const existingRefreshToken =
    await authRepository.findRefreshToken(refreshToken);

  if (!existingRefreshToken) {
    throw new ApiError(401, AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN);
  }

  if (existingRefreshToken.userId.toString() !== payload.userId.toString()) {
    throw new ApiError(401, AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN);
  }

  const user = await userService.getByIdWithStatus(payload.userId);

  if (!user) {
    throw new ApiError(401, AUTH_MESSAGES.USER_NOT_FOUND);
  }

  if (user.status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(403, AUTH_MESSAGES.ACCOUNT_INACTIVE_OR_LOCKED);
  }

  const roleSpecificInfo = await getRoleSpecificInfo(user);

  const newPayload = {
    userId: user._id,
    role: user.role,
    ...roleSpecificInfo,
  };

  const newRefreshToken = generateRefreshToken({ userId: user._id });

  const rotatedRefreshToken = await authRepository.rotateRefreshToken(
    user._id,
    refreshToken,
    newRefreshToken,
  );

  if (!rotatedRefreshToken) {
    throw new ApiError(401, AUTH_MESSAGES.INVALID_OR_EXPIRED_REFRESH_TOKEN);
  }

  const newAccessToken = generateAccessToken(newPayload);

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

const logout = async (refreshToken) => {
  await authRepository.deleteRefreshToken(refreshToken);
};

const revokeRefreshTokenByUserId = (userId) => {
  return authRepository.deleteRefreshTokenByUserId(userId);
};

export default {
  createUser,
  changePassword,
  updateLastLoginAt,
  register,
  verifyRegisterOtp,
  requestPasswordResetOtp,
  resetPasswordWithOtp,
  login,
  refreshAccessToken,
  logout,
  revokeRefreshTokenByUserId,
};
