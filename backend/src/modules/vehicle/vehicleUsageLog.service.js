import mongoose from "mongoose";

import { VEHICLE_MESSAGES } from "../../constants/messages.js";
import { VEHICLE_STATUSES } from "../../constants/vehicle/vehicleStatuses.js";

import { ApiError } from "../../utils/ApiError.js";

import driverService from "../driver/driver.service.js";
import tripService from "../trip/trip.service.js";
import vehicleService from "./vehicle.service.js";

import vehicleRepository from "./vehicle.repository.js";
import vehicleUsageLogRepository from "./vehicleUsageLog.repository.js";

/**
 * Opens a new vehicle usage log for a trip and transitions the vehicle to `IN_USE` status.
 *
 * @param {Object} payload - Usage log creation payload.
 * @param {string} payload.vehicleId - ID of the vehicle being checked out.
 * @param {string} payload.driverId - ID of the driver operating the vehicle.
 * @param {string} payload.tripId - ID of the trip associated with this usage log.
 * @param {number} payload.startOdo - Starting odometer reading (must be `>= vehicle.currentOdometer`).
 * @param {Date|string} [payload.startTime=new Date()] - Usage start timestamp.
 * @param {string} [payload.notes=""] - Optional usage notes.
 * @param {Object|null} [payload.session=null] - Optional external MongoDB session; starts an internal transaction when null.
 * @param {Object|null} [user=null] - Authenticated actor used for trip access validation.
 *
 * @returns {Promise<Object>} Newly created open `vehicleUsageLog` document.
 *
 * @description
 * Business Logic:
 * - Loads `vehicle`, `driver`, and `trip` (with access check) in parallel.
 * - Verifies `vehicleId` and `driverId` match the trip's assigned vehicle and driver.
 * - Rejects if the vehicle is `IN_USE`, `MAINTENANCE`, or `RETIRED`, or if `startOdo < vehicle.currentOdometer`.
 * - Inside a MongoDB transaction (internal or external), re-checks that no open usage log exists for `vehicleId`, creates the usage log, and sets `vehicle.status` to `IN_USE`.
 *
 * Side Effects:
 * - Inserts a `vehicleUsageLog` document and updates `vehicle.status` to `IN_USE` in the database within the transaction.
 *
 * @throws {ApiError} 400 - Vehicle/driver mismatches the trip, vehicle is `IN_USE`/`MAINTENANCE`/`RETIRED`, an open usage log already exists for the vehicle, or `startOdo` is less than `vehicle.currentOdometer`.
 * @throws {ApiError} 403 - Actor lacks access to the trip.
 * @throws {ApiError} 404 - Vehicle, driver, or trip not found.
 */
const create = async (
  {
    vehicleId,
    driverId,
    tripId,
    startOdo,
    startTime = new Date(),
    notes = "",
    session: externalSession = null,
  },
  user = null,
) => {
  const start = new Date(startTime);

  const [vehicle, , trip] = await Promise.all([
    vehicleService.getById(vehicleId),
    driverService.getById(driverId),
    tripService.getById(tripId, false, user),
  ]);

  const tripVehicleId =
    trip.vehicleId?._id?.toString() || trip.vehicleId?.toString();
  const tripDriverId =
    trip.driverId?._id?.toString() || trip.driverId?.toString();

  if (tripVehicleId !== vehicleId.toString()) {
    throw new ApiError(400, VEHICLE_MESSAGES.VEHICLE_NOT_MATCH_TRIP);
  }

  if (tripDriverId !== driverId.toString()) {
    throw new ApiError(400, VEHICLE_MESSAGES.DRIVER_NOT_MATCH_TRIP);
  }

  if (vehicle.status === VEHICLE_STATUSES.IN_USE) {
    throw new ApiError(400, VEHICLE_MESSAGES.VEHICLE_IN_USE);
  }

  if (
    vehicle.status === VEHICLE_STATUSES.MAINTENANCE ||
    vehicle.status === VEHICLE_STATUSES.RETIRED
  ) {
    throw new ApiError(
      400,
      VEHICLE_MESSAGES.VEHICLE_STATUS_INVALID(vehicle.status),
    );
  }

  if (startOdo < (vehicle.currentOdometer || 0)) {
    throw new ApiError(
      400,
      VEHICLE_MESSAGES.START_ODO_LESS_THAN_CURRENT(
        startOdo,
        vehicle.currentOdometer,
      ),
    );
  }

  const ownsSession = !externalSession;
  const session = externalSession || (await mongoose.startSession());
  if (ownsSession) {
    session.startTransaction();
  }

  try {
    if (
      (await vehicleUsageLogRepository.countOpenByVehicleId(
        vehicleId,
        session,
      )) > 0
    ) {
      throw new ApiError(400, VEHICLE_MESSAGES.VEHICLE_IN_USE);
    }

    const newLog = await vehicleUsageLogRepository.create(
      {
        vehicleId,
        driverId,
        tripId,
        startOdo,
        startTime: start,
        notes,
      },
      session,
    );

    await vehicleRepository.updateById(
      vehicleId,
      { status: VEHICLE_STATUSES.IN_USE },
      session,
    );

    if (ownsSession) {
      await session.commitTransaction();
    }

    return newLog;
  } catch (error) {
    if (ownsSession) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    if (ownsSession) {
      session.endSession();
    }
  }
};

