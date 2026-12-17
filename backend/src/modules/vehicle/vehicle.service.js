import mongoose from "mongoose";

import { VEHICLE_MESSAGES } from "../../constants/messages.js";
import { VEHICLE_STATUSES } from "../../constants/vehicle/vehicleStatuses.js";

import { ApiError } from "../../utils/ApiError.js";

import vehicleTypeService from "./vehicleType.service.js";

import vehicleUsageLogRepository from "./vehicleUsageLog.repository.js";
import vehicleRepository from "./vehicle.repository.js";

const create = async ({
  plateNumber,
  vehicleTypeId,
  brand,
  model,
  yearManufactured,
  capacityWeight,
  capacityVolume,
  registrationExpiryDate,
  insuranceExpiryDate,
}) => {
  const [existingVehicle] = await Promise.all([
    vehicleRepository.findByPlateNumber(plateNumber),
    vehicleTypeService.getById(vehicleTypeId),
  ]);

  if (existingVehicle) {
    throw new ApiError(409, VEHICLE_MESSAGES.PLATE_EXISTS);
  }

  return vehicleRepository.create({
    plateNumber,
    vehicleTypeId,
    brand,
    model,
    yearManufactured,
    capacityWeight,
    capacityVolume,
    registrationExpiryDate,
    insuranceExpiryDate,
  });
};

const getAll = async ({ filter = {}, page = 1, limit = 10 }) => {
  const skip = (page - 1) * limit;

  const [vehicles, total] = await Promise.all([
    vehicleRepository.findAll({ filter, skip, limit }),
    vehicleRepository.countAll(filter),
  ]);

  return {
    data: vehicles,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getById = async (vehicleId) => {
  const existingVehicle = await vehicleRepository.findById(vehicleId);

  if (!existingVehicle) {
    throw new ApiError(404, VEHICLE_MESSAGES.NOT_FOUND);
  }

  return existingVehicle;
};

const getByPlateNumber = async (plateNumber) => {
  const existingVehicle =
    await vehicleRepository.findByPlateNumber(plateNumber);

  if (!existingVehicle) {
    throw new ApiError(404, VEHICLE_MESSAGES.NOT_FOUND);
  }

  return existingVehicle;
};

const getExpiredRegistration = async ({ page = 1, limit = 10 }) => {
  const skip = (page - 1) * limit;
  const now = new Date();

  const [vehicles, total] = await Promise.all([
    vehicleRepository.findExpiredRegistration({ date: now, skip, limit }),
    vehicleRepository.countExpiredRegistration({ date: now }),
  ]);

  return {
    data: vehicles,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getExpiredInsurance = async ({ page = 1, limit = 10 }) => {
  const skip = (page - 1) * limit;
  const now = new Date();

  const [vehicles, total] = await Promise.all([
    vehicleRepository.findExpiredInsurance({ date: now, skip, limit }),
    vehicleRepository.countExpiredInsurance({ date: now }),
  ]);

  return {
    data: vehicles,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const updateById = async (vehicleId, updateData, session = null) => {
  await getById(vehicleId);

  if (updateData.vehicleTypeId) {
    await vehicleTypeService.getById(updateData.vehicleTypeId);
  }

  return vehicleRepository.updateById(vehicleId, updateData, session);
};

const changeStatus = async (vehicleId, status, session = null, user = null) => {
  if (status !== VEHICLE_STATUSES.AVAILABLE) {
    await getById(vehicleId, user);
    return vehicleRepository.updateById(vehicleId, { status }, session);
  }

  const ownsSession = !session;
  const activeSession = session || (await mongoose.startSession());
  if (ownsSession) {
    activeSession.startTransaction();
  }

  try {
    await getById(vehicleId, user);
    if (
      (await vehicleUsageLogRepository.countOpenByVehicleId(
        vehicleId,
        activeSession,
      )) > 0
    ) {
      throw new ApiError(400, VEHICLE_MESSAGES.VEHICLE_IN_USE);
    }

    const updatedVehicle = await vehicleRepository.updateById(
      vehicleId,
      { status },
      activeSession,
    );

    if (ownsSession) {
      await activeSession.commitTransaction();
    }
    return updatedVehicle;
  } catch (error) {
    if (ownsSession) {
      await activeSession.abortTransaction();
    }
    throw error;
  } finally {
    if (ownsSession) {
      activeSession.endSession();
    }
  }
};

const getStatsByStatus = async ({ filter = {} } = {}) => {
  return vehicleRepository.countByStatus(filter);
};

const updateOdometer = async (vehicleId, newOdo, session = null) => {
  const existingVehicle = await getById(vehicleId);

  if (newOdo < (existingVehicle.currentOdometer || 0)) {
    throw new ApiError(400, VEHICLE_MESSAGES.ODO_LESS_THAN_CURRENT);
  }

  return vehicleRepository.updateById(
    vehicleId,
    { currentOdometer: newOdo },
    session,
  );
};

const renewRegistration = async (vehicleId, newExpiryDate) => {
  await getById(vehicleId);

  return vehicleRepository.updateById(vehicleId, {
    registrationExpiryDate: newExpiryDate,
  });
};

const renewInsurance = async (vehicleId, newExpiryDate) => {
  await getById(vehicleId);

  return vehicleRepository.updateById(vehicleId, {
    insuranceExpiryDate: newExpiryDate,
  });
};

const lockForTripSchedule = async (vehicleId, session = null) => {
  const result = await vehicleRepository.incrementTripScheduleVersion(
    vehicleId,
    session,
  );
  return result?.matchedCount === 1;
};

export default {
  // Vehicle Core
  create,
  getAll,
  getById,
  getByPlateNumber,
  getExpiredRegistration,
  getExpiredInsurance,
  updateById,
  changeStatus,
  getStatsByStatus,
  updateOdometer,
  renewRegistration,
  renewInsurance,
  lockForTripSchedule,
};
