import {
  FLEET_MANAGER_MESSAGES,
  USER_MESSAGES,
} from "../../constants/messages.js";
import { ROLES } from "../../constants/roles.js";
import { USER_STATUSES } from "../../constants/userStatuses.js";

import { ApiError } from "../../utils/ApiError.js";
import { generateCode } from "../../utils/generateCode.js";

import userService from "../user/user.service.js";

import fleetManagerRepository from "./fleetManager.repository.js";

const create = async ({ userId }, session = null) => {
  const user = await userService.getById(userId, session);
  if (user.role !== ROLES.FLEET_MANAGER) {
    throw new ApiError(400, USER_MESSAGES.FLEET_MANAGER_ROLE_INVALID);
  }
  if (user.status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(400, USER_MESSAGES.FLEET_MANAGER_USER_NOT_ACTIVE);
  }

  if (await fleetManagerRepository.findByUserId(userId, session)) {
    throw new ApiError(409, FLEET_MANAGER_MESSAGES.ALREADY_EXISTS);
  }

  let fleetManagerCode;
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 5) {
    fleetManagerCode = generateCode("FM-");
    if (!(await fleetManagerRepository.findByCode(fleetManagerCode))) {
      isUnique = true;
    }
    attempts++;
  }

  if (!isUnique) {
    throw new ApiError(500, FLEET_MANAGER_MESSAGES.CODE_GEN_FAILED);
  }

  try {
    return await fleetManagerRepository.create(
      { userId, fleetManagerCode },
      session,
    );
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    if (error.keyPattern?.userId || error.keyValue?.userId) {
      throw new ApiError(409, FLEET_MANAGER_MESSAGES.ALREADY_EXISTS);
    }
    if (
      error.keyPattern?.fleetManagerCode ||
      error.keyValue?.fleetManagerCode
    ) {
      throw new ApiError(409, FLEET_MANAGER_MESSAGES.CODE_ALREADY_EXISTS);
    }
    throw error;
  }
};

const getAll = async ({ filter = {}, page = 1, limit = 10 } = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  const [fleetManagers, total] = await Promise.all([
    fleetManagerRepository.findAll({ filter, skip, limit: limitNumber }),
    fleetManagerRepository.countAll(filter),
  ]);

  return {
    data: fleetManagers,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getById = async (fleetManagerId, session = null) => {
  const fleetManager = await fleetManagerRepository.findById(
    fleetManagerId,
    session,
  );
  if (!fleetManager) {
    throw new ApiError(404, FLEET_MANAGER_MESSAGES.NOT_FOUND);
  }

  return fleetManager;
};

const getByUserId = async (userId, session = null) => {
  const fleetManager = await fleetManagerRepository.findByUserId(
    userId,
    session,
  );
  if (!fleetManager) {
    throw new ApiError(404, FLEET_MANAGER_MESSAGES.NOT_FOUND);
  }

  return fleetManager;
};

const getByCode = async (fleetManagerCode) => {
  const fleetManager =
    await fleetManagerRepository.findByCode(fleetManagerCode);
  if (!fleetManager) {
    throw new ApiError(404, FLEET_MANAGER_MESSAGES.NOT_FOUND);
  }

  return fleetManager;
};

const getMyProfile = (userId) => getByUserId(userId);

const updateStatus = async (fleetManagerId, status, session = null) => {
  const fleetManager = await getById(fleetManagerId, session);
  if (status === "active") {
    const userId = fleetManager.userId?._id || fleetManager.userId;
    const user = await userService.getById(userId, session);
    if (
      user.role !== ROLES.FLEET_MANAGER ||
      user.status !== USER_STATUSES.ACTIVE
    ) {
      throw new ApiError(400, USER_MESSAGES.FLEET_MANAGER_USER_NOT_ACTIVE);
    }
  }

  const updatedFleetManager = await fleetManagerRepository.updateById(
    fleetManagerId,
    { status },
    session,
  );
  if (!updatedFleetManager) {
    throw new ApiError(404, FLEET_MANAGER_MESSAGES.NOT_FOUND);
  }

  return updatedFleetManager;
};

const deleteById = (fleetManagerId) => updateStatus(fleetManagerId, "inactive");

export default {
  create,
  getAll,
  getById,
  getByUserId,
  getByCode,
  getMyProfile,
  updateStatus,
  deleteById,
};
