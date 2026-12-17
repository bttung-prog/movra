import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import {
  TRIP_STATUSES,
  TRACKING_STATUSES,
  TRIP_TRACKING_TRANSITIONS,
} from "../../constants/trip/tripStatuses.js";
import { VEHICLE_STATUSES } from "../../constants/vehicle/vehicleStatuses.js";
import { USER_STATUSES } from "../../constants/user/userStatuses.js";
import { TRIP_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import {
  getActorUserId,
  getActorUserIdString,
  getReferenceIdString,
} from "../../utils/actor.util.js";

import driverService from "../driver/driver.service.js";
import vehicleService from "../vehicle/vehicle.service.js";
import vehicleUsageLogService from "../vehicle/vehicleUsageLog.service.js";
import userService from "../user/user.service.js";
import orderAssignmentService from "../order/orderAssignment.service.js";
import orderNotificationService from "../order/orderNotification.service.js";

import tripRepository from "./trip.repository.js";
import tripTrackingLogRepository from "./tripTrackingLog.repository.js";
import tripAuditLogRepository from "./tripAuditLog.repository.js";
import tripAccess from "./trip.access.js";
import tripAudit from "./trip.audit.js";

const ensureTripAccess = async (
  tripId,
  requireNotDeleted = true,
  user = null,
  session = null,
) => {
  const trip = await tripRepository.findById(tripId, session);
  if (!trip) {
    throw new ApiError(404, TRIP_MESSAGES.NOT_FOUND);
  }
  if (requireNotDeleted && trip.deletedAt !== null) {
    throw new ApiError(400, TRIP_MESSAGES.ALREADY_DELETED);
  }
  await tripAccess.assertTripWarehouseAccess(trip, user);
  return trip;
};

/**
 * Handles trip departure side effects by recording start time and opening a `vehicleUsageLog` if none exists yet.
 *
 * @param {Object} params - Departure handler parameters.
 * @param {Object} params.trip - Trip document entering `IN_PROGRESS` status.
 * @param {string} params.targetVehicleId - ID of the vehicle assigned to the trip.
 * @param {string} params.targetDriverId - ID of the driver assigned to the trip.
 * @param {number} [params.odometerReading] - Optional starting odometer reading (falls back to `vehicle.currentOdometer || 0`).
 * @param {Object} params.session - Active MongoDB transaction session.
 *
 * @returns {Promise<{ status: string, actualStart: Date }>} Trip status update fields (`IN_PROGRESS` and `actualStart`).
 *
 * @description
 * Business Logic:
 * - Preserves existing `trip.actualStart` if already set; otherwise uses `new Date()`.
 * - Checks existing vehicle usage logs for `trip._id`; if none exist, creates an open usage log recording `startOdo` and `startTime`.
 *
 * Side Effects:
 * - Conditionally inserts a new `vehicleUsageLog` document in the database within `session` (which may also update vehicle state via `vehicleUsageLogService.create`).
 *
 * @throws {ApiError} 404 - Assigned vehicle not found when creating the usage log.
 */
const handleTripDeparture = async ({
  trip,
  targetVehicleId,
  targetDriverId,
  odometerReading,
  session,
}) => {
  const actualStart = trip.actualStart || new Date();
  const existingUsageLogs = await vehicleUsageLogService.getByTripId({
    tripId: trip._id,
  });

  if (existingUsageLogs.length === 0) {
    const vehicle = await vehicleService.getById(targetVehicleId);
    const startOdo = odometerReading ?? (vehicle.currentOdometer || 0);

    await vehicleUsageLogService.create({
      vehicleId: targetVehicleId,
      driverId: targetDriverId,
      tripId: trip._id,
      startOdo,
      startTime: actualStart,
      notes: "Tự động tạo khi chuyến xe khởi hành",
      session,
    });
  }

  return { status: TRIP_STATUSES.IN_PROGRESS, actualStart };
};

/**
 * Finalizes a trip as `COMPLETED`, validating no unfinished orders remain, releasing failed/returned orders, closing vehicle usage logs, and freeing the vehicle.
 *
 * @param {Object} params - Completion handler parameters.
 * @param {Object} params.trip - Trip document being completed.
 * @param {string} params.targetVehicleId - ID of the vehicle assigned to the trip.
 * @param {number} [params.odometerReading] - Optional ending odometer reading (defaults to `Math.max(startOdo, currentOdometer, startOdo + totalDistance)`).
 * @param {Object} params.session - Active MongoDB transaction session.
 * @param {Object|null} [params.user=null] - Authenticated actor recorded on post-completion order tracking logs.
 *
 * @returns {Promise<{ status: string, actualEnd: Date, orderStatusChanges: Array<Object> }>} Trip completion update fields and detached order status changes for notifications.
 *
 * @description
 * Business Logic:
 * - Counts unfinished orders on the trip and rejects completion (`400`) if any remain.
 * - Delegates disposition of remaining `FAILED`/`RETURNED` orders to `orderAssignmentService.handleOrdersOnTripCompletion`.
 * - Locates any open `vehicleUsageLog` (`endOdo == null`); if found, computes `endOdo`, closes the usage log with `endTime: actualEnd`, and transitions the vehicle back to `AVAILABLE`.
 *
 * Side Effects:
 * - Updates failed/returned orders and inserts order tracking logs, closes the active `vehicleUsageLog`, and sets `vehicle.status` to `AVAILABLE` in the database within `session`.
 *
 * @throws {ApiError} 400 - One or more orders on the trip are still unfinished.
 * @throws {ApiError} 404 - Assigned vehicle not found when closing an active usage log.
 */
const handleTripCompletion = async ({
  trip,
  targetVehicleId,
  odometerReading,
  session,
  user = null,
}) => {
  const unfinishedOrdersCount =
    await orderAssignmentService.countUnfinishedOrdersByTrip(trip, session);

  if (unfinishedOrdersCount > 0) {
    throw new ApiError(
      400,
      TRIP_MESSAGES.CANNOT_COMPLETE_ACTIVE_ORDERS(unfinishedOrdersCount),
    );
  }

  const orderResult = await orderAssignmentService.handleOrdersOnTripCompletion(
    trip,
    session,
    user,
  );

  const actualEnd = new Date();
  const existingUsageLogs = await vehicleUsageLogService.getByTripId({
    tripId: trip._id,
  });

  const activeLog = existingUsageLogs.find(
    (log) => log.endOdo === null || log.endOdo === undefined,
  );

  if (activeLog) {
    const vehicle = await vehicleService.getById(targetVehicleId);
    const endOdo =
      odometerReading ??
      Math.max(
        activeLog.startOdo,
        vehicle.currentOdometer || 0,
        activeLog.startOdo + (trip.totalDistance || 0),
      );

    await vehicleUsageLogService.updateById(
      activeLog._id,
      {
        endOdo,
        endTime: actualEnd,
        notes: activeLog.notes
          ? `${activeLog.notes} | Tự động hoàn thành theo chuyến xe`
          : "Tự động hoàn thành theo chuyến xe",
      },
      session,
    );

    await vehicleService.changeStatus(
      targetVehicleId,
      VEHICLE_STATUSES.AVAILABLE,
      session,
    );
  }

  return {
    status: TRIP_STATUSES.COMPLETED,
    actualEnd,
    orderStatusChanges: orderResult?.statusChanges || [],
  };
};

/**
 * Finalizes a trip as `CANCELLED`, detaching assigned orders, closing any open vehicle usage log, and returning the vehicle to `AVAILABLE`.
 *
 * @param {Object} params - Cancellation handler parameters.
 * @param {Object|null} [params.trip] - Trip document (loaded by `tripId` inside `session` if omitted).
 * @param {string} [params.tripId] - Trip ID used when `trip` is not already provided.
 * @param {string|null} [params.targetVehicleId] - ID of the assigned vehicle (if any).
 * @param {Object} params.session - Active MongoDB transaction session.
 * @param {Object|null} [params.user=null] - Authenticated actor recorded on order cancellation tracking logs.
 *
 * @returns {Promise<{ status: string, orderStatusChanges: Array<Object> }>} Trip cancellation update fields and reverted order status changes.
 *
 * @description
 * Business Logic:
 * - Resolves the trip document and delegates detaching/reverting all non-deleted orders to `orderAssignmentService.handleOrdersOnTripCancellation`.
 * - Finds any open `vehicleUsageLog` (`endOdo == null`); when both an open log and `targetVehicleId` exist, closes the log with `endOdo = Math.max(startOdo, currentOdometer)` and transitions the vehicle back to `AVAILABLE`.
 *
 * Side Effects:
 * - Detaches/updates orders and inserts order tracking logs, closes any open `vehicleUsageLog`, and sets `vehicle.status` to `AVAILABLE` in the database within `session`.
 *
 * @throws {ApiError} 400 - Attempting to cancel a `DIRECT` trip that already has picked-up or in-transit orders.
 * @throws {ApiError} 404 - Assigned vehicle not found when closing an active usage log.
 */
const handleTripCancellation = async ({
  trip,
  tripId,
  targetVehicleId,
  session,
  user = null,
}) => {
  const resolvedTripId = tripId || trip?._id;
  const resolvedTrip =
    trip || (await tripRepository.findById(resolvedTripId, session));

  let orderStatusChanges = [];
  if (resolvedTrip) {
    const orderResult =
      await orderAssignmentService.handleOrdersOnTripCancellation(
        resolvedTrip,
        session,
        user,
      );
    orderStatusChanges = orderResult?.statusChanges || [];
  }

  const existingUsageLogs = await vehicleUsageLogService.getByTripId({
    tripId: resolvedTripId,
  });

  const activeLog = existingUsageLogs.find(
    (log) => log.endOdo === null || log.endOdo === undefined,
  );

  if (activeLog && targetVehicleId) {
    const vehicle = await vehicleService.getById(targetVehicleId);
    const endOdo = Math.max(activeLog.startOdo, vehicle.currentOdometer || 0);

    await vehicleUsageLogService.updateById(
      activeLog._id,
      {
        endOdo,
        endTime: new Date(),
        notes: activeLog.notes
          ? `${activeLog.notes} | Tự động hủy theo chuyến xe`
          : "Tự động hủy theo chuyến xe",
      },
      session,
    );

    await vehicleService.changeStatus(
      targetVehicleId,
      VEHICLE_STATUSES.AVAILABLE,
      session,
    );
  }

  return {
    status: TRIP_STATUSES.CANCELLED,
    orderStatusChanges,
  };
};

/**
 * Records a new trip tracking log entry and atomically drives trip lifecycle transitions (`DEPARTED`, `COMPLETED`, `CANCELLED`).
 *
 * @param {string} tripId - ID of the trip receiving the tracking update.
 * @param {Object} payload - Tracking log payload.
 * @param {string} payload.status - Tracking status (`DEPARTED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`, etc.).
 * @param {number} [payload.latitude] - Optional GPS latitude.
 * @param {number} [payload.longitude] - Optional GPS longitude.
 * @param {string} [payload.address] - Optional location address.
 * @param {number} [payload.speed] - Optional vehicle speed reading.
 * @param {string} [payload.notes] - Optional tracking notes.
 * @param {string} [payload.reportedBy] - Optional user ID reporting the tracking update.
 * @param {number} [payload.odometerReading] - Optional odometer reading applied during `DEPARTED` or `COMPLETED`.
 * @param {Object|null} [user=null] - Authenticated actor used for access, driver-ownership, audit, and notification handling.
 *
 * @returns {Promise<Object>} Newly created `tripTrackingLog` document.
 *
 * @description
 * Business Logic:
 * - Verifies trip access and rejects logging on terminal trips (`COMPLETED`/`CANCELLED`) or manually logging `PLANNED`/`PENDING_ASSIGNMENT`.
 * - Requires assigned driver and vehicle before logging `DEPARTED`; restricts `DRIVER` actors strictly to trips they are assigned to (`403`).
 * - Validates `currentTrackingStatus -> status` against `TRIP_TRACKING_TRANSITIONS`, ensures driver is `ACTIVE` with a valid license for `DEPARTED`/`IN_PROGRESS`, and validates `reportedBy` user.
 * - Inside a MongoDB transaction, inserts the tracking log, invokes the matching lifecycle handler (`handleTripDeparture`, `handleTripCompletion`, or `handleTripCancellation`), updates the trip if status fields changed, and records `status_changed` in `tripAuditLog`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction inserting `tripTrackingLog`, optionally updating `trip`, `tripAuditLog`, `vehicleUsageLog`, `vehicle.status`, and affected `order`s/order tracking logs.
 * - After commit, dispatches batch order status notifications via `orderNotificationService.notifyOrderStatusChangedBatch` when orders changed status.
 *
 * @throws {ApiError} 400 - Terminal trip, disallowed log status, missing fleet on departure, invalid tracking status transition, inactive driver/expired license, unfinished orders on completion, or picked-up orders on `DIRECT` cancellation.
 * @throws {ApiError} 403 - Actor lacks warehouse access or `DRIVER` is not assigned to the trip.
 * @throws {ApiError} 404 - Trip, driver, `reportedBy` user, or vehicle not found.
 */
const addTrackingLog = async (
  tripId,
  {
    status,
    latitude,
    longitude,
    address,
    speed,
    notes,
    reportedBy,
    odometerReading,
  },
  user = null,
) => {
  const trip = await ensureTripAccess(tripId, true, user);

  if (
    trip.status === TRIP_STATUSES.COMPLETED ||
    trip.status === TRIP_STATUSES.CANCELLED
  ) {
    throw new ApiError(400, TRIP_MESSAGES.CANNOT_LOG_STATUS(trip.status));
  }

  if (
    status === TRACKING_STATUSES.PLANNED ||
    status === TRACKING_STATUSES.PENDING_ASSIGNMENT
  ) {
    throw new ApiError(400, TRIP_MESSAGES.CANNOT_LOG_PLANNED_STATUS);
  }

  const targetVehicleId = trip.vehicleId?._id || trip.vehicleId || null;
  const targetDriverId = trip.driverId?._id || trip.driverId || null;

  if (
    status === TRACKING_STATUSES.DEPARTED &&
    (trip.status === TRIP_STATUSES.PENDING_ASSIGNMENT ||
      !targetVehicleId ||
      !targetDriverId)
  ) {
    throw new ApiError(400, TRIP_MESSAGES.FLEET_NOT_ASSIGNED_FOR_DEPARTURE);
  }

  if (user && user.role === ROLES.DRIVER) {
    if (!targetDriverId) {
      throw new ApiError(403, TRIP_MESSAGES.NOT_ASSIGNED_DRIVER);
    }
    const driver = await driverService.getById(targetDriverId);
    if (getReferenceIdString(driver.userId) !== getActorUserIdString(user)) {
      throw new ApiError(403, TRIP_MESSAGES.NOT_ASSIGNED_DRIVER);
    }
  }

  const latestTrackingLog =
    await tripTrackingLogRepository.getLatestByTripId(tripId);
  const currentTrackingStatus = latestTrackingLog?.status || trip.status;

  if (!TRIP_TRACKING_TRANSITIONS[currentTrackingStatus]?.includes(status)) {
    throw new ApiError(
      400,
      TRIP_MESSAGES.INVALID_TRACKING_STATUS_TRANSITION(
        currentTrackingStatus,
        status,
      ),
    );
  }

  if (
    status === TRACKING_STATUSES.DEPARTED ||
    status === TRACKING_STATUSES.IN_PROGRESS
  ) {
    const driver = await driverService.getById(targetDriverId);
    if (driver.status !== USER_STATUSES.ACTIVE) {
      throw new ApiError(400, TRIP_MESSAGES.DRIVER_NOT_ACTIVE);
    }
    driverService.ensureLicenseIsValid(driver.licenseExpiryDate);
  }

  if (reportedBy) {
    await userService.getById(reportedBy);
  }

  let tripStatusUpdates = {};
  let orderStatusChanges = [];

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const trackingLog = await tripTrackingLogRepository.create(
      {
        tripId,
        status,
        latitude,
        longitude,
        address,
        speed,
        notes,
        reportedBy,
      },
      session,
    );

    if (status === TRACKING_STATUSES.DEPARTED) {
      if (trip.status === TRIP_STATUSES.PLANNED) {
        tripStatusUpdates = await handleTripDeparture({
          trip,
          targetVehicleId,
          targetDriverId,
          odometerReading,
          session,
        });
      }
    } else if (status === TRACKING_STATUSES.COMPLETED) {
      const completionResult = await handleTripCompletion({
        trip,
        targetVehicleId,
        odometerReading,
        session,
        user,
      });
      const {
        orderStatusChanges: completionOrderStatusChanges = [],
        ...completionStatusUpdates
      } = completionResult;
      tripStatusUpdates = completionStatusUpdates;
      orderStatusChanges = completionOrderStatusChanges;
    } else if (status === TRACKING_STATUSES.CANCELLED) {
      const cancellationResult = await handleTripCancellation({
        trip,
        tripId,
        targetVehicleId,
        session,
        user,
      });
      const {
        orderStatusChanges: cancellationOrderStatusChanges = [],
        ...cancellationStatusUpdates
      } = cancellationResult;
      tripStatusUpdates = cancellationStatusUpdates;
      orderStatusChanges = cancellationOrderStatusChanges;
    }

    if (Object.keys(tripStatusUpdates).length > 0) {
      await tripRepository.updateById(tripId, tripStatusUpdates, session);
      const changes = tripAudit.getAuditChanges(
        trip,
        tripStatusUpdates,
        Object.keys(tripStatusUpdates),
      );
      await tripAuditLogRepository.create(
        {
          tripId,
          action: "status_changed",
          performedBy: getActorUserId(user),
          changes,
        },
        session,
      );
    }

    await session.commitTransaction();

    if (orderStatusChanges.length > 0) {
      await orderNotificationService.notifyOrderStatusChangedBatch({
        changes: orderStatusChanges,
        actor: user,
        notes: `Chuyến xe ${trip.tripCode || tripId} đã kết thúc`,
        summaryTrip: status === TRACKING_STATUSES.COMPLETED ? trip : null,
      });
    }

    return trackingLog;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

const getTrackingLogsByTripId = async (
  tripId,
  { page = 1, limit = 50, sort = { createdAt: -1 }, user = null } = {},
) => {
  await ensureTripAccess(tripId, false, user);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 50);
  const skip = (pageNumber - 1) * limitNumber;

  const [logs, total] = await Promise.all([
    tripTrackingLogRepository.findByTripId(tripId, {
      skip,
      limit: limitNumber,
      sort,
    }),
    tripTrackingLogRepository.countByTripId(tripId),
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

const getLatestTrackingLog = async (tripId, user = null) => {
  await ensureTripAccess(tripId, false, user);

  const log = await tripTrackingLogRepository.getLatestByTripId(tripId);

  if (!log) {
    throw new ApiError(404, TRIP_MESSAGES.LOG_NOT_FOUND);
  }

  return log;
};

export default {
  addTrackingLog,
  getTrackingLogsByTripId,
  getLatestTrackingLog,
  handleTripDeparture,
  handleTripCompletion,
  handleTripCancellation,
};