const getAll = async ({
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  const queryFilter = { deletedAt: null, ...filter };

  const [logs, total] = await Promise.all([
    vehicleUsageLogRepository.find({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    vehicleUsageLogRepository.count(queryFilter),
  ]);

  return {
    data: logs,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getById = async (logId, user = null) => {
  const log = await vehicleUsageLogRepository.findById(logId);

  if (!log || log.deletedAt !== null) {
    throw new ApiError(404, VEHICLE_MESSAGES.LOG_NOT_FOUND);
  }

  const vehicleId = log.vehicleId?._id || log.vehicleId;
  if (vehicleId && user) {
    await vehicleService.getById(vehicleId, user);
  }

  return log;
};

const getByVehicleId = async ({
  vehicleId,
  filter = {},
  page = 1,
  limit = 20,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  await vehicleService.getById(vehicleId, user);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;

  const queryFilter = { deletedAt: null, ...filter };

  const [logs, total] = await Promise.all([
    vehicleUsageLogRepository.findByVehicleId(vehicleId, {
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    vehicleUsageLogRepository.countByVehicleId(vehicleId, queryFilter),
  ]);

  return {
    data: logs,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getByDriverId = async ({
  driverId,
  filter = {},
  page = 1,
  limit = 20,
  sort = { createdAt: -1 },
} = {}) => {
  await driverService.getById(driverId);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;

  const queryFilter = { deletedAt: null, ...filter };

  const [logs, total] = await Promise.all([
    vehicleUsageLogRepository.findByDriverId(driverId, {
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    vehicleUsageLogRepository.countByDriverId(driverId, queryFilter),
  ]);

  return {
    data: logs,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getByTripId = async ({ tripId, user = null }) => {
  await tripService.getById(tripId, false, user);

  return vehicleUsageLogRepository.findByTripId(tripId, { deletedAt: null });
};

const getStatsByVehicleId = async ({
  vehicleId,
  startDate,
  endDate,
  user = null,
}) => {
  await vehicleService.getById(vehicleId, user);

  const matchFilter = {
    deletedAt: null,
  };

  if (startDate || endDate) {
    matchFilter.startTime = {};
    if (startDate) {
      matchFilter.startTime.$gte = new Date(startDate);
    }

    if (endDate) {
      matchFilter.startTime.$lte = new Date(endDate);
    }
  }

  return vehicleUsageLogRepository.aggregateStats(vehicleId, matchFilter);
};

/**
 * Updates a vehicle usage log while validating odometer/time bounds, trip-resource consistency, and advancing the vehicle's odometer.
 *
 * @param {string} logId - ID of the usage log to update.
 * @param {Object} updateData - Partial usage log fields (`startOdo`, `endOdo`, `startTime`, `endTime`, `vehicleId`, `driverId`, `tripId`, `fuelConsumed`, `notes`, etc.).
 * @param {Object|null} [externalSession=null] - Optional external MongoDB session; starts an internal transaction when null.
 * @param {Object|null} [user=null] - Authenticated actor used for vehicle and trip access validation.
 *
 * @returns {Promise<Object>} Updated `vehicleUsageLog` document.
 *
 * @description
 * Business Logic:
 * - Loads the non-deleted usage log (checking vehicle access via `getById`).
 * - Validates merged odometer and timestamp bounds (`endOdo >= startOdo`, `startTime <= endTime`).
 * - Validates merged `vehicleId`, `driverId`, and `tripId` exist and ensures the vehicle and driver match the target trip's assignments.
 * - Inside a MongoDB transaction (internal or external), persists `updateData` and, when `endOdo` is provided, monotonically raises `vehicle.currentOdometer` using `$max`.
 *
 * Side Effects:
 * - Updates the `vehicleUsageLog` document and (when `endOdo` is non-null) raises `vehicle.currentOdometer` in the database within the transaction.
 *
 * @throws {ApiError} 400 - `endOdo < startOdo`, `startTime > endTime`, or vehicle/driver does not match the trip.
 * @throws {ApiError} 403 - Actor lacks access to the vehicle or trip.
 * @throws {ApiError} 404 - Usage log, vehicle, driver, or trip not found.
 */
const updateById = async (
  logId,
  updateData,
  externalSession = null,
  user = null,
) => {
  const existingLog = await getById(logId, user);

  const startOdo =
    updateData.startOdo !== undefined
      ? updateData.startOdo
      : existingLog.startOdo;
  const endOdo =
    updateData.endOdo !== undefined ? updateData.endOdo : existingLog.endOdo;

  if (
    endOdo !== undefined &&
    endOdo !== null &&
    startOdo !== undefined &&
    startOdo !== null &&
    endOdo < startOdo
  ) {
    throw new ApiError(
      400,
      VEHICLE_MESSAGES.END_ODO_LESS_THAN_START(endOdo, startOdo),
    );
  }

  const startTime = updateData.startTime
    ? new Date(updateData.startTime)
    : existingLog.startTime
      ? new Date(existingLog.startTime)
      : null;
  const endTime = updateData.endTime
    ? new Date(updateData.endTime)
    : existingLog.endTime
      ? new Date(existingLog.endTime)
      : null;

  if (startTime && endTime && startTime > endTime) {
    throw new ApiError(400, VEHICLE_MESSAGES.START_TIME_MUST_BEFORE_END);
  }

  const targetVehicleId =
    updateData.vehicleId || existingLog.vehicleId?._id || existingLog.vehicleId;
  const targetDriverId =
    updateData.driverId || existingLog.driverId?._id || existingLog.driverId;
  const targetTripId =
    updateData.tripId || existingLog.tripId?._id || existingLog.tripId;

  await vehicleService.getById(targetVehicleId);
  const [, trip] = await Promise.all([
    driverService.getById(targetDriverId),
    tripService.getById(targetTripId, false, user),
  ]);

  const tripVehicleId = trip.vehicleId?._id || trip.vehicleId;
  const tripDriverId = trip.driverId?._id || trip.driverId;
  if (tripVehicleId?.toString() !== targetVehicleId.toString()) {
    throw new ApiError(400, VEHICLE_MESSAGES.VEHICLE_NOT_MATCH_TRIP);
  }
  if (tripDriverId?.toString() !== targetDriverId.toString()) {
    throw new ApiError(400, VEHICLE_MESSAGES.DRIVER_NOT_MATCH_TRIP);
  }

  const ownsSession = !externalSession;
  const session = externalSession || (await mongoose.startSession());
  if (ownsSession) {
    session.startTransaction();
  }

  try {
    const updatedLog = await vehicleUsageLogRepository.updateById(
      logId,
      updateData,
      session,
    );

    if (updateData.endOdo !== undefined && updateData.endOdo !== null) {
      await vehicleRepository.updateById(
        targetVehicleId,
        { $max: { currentOdometer: updateData.endOdo } },
        session,
      );
    }

    if (ownsSession) {
      await session.commitTransaction();
    }

    return updatedLog;
  } catch (error) {
    if (ownsSession) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    if (ownsSession) {
      session.endSession();
    }
  }
};

/**
 * Closes an open vehicle usage log with ending odometer/fuel readings, advances the vehicle's odometer, and releases the vehicle to `AVAILABLE`.
 *
 * @param {Object} payload - Check-out payload.
 * @param {string} payload.logId - ID of the open usage log to close.
 * @param {number} payload.endOdo - Ending odometer reading (must be `>= startOdo`).
 * @param {Date|string} [payload.endTime=new Date()] - Ending timestamp (must be `>= startTime`).
 * @param {number} [payload.fuelConsumed=0] - Fuel consumed during usage.
 * @param {string} [payload.notes] - Optional notes replacing existing notes when provided.
 * @param {Object|null} [payload.user=null] - Authenticated actor used for vehicle access validation.
 *
 * @returns {Promise<Object>} Updated closed `vehicleUsageLog` document.
 *
 * @description
 * Business Logic:
 * - Loads the usage log via `getById` and rejects if it has already been checked out (`endOdo != null`).
 * - Validates chronological order (`startTime <= endTime`) and monotonic odometer (`endOdo >= startOdo`).
 * - Inside a MongoDB transaction, closes the usage log, raises `vehicle.currentOdometer` via `$max`, and sets `vehicle.status` to `AVAILABLE` unless the vehicle is currently `MAINTENANCE` or `RETIRED`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the `vehicleUsageLog`, updating `vehicle.currentOdometer` (`$max`), and conditionally updating `vehicle.status` to `AVAILABLE`.
 *
 * @throws {ApiError} 400 - Usage log is already checked out, `endTime` is before `startTime`, or `endOdo < startOdo`.
 * @throws {ApiError} 403 - Actor lacks access to the vehicle.
 * @throws {ApiError} 404 - Usage log or vehicle not found.
 */
const checkOut = async ({
  logId,
  endOdo,
  endTime = new Date(),
  fuelConsumed = 0,
  notes,
  user = null,
}) => {
  const existingLog = await getById(logId, user);

  if (existingLog.endOdo !== undefined && existingLog.endOdo !== null) {
    throw new ApiError(400, VEHICLE_MESSAGES.LOG_ALREADY_CHECKED_OUT);
  }

  const end = new Date(endTime);
  const start = new Date(existingLog.startTime);

  if (start > end) {
    throw new ApiError(400, VEHICLE_MESSAGES.END_TIME_MUST_AFTER_START);
  }

  if (endOdo < existingLog.startOdo) {
    throw new ApiError(
      400,
      VEHICLE_MESSAGES.END_ODO_LESS_THAN_START(endOdo, existingLog.startOdo),
    );
  }

  const targetVehicleId = existingLog.vehicleId?._id || existingLog.vehicleId;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const updatePayload = {
      endOdo,
      endTime: end,
      fuelConsumed,
    };

    if (notes !== undefined) {
      updatePayload.notes = notes;
    }

    const updatedLog = await vehicleUsageLogRepository.updateById(
      logId,
      updatePayload,
      session,
    );

    await vehicleRepository.updateById(
      targetVehicleId,
      { $max: { currentOdometer: endOdo } },
      session,
    );

    const currentVehicle = await vehicleService.getById(targetVehicleId);
    if (
      currentVehicle.status !== VEHICLE_STATUSES.MAINTENANCE &&
      currentVehicle.status !== VEHICLE_STATUSES.RETIRED
    ) {
      await vehicleRepository.updateById(
        targetVehicleId,
        { status: VEHICLE_STATUSES.AVAILABLE },
        session,
      );
    }

    await session.commitTransaction();

    return updatedLog;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

const deleteById = async (logId, user = null) => {
  // getById throws 404 when the log does not exist or is already soft-deleted
  await getById(logId, user);

  return vehicleUsageLogRepository.deleteById(logId);
};

const restoreById = async (logId, user = null) => {
  const log = await vehicleUsageLogRepository.findById(logId);

  if (!log) {
    throw new ApiError(404, VEHICLE_MESSAGES.LOG_NOT_FOUND);
  }

  const vehicleId = log.vehicleId?._id || log.vehicleId;
  if (vehicleId && user) {
    await vehicleService.getById(vehicleId, user);
  }

  if (!log.deletedAt) {
    throw new ApiError(400, VEHICLE_MESSAGES.LOG_NOT_DELETED);
  }

  return vehicleUsageLogRepository.restoreById(logId);
};

export default {
  create,
  getAll,
  getById,
  getByVehicleId,
  getByDriverId,
  getByTripId,
  getStatsByVehicleId,
  updateById,
  checkOut,
  deleteById,
  restoreById,
};
