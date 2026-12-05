import mongoose from "mongoose";

import {
  MAINTENANCE_STATUSES,
  MAINTENANCE_STATUS_TRANSITIONS,
} from "../../constants/maintenanceStatuses.js";
import { VEHICLE_STATUSES } from "../../constants/vehicleStatuses.js";
import { TRIP_STATUSES } from "../../constants/tripStatuses.js";
import { MAINTENANCE_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { getReferenceIdString } from "../../utils/actor.util.js";

import vehicleService from "../vehicle/vehicle.service.js";
import tripService from "../trip/trip.service.js";
import logger from "../../configs/logger.js";

import maintenanceNotificationService from "./maintenanceNotification.service.js";

import maintenanceScheduleService from "./maintenanceSchedule.service.js";
import maintenanceLogRepository from "./maintenanceLog.repository.js";

/**
 * Validates vehicle availability and transitions the vehicle into `MAINTENANCE` status when maintenance starts.
 *
 * @param {string} targetVehicleId - ID of the vehicle entering maintenance.
 * @param {Object} session - Active MongoDB transaction session.
 *
 * @returns {Promise<{ vehicle: Object, activeTrips: Array<Object> }>} Loaded vehicle and its active (non-running) trips for post-commit notification.
 *
 * @description
 * Business Logic:
 * - Loads the vehicle and rejects starting maintenance if its status is `RETIRED`.
 * - Fetches active trips for the vehicle within `session` and rejects if the vehicle is `IN_USE` or has any `IN_PROGRESS` trip.
 * - Transitions the vehicle status to `MAINTENANCE`.
 *
 * Side Effects:
 * - Updates the vehicle's `status` to `MAINTENANCE` in the database within `session`.
 *
 * @throws {ApiError} 400 - Vehicle is `RETIRED`, `IN_USE`, or assigned to an `IN_PROGRESS` trip.
 * @throws {ApiError} 404 - Vehicle not found.
 */
const handleMaintenanceInProgress = async (targetVehicleId, session) => {
  const vehicle = await vehicleService.getById(targetVehicleId);
  if (vehicle.status === VEHICLE_STATUSES.RETIRED) {
    throw new ApiError(400, MAINTENANCE_MESSAGES.VEHICLE_RETIRED);
  }

  const activeTrips = await tripService.findActiveByVehicleId(
    targetVehicleId,
    session,
  );
  const hasRunningTrip =
    vehicle.status === VEHICLE_STATUSES.IN_USE ||
    activeTrips.some((t) => t.status === TRIP_STATUSES.IN_PROGRESS);

  if (hasRunningTrip) {
    throw new ApiError(400, MAINTENANCE_MESSAGES.VEHICLE_IN_USE);
  }

  await vehicleService.changeStatus(
    targetVehicleId,
    VEHICLE_STATUSES.MAINTENANCE,
    session,
  );

  return { vehicle, activeTrips };
};

/**
 * Finalizes side effects when a maintenance log transitions to `COMPLETED` (schedule rollover, odometer update, and vehicle status sync).
 *
 * @param {Object} params - Completion handler parameters.
 * @param {string} params.targetVehicleId - ID of the maintained vehicle.
 * @param {string|null} [params.scheduleId] - Optional linked maintenance schedule ID to advance.
 * @param {Date} params.completeDate - Completion timestamp used to recalculate the next schedule due date.
 * @param {number} [params.odometerReading] - Odometer reading recorded at maintenance completion.
 * @param {Object} params.session - Active MongoDB transaction session.
 *
 * @returns {Promise<void>} Resolves once schedule, odometer, and vehicle status updates finish.
 *
 * @description
 * Business Logic:
 * - If `scheduleId` is linked, delegates schedule completion and next-cycle calculation to `maintenanceScheduleService.processMaintenanceComplete`.
 * - Updates the vehicle's `currentOdometer` only when `odometerReading` is provided and strictly greater than the recorded odometer.
 * - Re-synchronizes the vehicle's status from its latest maintenance log via `syncVehicleStatusFromLatestLog`.
 *
 * Side Effects:
 * - Updates the maintenance schedule (when `scheduleId` is present), vehicle odometer (when higher), and vehicle status in the database within `session`.
 *
 * @throws {ApiError} 404 - Linked schedule, vehicle, or latest maintenance log not found.
 */
const handleMaintenanceCompletion = async ({
  targetVehicleId,
  scheduleId,
  completeDate,
  odometerReading,
  session,
}) => {
  if (scheduleId) {
    await maintenanceScheduleService.processMaintenanceComplete(
      scheduleId,
      completeDate,
      odometerReading,
      session,
    );
  }

  const vehicle = await vehicleService.getById(targetVehicleId);
  if (odometerReading && odometerReading > (vehicle.currentOdometer || 0)) {
    await vehicleService.updateOdometer(
      targetVehicleId,
      odometerReading,
      session,
    );
  }

  await syncVehicleStatusFromLatestLog(targetVehicleId, session);
};

const validateStatusTransition = (currentStatus, nextStatus) => {
  if (!MAINTENANCE_STATUS_TRANSITIONS[currentStatus]?.includes(nextStatus)) {
    throw new ApiError(400, MAINTENANCE_MESSAGES.INVALID_LOG_STATUS_TRANSITION);
  }
};

/**
 * Synchronizes a vehicle's operational status based on its most recent maintenance log entry.
 *
 * @param {string} targetVehicleId - ID of the vehicle whose status should be synchronized.
 * @param {Object} session - Active MongoDB transaction session.
 *
 * @returns {Promise<void>} Resolves when the vehicle status is synchronized or skipped.
 *
 * @description
 * Business Logic:
 * - Retrieves the vehicle's latest maintenance log within `session`.
 * - Skips any status update if the vehicle is already `RETIRED`.
 * - Resolves `targetStatus` to `MAINTENANCE` if the latest log is `IN_PROGRESS`, or `AVAILABLE` otherwise, and updates the vehicle only when its current status differs.
 *
 * Side Effects:
 * - Conditionally updates the vehicle's `status` in the database within `session`.
 *
 * @throws {ApiError} 404 - Latest maintenance log or vehicle not found.
 */
const syncVehicleStatusFromLatestLog = async (targetVehicleId, session) => {
  const latestLog = await maintenanceLogRepository.findLatestByVehicle(
    targetVehicleId,
    session,
  );
  if (!latestLog) {
    throw new ApiError(404, MAINTENANCE_MESSAGES.LOG_NOT_FOUND);
  }

  const vehicle = await vehicleService.getById(targetVehicleId);
  if (vehicle.status === VEHICLE_STATUSES.RETIRED) return;

  const targetStatus =
    latestLog.status === MAINTENANCE_STATUSES.IN_PROGRESS
      ? VEHICLE_STATUSES.MAINTENANCE
      : VEHICLE_STATUSES.AVAILABLE;
  if (vehicle.status !== targetStatus) {
    await vehicleService.changeStatus(targetVehicleId, targetStatus, session);
  }
};

const handleMaintenanceCancellation = async (targetVehicleId, session) => {
  await syncVehicleStatusFromLatestLog(targetVehicleId, session);
};

/**
 * Creates a new `SCHEDULED` maintenance log linked to a vehicle and its maintenance schedule.
 *
 * @param {Object} payload - Maintenance log creation payload.
 * @param {string} payload.vehicleId - ID of the vehicle to schedule maintenance for.
 * @param {string} payload.scheduleId - ID of the maintenance schedule belonging to `vehicleId`.
 * @param {string} payload.type - Maintenance type.
 * @param {string} [payload.description] - Maintenance description/details.
 * @param {number} [payload.cost] - Estimated or recorded maintenance cost.
 * @param {number} [payload.odometerReading] - Odometer reading at log creation.
 * @param {Date|string} [payload.startDate] - Scheduled start date (defaults to current timestamp).
 * @param {Date|string} [payload.endDate] - Optional planned end date.
 * @param {Object|null} [user=null] - Authenticated actor used for vehicle and schedule access checks.
 *
 * @returns {Promise<Object>} Newly created maintenance log document in `SCHEDULED` status.
 *
 * @description
 * Business Logic:
 * - Loads the vehicle with actor access check and rejects if the vehicle is `RETIRED`.
 * - Queries active trips and rejects if the vehicle is `IN_USE` or currently on an `IN_PROGRESS` trip.
 * - Loads the maintenance schedule with actor access check and verifies `schedule.vehicleId` matches `vehicleId`.
 * - Defaults `startDate` to `new Date()` if omitted and initializes status as `SCHEDULED`.
 *
 * Side Effects:
 * - Inserts a new `maintenanceLog` document in the database.
 *
 * @throws {ApiError} 400 - Vehicle is `RETIRED`, vehicle is currently in use / on a running trip, or schedule does not belong to `vehicleId`.
 * @throws {ApiError} 403 - Actor lacks access to the vehicle or maintenance schedule.
 * @throws {ApiError} 404 - Vehicle or maintenance schedule not found.
 */
const create = async (
  {
    vehicleId,
    scheduleId,
    type,
    description,
    cost,
    odometerReading,
    startDate,
    endDate,
  },
  user = null,
) => {
  const vehicle = await vehicleService.getById(vehicleId, user);
  if (vehicle.status === VEHICLE_STATUSES.RETIRED) {
    throw new ApiError(400, MAINTENANCE_MESSAGES.VEHICLE_RETIRED);
  }

  const activeTrips = await tripService.findActiveByVehicleId(vehicleId);
  const hasRunningTrip =
    vehicle.status === VEHICLE_STATUSES.IN_USE ||
    activeTrips.some((t) => t.status === TRIP_STATUSES.IN_PROGRESS);

  if (hasRunningTrip) {
    throw new ApiError(400, MAINTENANCE_MESSAGES.VEHICLE_IN_USE);
  }

  const schedule = await maintenanceScheduleService.getById(
    scheduleId,
    true,
    user,
  );

  const scheduleVehicleId =
    schedule.vehicleId?._id?.toString() || schedule.vehicleId?.toString();
  if (scheduleVehicleId !== vehicleId.toString()) {
    throw new ApiError(
      400,
      MAINTENANCE_MESSAGES.SCHEDULE_NOT_BELONG_TO_VEHICLE,
    );
  }

  return maintenanceLogRepository.create({
    vehicleId,
    scheduleId,
    type,
    description,
    cost,
    odometerReading,
    startDate: startDate || new Date(),
    endDate,
    status: MAINTENANCE_STATUSES.SCHEDULED,
  });
};

const getAll = async ({ filter = {}, page = 1, limit = 10 }) => {
  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    maintenanceLogRepository.findAll({ filter, skip, limit }),
    maintenanceLogRepository.countAll(filter),
  ]);

  return {
    data: logs,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getById = async (logId, user = null) => {
  const log = await maintenanceLogRepository.findById(logId);

  if (!log) {
    throw new ApiError(404, MAINTENANCE_MESSAGES.LOG_NOT_FOUND);
  }

  const vehicleId = log.vehicleId?._id || log.vehicleId;
  await vehicleService.getById(vehicleId, user);

  return log;
};

const getTotalCost = async ({ startDate, endDate }) => {
  const result = await maintenanceLogRepository.totalCost(
    new Date(startDate),
    new Date(endDate),
    null,
  );

  return { totalCost: result[0]?.totalCost || 0 };
};

const getTotalCostByVehicle = async ({
  vehicleId,
  startDate,
  endDate,
  user = null,
}) => {
  await vehicleService.getById(vehicleId, user);

  const result = await maintenanceLogRepository.totalCostByVehicle(
    new mongoose.Types.ObjectId(String(vehicleId)),
    new Date(startDate),
    new Date(endDate),
  );

  return { vehicleId, totalCost: result[0]?.totalCost || 0 };
};

/**
 * Dispatches post-commit maintenance lifecycle notifications based on the newly recorded event status.
 *
 * @param {Object} params - Notification dispatch parameters.
 * @param {string} params.status - New maintenance log status (`IN_PROGRESS`, `COMPLETED`, `CANCELLED`, etc.).
 * @param {string} params.targetVehicleId - ID of the vehicle affected by the maintenance event.
 * @param {Object} params.newLog - Newly committed maintenance log document.
 * @param {{ vehicle: Object, activeTrips: Array<Object> }|null} [params.inProgressContext] - Preloaded vehicle and active trips captured when transitioning to `IN_PROGRESS`.
 * @param {Object|null} [params.user] - Authenticated actor who triggered the transition.
 *
 * @returns {Promise<void>} Resolves after notifications are sent (or logged on failure).
 *
 * @description
 * Business Logic:
 * - Routes `IN_PROGRESS` to `notifyMaintenanceStarted` (reusing `inProgressContext` when available), `COMPLETED` to `notifyMaintenanceCompleted`, and `CANCELLED` to `notifyMaintenanceExited`.
 * - Ignores statuses outside `IN_PROGRESS`, `COMPLETED`, and `CANCELLED`.
 * - Catches and logs all notification errors so notification failures never fail an already-committed maintenance event.
 *
 * Side Effects:
 * - Sends maintenance notifications via `maintenanceNotificationService` and logs failures via `logger.error`.
 */
const notifyCommittedMaintenanceEvent = async ({
  status,
  targetVehicleId,
  newLog,
  inProgressContext,
  user,
}) => {
  try {
    if (status === MAINTENANCE_STATUSES.IN_PROGRESS) {
      const context = inProgressContext || {
        vehicle: await vehicleService.getById(targetVehicleId),
        activeTrips: [],
      };
      await maintenanceNotificationService.notifyMaintenanceStarted({
        vehicle: context.vehicle,
        activeTrips: context.activeTrips,
        actor: user,
      });
      return;
    }

    if (
      status !== MAINTENANCE_STATUSES.COMPLETED &&
      status !== MAINTENANCE_STATUSES.CANCELLED
    ) {
      return;
    }

    const vehicle = await vehicleService.getById(targetVehicleId);
    if (status === MAINTENANCE_STATUSES.COMPLETED) {
      await maintenanceNotificationService.notifyMaintenanceCompleted({
        vehicle,
        log: newLog,
        actor: user,
      });
    } else {
      await maintenanceNotificationService.notifyMaintenanceExited({
        vehicle,
        log: newLog,
        actor: user,
      });
    }
  } catch (error) {
    logger.error(`[MAINTENANCE_NOTIFICATION] ${error.message}`, {
      stack: error.stack,
    });
  }
};

/**
 * Appends a new maintenance lifecycle event log for an existing log, updating vehicle/schedule state atomically.
 *
 * @param {string} logId - ID of the current latest maintenance log to transition from.
 * @param {Object} eventData - Event transition payload.
 * @param {string} eventData.status - Target maintenance status (`IN_PROGRESS`, `COMPLETED`, `CANCELLED`, etc.).
 * @param {number} [eventData.cost] - Optional updated cost (falls back to previous log's cost).
 * @param {number} [eventData.odometerReading] - Optional updated odometer reading (falls back to previous log's reading).
 * @param {Object|null} [user=null] - Authenticated actor performing the transition.
 *
 * @returns {Promise<Object>} Newly appended maintenance log document representing the transitioned state.
 *
 * @description
 * Business Logic:
 * - Loads `logId` (verifying vehicle access via `getById`) and validates the `log.status -> status` transition against `MAINTENANCE_STATUS_TRANSITIONS`.
 * - Inside a MongoDB transaction, verifies `logId` is still the vehicle's latest maintenance log to prevent branching/stale transitions.
 * - Constructs an append-only successor log linked via `previousLogId`, inheriting log metadata and setting `endDate: new Date()` when `status` is `COMPLETED`.
 * - Executes transition-specific hooks inside the transaction: `handleMaintenanceInProgress` (when entering `IN_PROGRESS`), `handleMaintenanceCompletion` (on `COMPLETED`), and `handleMaintenanceCancellation` (on `CANCELLED`).
 * - Maps MongoDB duplicate-key errors (`code === 11000`, e.g., concurrent successor on `previousLogId`) to `409`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction that inserts a new `maintenanceLog` document and updates the vehicle's status/odometer and linked maintenance schedule according to the target status.
 * - After commit, dispatches maintenance notifications via `notifyCommittedMaintenanceEvent`.
 *
 * @throws {ApiError} 400 - Invalid status transition, or vehicle is `RETIRED`/`IN_USE`/on an `IN_PROGRESS` trip when entering `IN_PROGRESS`.
 * @throws {ApiError} 403 - Actor lacks access to the vehicle.
 * @throws {ApiError} 404 - Maintenance log, vehicle, or linked schedule not found.
 * @throws {ApiError} 409 - Log is no longer the latest log for the vehicle or a concurrent transition already appended a successor.
 */
const createEvent = async (logId, eventData, user = null) => {
  const { status, cost, odometerReading } = eventData;
  const log = await getById(logId, user);
  const targetVehicleId = log.vehicleId?._id || log.vehicleId;

  validateStatusTransition(log.status, status);

  const session = await mongoose.startSession();
  session.startTransaction();

  let inProgressContext = null;

  try {
    const latestLog = await maintenanceLogRepository.findLatestByVehicle(
      targetVehicleId,
      session,
    );
    if (!latestLog || latestLog._id.toString() !== log._id.toString()) {
      throw new ApiError(409, MAINTENANCE_MESSAGES.LOG_STATUS_CHANGED);
    }

    const payload = {
      vehicleId: targetVehicleId,
      scheduleId: log.scheduleId,
      previousLogId: log._id,
      type: log.type,
      description: log.description,
      cost: cost ?? log.cost,
      startDate: log.startDate,
      endDate:
        status === MAINTENANCE_STATUSES.COMPLETED ? new Date() : log.endDate,
      odometerReading: odometerReading ?? log.odometerReading,
      status,
    };

    if (
      status === MAINTENANCE_STATUSES.IN_PROGRESS &&
      log.status !== MAINTENANCE_STATUSES.IN_PROGRESS
    ) {
      inProgressContext = await handleMaintenanceInProgress(
        targetVehicleId,
        session,
      );
    }

    const newLog = await maintenanceLogRepository.create(payload, session);

    if (status === MAINTENANCE_STATUSES.COMPLETED) {
      await handleMaintenanceCompletion({
        targetVehicleId,
        scheduleId: log.scheduleId,
        completeDate: newLog.endDate,
        odometerReading: newLog.odometerReading,
        session,
      });
    }

    if (status === MAINTENANCE_STATUSES.CANCELLED) {
      await handleMaintenanceCancellation(targetVehicleId, session);
    }

    await session.commitTransaction();
    await notifyCommittedMaintenanceEvent({
      status,
      targetVehicleId,
      newLog,
      inProgressContext,
      user,
    });
    return newLog;
  } catch (error) {
    await session.abortTransaction();
    if (error.code === 11000) {
      throw new ApiError(409, MAINTENANCE_MESSAGES.LOG_STATUS_CHANGED);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

export default {
  create,
  getAll,
  getById,
  getTotalCost,
  getTotalCostByVehicle,
  createEvent,
};
