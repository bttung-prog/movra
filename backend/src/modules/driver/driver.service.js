import { DRIVER_MESSAGES, USER_MESSAGES } from "../../constants/messages.js";
import { ROLES } from "../../constants/user/roles.js";
import { USER_STATUSES } from "../../constants/user/userStatuses.js";

import { ApiError } from "../../utils/ApiError.js";
import { generateCode } from "../../utils/generateCode.js";

import userService from "../user/user.service.js";
import tripService from "../trip/trip.service.js";

import driverRepository from "./driver.repository.js";

const ensureLicenseIsValid = (licenseExpiryDate) => {
  const expiryDate = new Date(licenseExpiryDate);
  if (isNaN(expiryDate.getTime()) || expiryDate <= new Date()) {
    throw new ApiError(400, DRIVER_MESSAGES.EXPIRY_MUST_BE_FUTURE);
  }
};

const create = async (
  {
    userId,
    idCardNumber,
    dateOfBirth,
    gender,
    address,
    licenseNumber,
    licenseType,
    licenseExpiryDate,
    hiredDate,
  },
  session = null,
) => {
  const user = await userService.getById(userId, session);
  if (user.role !== ROLES.DRIVER) {
    throw new ApiError(400, USER_MESSAGES.DRIVER_ROLE_INVALID);
  }
  if (user.status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(400, USER_MESSAGES.DRIVER_USER_NOT_ACTIVE);
  }

  const conflictDriver = await driverRepository.checkIdentityConflict(
    {
      userId,
      idCardNumber,
      licenseNumber,
    },
    session,
  );

  if (conflictDriver) {
    if (conflictDriver.userId.toString() === userId.toString()) {
      throw new ApiError(409, DRIVER_MESSAGES.ALREADY_EXISTS);
    }

    if (conflictDriver.idCardNumber === idCardNumber) {
      throw new ApiError(409, DRIVER_MESSAGES.ID_CARD_EXISTS);
    }

    if (conflictDriver.licenseNumber === licenseNumber) {
      throw new ApiError(409, DRIVER_MESSAGES.LICENSE_EXISTS);
    }

    throw new ApiError(409, DRIVER_MESSAGES.IDENTITY_CONFLICT);
  }

  let driverCode;
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 5) {
    driverCode = generateCode("DR-");
    const existing = await driverRepository.findByCode(driverCode);
    if (!existing) {
      isUnique = true;
    }
    attempts++;
  }

  if (!isUnique) {
    throw new ApiError(500, DRIVER_MESSAGES.CODE_GEN_FAILED);
  }

  return driverRepository.create(
    {
      userId,
      driverCode,
      idCardNumber,
      dateOfBirth,
      gender,
      address,
      licenseNumber,
      licenseType,
      licenseExpiryDate,
      ...(hiredDate !== undefined ? { hiredDate } : {}),
    },
    session,
  );
};

const getAll = async ({ filter = {}, page = 1, limit = 10 }) => {
  const parsedPage = Math.max(1, parseInt(page, 10) || 1);
  const parsedLimit = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (parsedPage - 1) * parsedLimit;

  const [drivers, totalDrivers] = await Promise.all([
    driverRepository.findAll({ filter, skip, limit: parsedLimit }),
    driverRepository.countAll(filter),
  ]);

  return {
    data: drivers,
    pagination: {
      page: parsedPage,
      limit: parsedLimit,
      totalDrivers,
      totalPages: Math.ceil(totalDrivers / parsedLimit),
    },
  };
};

const getById = async (driverId, session = null) => {
  const driver = await driverRepository.findById(driverId, session);

  if (!driver) {
    throw new ApiError(404, DRIVER_MESSAGES.NOT_FOUND);
  }

  return driver;
};

const ensureNoActiveTrips = async (
  driverId,
  message = DRIVER_MESSAGES.CANNOT_DEACTIVATE_ACTIVE_TRIPS,
) => {
  if ((await tripService.countActiveByDriverId(driverId)) > 0) {
    throw new ApiError(400, message);
  }
};

const updateById = async (driverId, updateData, session = null) => {
  const existingDriver = await getById(driverId, session);
  const isDeactivating =
    updateData.status !== undefined &&
    updateData.status !== "active" &&
    existingDriver.status === "active";

  if (isDeactivating) {
    await ensureNoActiveTrips(
      driverId,
      DRIVER_MESSAGES.CANNOT_DEACTIVATE_ACTIVE_TRIPS,
    );
  }

  if (updateData.status === "active") {
    const userId = existingDriver.userId?._id || existingDriver.userId;
    const user = await userService.getById(userId, session);
    if (user.role !== ROLES.DRIVER || user.status !== USER_STATUSES.ACTIVE) {
      throw new ApiError(400, USER_MESSAGES.DRIVER_USER_NOT_ACTIVE);
    }
  }

  try {
    return await driverRepository.updateById(driverId, updateData, session);
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    if (error.keyPattern?.idCardNumber || error.keyValue?.idCardNumber) {
      throw new ApiError(409, DRIVER_MESSAGES.ID_CARD_EXISTS);
    }

    if (error.keyPattern?.licenseNumber || error.keyValue?.licenseNumber) {
      throw new ApiError(409, DRIVER_MESSAGES.LICENSE_EXISTS);
    }

    throw new ApiError(409, DRIVER_MESSAGES.IDENTITY_CONFLICT);
  }
};

const getByUserId = async (userId, session = null) => {
  if (!userId) {
    throw new ApiError(404, DRIVER_MESSAGES.NOT_FOUND);
  }

  const driver = await driverRepository.findByUserId(userId, session);

  if (!driver) {
    throw new ApiError(404, DRIVER_MESSAGES.NOT_FOUND);
  }

  return driver;
};

const getByCode = async (driverCode) => {
  const driver = await driverRepository.findByCode(driverCode);

  if (!driver) {
    throw new ApiError(404, DRIVER_MESSAGES.NOT_FOUND);
  }

  return driver;
};

const updateStatus = async (driverId, status, session = null) => {
  return updateById(driverId, { status }, session);
};

const renewLicense = async (driverId, newExpiryDate) => {
  await getById(driverId);

  return driverRepository.renewLicense(driverId, new Date(newExpiryDate));
};

const lockForTripSchedule = async (driverId, session = null) => {
  const result = await driverRepository.incrementTripScheduleVersion(
    driverId,
    session,
  );
  return result?.matchedCount === 1;
};

export default {
  create,
  getAll,
  getById,
  ensureLicenseIsValid,
  getByUserId,
  updateById,
  updateStatus,
  getByCode,
  renewLicense,
  lockForTripSchedule,
};
