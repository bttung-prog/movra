import { ROLES } from "../../constants/user/roles.js";
import { USER_STATUSES } from "../../constants/user/userStatuses.js";
import { ADMIN_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { hashPassword } from "../../utils/password.js";

import authService from "../auth/auth.service.js";
import userService from "../user/user.service.js";
import accountNotificationService from "../user/accountNotification.service.js";

const createUser = async (data) => {
  return authService.createUser(data);
};

const getAllUsers = async ({ filter = {}, page, limit }) => {
  return userService.getAll({ filter, page, limit });
};

const getUserById = async (userId) => {
  return userService.getById(userId);
};

const searchUsers = async (
  keyword,
  { filter = {}, page = 1, limit = 10 } = {},
) => {
  return userService.searchPaginated(keyword, { filter, page, limit });
};

// updateData: {email, phone, fullName}
const updateUser = async (userId, updateData) => {
  return userService.updateById(userId, updateData);
};

const changeRoleUser = async (targetUserId, roleData = {}, currentAdminId) => {
  const { role, ...payload } = roleData;

  // Check if the current admin is trying to demote themselves
  if (
    currentAdminId &&
    targetUserId.toString() === currentAdminId.toString() &&
    role !== ROLES.ADMIN
  ) {
    throw new ApiError(400, ADMIN_MESSAGES.CANNOT_DEMOTE_SELF);
  }

  const existingUser = await userService.getById(targetUserId);
  const updatedUser = await userService.updateRole(targetUserId, role, payload);

  const nextRole = updatedUser?.role || role;
  if (existingUser.role !== nextRole) {
    await authService.revokeRefreshTokenByUserId(targetUserId);
    await accountNotificationService.notifyRoleChanged({
      user: updatedUser,
      userId: targetUserId,
      previousRole: existingUser.role,
      role: nextRole,
    });
  }

  return updatedUser;
};

const changeStatusUser = async (targetUserId, status, currentAdminId) => {
  // Check if the current admin is trying to deactivate themselves
  if (
    currentAdminId &&
    targetUserId.toString() === currentAdminId.toString() &&
    status !== USER_STATUSES.ACTIVE
  ) {
    throw new ApiError(400, ADMIN_MESSAGES.CANNOT_DEACTIVATE_SELF);
  }

  const updatedUser = await userService.updateStatus(targetUserId, status);
  const nextStatus = updatedUser?.status || status;

  if (nextStatus !== USER_STATUSES.ACTIVE) {
    await authService.revokeRefreshTokenByUserId(targetUserId);
  }

  return updatedUser;
};

const resetPassword = async (userId, newPassword) => {
  await userService.getById(userId);

  const passwordHash = await hashPassword(newPassword);
  const updatedUser = await userService.updatePasswordHash(
    userId,
    passwordHash,
  );

  await authService.revokeRefreshTokenByUserId(userId);
  return updatedUser;
};

export default {
  createUser,
  getAllUsers,
  getUserById,
  searchUsers,
  updateUser,
  changeRoleUser,
  changeStatusUser,
  resetPassword,
};
