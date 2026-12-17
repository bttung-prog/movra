import mongoose from "mongoose";

import { TRIP_STATUSES } from "../../constants/trip/tripStatuses.js";
import { VEHICLE_STATUSES } from "../../constants/vehicle/vehicleStatuses.js";
import { USER_STATUSES } from "../../constants/user/userStatuses.js";
import { TRIP_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { getActorUserId } from "../../utils/actor.util.js";

import driverService from "../driver/driver.service.js";
import vehicleService from "../vehicle/vehicle.service.js";
import userService from "../user/user.service.js";
import orderAssignmentService from "../order/orderAssignment.service.js";
import orderNotificationService from "../order/orderNotification.service.js";

import tripRepository from "./trip.repository.js";
import tripAssignmentRepository from "./tripAssignment.repository.js";
import tripAuditLogRepository from "./tripAuditLog.repository.js";
import tripAccess from "./trip.access.js";
import tripAudit from "./trip.audit.js";
import tripNotificationService from "./tripNotification.service.js";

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

const lockTripScheduleResources = async ({ vehicleId, driverId }, session) => {
  if (vehicleId) {
    const lockedVehicle = await vehicleService.lockForTripSchedule(
      vehicleId,
      session,
    );
    if (!lockedVehicle) {
      throw new ApiError(409, TRIP_MESSAGES.SCHEDULE_RESOURCE_UNAVAILABLE);
    }
  }

  if (driverId) {
    const lockedDriver = await driverService.lockForTripSchedule(
      driverId,
      session,
    );
    if (!lockedDriver) {
      throw new ApiError(409, TRIP_MESSAGES.SCHEDULE_RESOURCE_UNAVAILABLE);
    }
  }
};

/**
 * Checks whether a vehicle or driver already has an overlapping scheduled trip within the target time window.
 *
 * @param {Object} params - Overlap check parameters.
 * @param {string|null} [params.vehicleId] - Vehicle ID to check for schedule conflicts.
 * @param {string|null} [params.driverId] - Driver ID to check for schedule conflicts.
 * @param {Date} params.plannedStart - Planned start timestamp of the trip.
 * @param {Date} params.plannedEnd - Planned end timestamp of the trip.
 * @param {string|null} [params.excludeTripId=null] - Trip ID excluded from overlap matching (typically the trip being updated/assigned).
 * @param {Object|null} [params.session=null] - Optional MongoDB session for transactional consistency.
 *
 * @returns {Promise<void>} Resolves when neither the vehicle nor the driver has a conflicting trip.
 *
 * @description
 * Business Logic:
 * - Queries `tripRepository.findOverlappingTrip` for active trips overlapping `[plannedStart, plannedEnd]`.
 * - Differentiates whether the conflict is caused by the vehicle or the driver and raises a resource-specific error citing the conflicting `tripCode`.
 *
 * Side Effects:
 * - None (read-only database query).
 *
 * @throws {ApiError} 400 - Vehicle or driver is already booked on an overlapping trip.
 */
const checkTripOverlap = async ({
  vehicleId,
  driverId,
  plannedStart,
  plannedEnd,
  excludeTripId = null,
  session = null,
}) => {
  const conflictingTrip = await tripRepository.findOverlappingTrip({
    vehicleId,
    driverId,
    plannedStart,
    plannedEnd,
    excludeTripId,
    session,
  });

  if (conflictingTrip) {
    if (
      vehicleId &&
      conflictingTrip.vehicleId?.toString() === vehicleId.toString()
    ) {
      throw new ApiError(
        400,
        TRIP_MESSAGES.VEHICLE_BUSY(conflictingTrip.tripCode),
      );
    }

    if (
      driverId &&
      conflictingTrip.driverId?.toString() === driverId.toString()
    ) {
      throw new ApiError(
        400,
        TRIP_MESSAGES.DRIVER_BUSY(conflictingTrip.tripCode),
      );
    }
  }
};

/**
 * Assigns an initial driver and vehicle to a `PENDING_ASSIGNMENT` trip, transitioning it to `PLANNED` and updating pending orders.
 *
 * @param {string} tripId - ID of the trip awaiting fleet assignment.
 * @param {Object} payload - Fleet assignment payload.
 * @param {string} payload.driverId - ID of the driver to assign.
 * @param {string} payload.vehicleId - ID of the vehicle to assign.
 * @param {string} [payload.reason="Điều động tài xế và phương tiện"] - Reason recorded in the assignment log.
 * @param {Object|null} [user=null] - Authenticated actor performing the assignment.
 *
 * @returns {Promise<{ trip: Object, assignment: Object }>} Updated `PLANNED` trip and created `tripAssignment` record.
 *
 * @description
 * Business Logic:
 * - Requires both `driverId` and `vehicleId`, verifies trip access, and requires current trip status to be `PENDING_ASSIGNMENT`.
 * - Validates `changedBy` user (if present), verifies driver is `ACTIVE` with a non-expired license, verifies vehicle is neither `MAINTENANCE` nor `RETIRED`, and validates vehicle capacity for already-assigned trip orders.
 * - Inside a MongoDB transaction (`session.withTransaction`), re-verifies the trip is still unassigned (`409` if changed), locks both vehicle and driver schedule resources (`409`), checks schedule overlap (`400`), re-validates vehicle capacity, records the assignment log, updates the trip to `PLANNED`, transitions pending `CREATED` orders to `DRIVER_ASSIGNED`, and logs `fleet_assigned` in `tripAuditLog`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the `trip`, inserting `tripAssignment` and `tripAuditLog` records, bulk-updating `CREATED` orders to `DRIVER_ASSIGNED` with tracking logs, and acquiring schedule locks on driver/vehicle.
 * - After commit, sends `tripNotificationService.notifyTripFleetAssigned` and (when orders transitioned) `orderNotificationService.notifyOrderStatusChangedBatch`.
 *
 * @throws {ApiError} 400 - Missing driver/vehicle, trip not `PENDING_ASSIGNMENT`, inactive driver or expired license, vehicle unavailable, schedule overlap, or capacity exceeded.
 * @throws {ApiError} 403 - Actor lacks warehouse access to the trip.
 * @throws {ApiError} 404 - Trip, actor user, driver, or vehicle not found.
 * @throws {ApiError} 409 - Trip was concurrently modified/assigned, or vehicle/driver schedule lock failed.
 */
const assignFleet = async (
  tripId,
  { driverId, vehicleId, reason = "Điều động tài xế và phương tiện" },
  user = null,
) => {
  if (!driverId || !vehicleId) {
    throw new ApiError(400, TRIP_MESSAGES.FLEET_BOTH_REQUIRED);
  }

  const trip = await ensureTripAccess(tripId, true, user);

  if (trip.status !== TRIP_STATUSES.PENDING_ASSIGNMENT) {
    throw new ApiError(
      400,
      TRIP_MESSAGES.CANNOT_ASSIGN_FLEET_STATUS(trip.status),
    );
  }

  const changedBy = getActorUserId(user);
  if (changedBy) {
    await userService.getById(changedBy);
  }

  const [driver, vehicle] = await Promise.all([
    driverService.getById(driverId),
    vehicleService.getById(vehicleId),
  ]);

  if (driver.status !== USER_STATUSES.ACTIVE) {
    throw new ApiError(400, TRIP_MESSAGES.DRIVER_NOT_ACTIVE);
  }
  driverService.ensureLicenseIsValid(driver.licenseExpiryDate);

  if (
    vehicle.status === VEHICLE_STATUSES.MAINTENANCE ||
    vehicle.status === VEHICLE_STATUSES.RETIRED
  ) {
    throw new ApiError(
      400,
      TRIP_MESSAGES.VEHICLE_STATUS_INVALID(vehicle.status),
    );
  }

  await orderAssignmentService.validateVehicleCapacityForTrip(tripId, vehicle);

  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {
      const currentTrip = await ensureTripAccess(tripId, true, user, session);
      if (
        currentTrip.status !== TRIP_STATUSES.PENDING_ASSIGNMENT ||
        currentTrip.vehicleId ||
        currentTrip.driverId
      ) {
        throw new ApiError(409, TRIP_MESSAGES.TRIP_CHANGED_RETRY);
      }

      await lockTripScheduleResources({ vehicleId, driverId }, session);
      await checkTripOverlap({
        vehicleId,
        driverId,
        plannedStart: currentTrip.plannedStart,
        plannedEnd: currentTrip.plannedEnd,
        excludeTripId: tripId,
        session,
      });

      await orderAssignmentService.validateVehicleCapacityForTrip(
        tripId,
        vehicle,
        session,
      );

      const assignmentLog = await tripAssignmentRepository.create(
        {
          tripId,
          newDriverId: driverId,
          newVehicleId: vehicleId,
          reason: reason || "Điều động tài xế và phương tiện",
          changedBy,
        },
        session,
      );

      const updatedTrip = await tripRepository.updateById(
        tripId,
        {
          driverId,
          vehicleId,
          status: TRIP_STATUSES.PLANNED,
        },
        session,
      );

      const orderUpdateResult =
        await orderAssignmentService.markPendingTripOrdersDriverAssigned({
          trip: updatedTrip,
          actor: user,
          session,
        });

      const changes = tripAudit.getAuditChanges(currentTrip, updatedTrip, [
        "driverId",
        "vehicleId",
        "status",
      ]);
      if (changes.length > 0) {
        await tripAuditLogRepository.create(
          {
            tripId,
            action: "fleet_assigned",
            performedBy: getActorUserId(user),
            changes,
          },
          session,
        );
      }

      return {
        trip: updatedTrip,
        assignment: assignmentLog,
        orderStatusChanges: orderUpdateResult?.statusChanges || [],
      };
    });

    await tripNotificationService.notifyTripFleetAssigned({
      trip: result.trip,
      driver,
      vehicle,
      actor: user,
      orderCount: result.trip.totalOrder || 0,
    });

    if (result.orderStatusChanges.length > 0) {
      await orderNotificationService.notifyOrderStatusChangedBatch({
        changes: result.orderStatusChanges,
        actor: user,
        notes: `Chuyến ${result.trip.tripCode || tripId} đã được điều động tài xế và phương tiện`,
      });
    }

    return {
      trip: result.trip,
      assignment: result.assignment,
    };
  } finally {
    session.endSession();
  }
};

/**
 * Reassigns the driver and/or vehicle of an existing `PLANNED` trip with schedule, capacity, and optimistic concurrency checks.
 *
 * @param {string} tripId - ID of the trip to reassign.
 * @param {Object} payload - Reassignment payload.
 * @param {string} [payload.newDriverId] - Optional replacement driver ID.
 * @param {string} [payload.newVehicleId] - Optional replacement vehicle ID.
 * @param {string} [payload.reason] - Reason recorded in the assignment log.
 * @param {Object|null} [user=null] - Authenticated actor performing the reassignment.
 *
 * @returns {Promise<{ trip: Object, assignment: Object }>} Updated trip and created `tripAssignment` log.
 *
 * @description
 * Business Logic:
 * - Verifies trip access and blocks reassignment on `PENDING_ASSIGNMENT`, `IN_PROGRESS`, `COMPLETED`, or `CANCELLED` trips.
 * - Requires at least one of `newDriverId` or `newVehicleId` to differ from the currently assigned resource (`400` if no effective change).
 * - When changing driver, validates the new driver is `ACTIVE` with a valid license; when changing vehicle, validates the new vehicle is not `MAINTENANCE`/`RETIRED` and satisfies trip load capacity.
 * - Inside a MongoDB transaction, compares the re-fetched trip snapshot (`vehicleId`, `driverId`, `warehouseId`, `plannedStart`, `plannedEnd`, `status`) against pre-transaction state (`409` if changed), locks schedule resources, checks schedule overlap, re-checks capacity for `newVehicle`, inserts `tripAssignment`, updates the trip, and records `reassigned` in `tripAuditLog`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the `trip`, inserting `tripAssignment` and `tripAuditLog` records, and acquiring schedule locks on the effective driver/vehicle.
 * - After commit, sends reassignment notifications to old/new drivers via `tripNotificationService.notifyTripReassigned`.
 *
 * @throws {ApiError} 400 - Trip status disallows reassignment, no reassignment parameter or effective change, inactive/expired driver, unavailable vehicle, schedule overlap, or vehicle capacity exceeded.
 * @throws {ApiError} 403 - Actor lacks warehouse access to the trip.
 * @throws {ApiError} 404 - Trip, actor user, new driver, or new vehicle not found.
 * @throws {ApiError} 409 - Trip fields changed concurrently during reassignment, or vehicle/driver schedule lock failed.
 */
const reassign = async (
  tripId,
  { newDriverId, newVehicleId, reason },
  user = null,
) => {
  const trip = await ensureTripAccess(tripId, true, user);

  if (trip.status === TRIP_STATUSES.PENDING_ASSIGNMENT) {
    throw new ApiError(400, TRIP_MESSAGES.CANNOT_REASSIGN_PENDING_ASSIGNMENT);
  }

  if (
    trip.status === TRIP_STATUSES.COMPLETED ||
    trip.status === TRIP_STATUSES.CANCELLED
  ) {
    throw new ApiError(400, TRIP_MESSAGES.CANNOT_REASSIGN_STATUS(trip.status));
  }

  if (
    trip.status === TRIP_STATUSES.IN_PROGRESS &&
    (newVehicleId || newDriverId)
  ) {
    throw new ApiError(400, TRIP_MESSAGES.CANNOT_REASSIGN_IN_PROGRESS);
  }

  if (!newDriverId && !newVehicleId) {
    throw new ApiError(400, TRIP_MESSAGES.REASSIGN_PARAMS_REQUIRED);
  }

  const currentDriverId =
    trip.driverId?._id?.toString() || trip.driverId?.toString() || null;
  const currentVehicleId =
    trip.vehicleId?._id?.toString() || trip.vehicleId?.toString() || null;
  const isDriverChanging = Boolean(
    newDriverId && newDriverId.toString() !== currentDriverId,
  );
  const isVehicleChanging = Boolean(
    newVehicleId && newVehicleId.toString() !== currentVehicleId,
  );

  if (!isDriverChanging && !isVehicleChanging) {
    throw new ApiError(400, TRIP_MESSAGES.REASSIGN_NO_CHANGE);
  }

  const changedBy = getActorUserId(user);
  if (changedBy) {
    await userService.getById(changedBy);
  }

  const assignmentPayload = {
    tripId,
    reason,
    changedBy,
  };

  const tripUpdatePayload = {};
  let newDriver = null;
  let newVehicle = null;

  if (isDriverChanging) {
    const driver = await driverService.getById(newDriverId);
    newDriver = driver;

    if (driver.status !== USER_STATUSES.ACTIVE) {
      throw new ApiError(400, TRIP_MESSAGES.NEW_DRIVER_NOT_ACTIVE);
    }
    driverService.ensureLicenseIsValid(driver.licenseExpiryDate);

    assignmentPayload.oldDriverId = trip.driverId?._id || trip.driverId;
    assignmentPayload.newDriverId = newDriverId;
    tripUpdatePayload.driverId = newDriverId;
  }

  if (isVehicleChanging) {
    const vehicle = await vehicleService.getById(newVehicleId);
    newVehicle = vehicle;

    if (
      vehicle.status === VEHICLE_STATUSES.MAINTENANCE ||
      vehicle.status === VEHICLE_STATUSES.RETIRED
    ) {
      throw new ApiError(
        400,
        TRIP_MESSAGES.NEW_VEHICLE_NOT_AVAILABLE(vehicle.status),
      );
    }

    await orderAssignmentService.validateVehicleCapacityForTrip(
      tripId,
      vehicle,
    );

    assignmentPayload.oldVehicleId = trip.vehicleId?._id || trip.vehicleId;
    assignmentPayload.newVehicleId = newVehicleId;
    tripUpdatePayload.vehicleId = newVehicleId;
  }

  const vehicleId = isVehicleChanging
    ? newVehicleId
    : trip.vehicleId?._id || trip.vehicleId;
  const driverId = isDriverChanging
    ? newDriverId
    : trip.driverId?._id || trip.driverId;
  const session = await mongoose.startSession();

  try {
    const result = await session.withTransaction(async () => {
      const currentTrip = await ensureTripAccess(tripId, true, user, session);
      const changedDuringReassignment =
        !tripAudit.sameReference(currentTrip.vehicleId, trip.vehicleId) ||
        !tripAudit.sameReference(currentTrip.driverId, trip.driverId) ||
        !tripAudit.sameReference(currentTrip.warehouseId, trip.warehouseId) ||
        currentTrip.plannedStart.getTime() !== trip.plannedStart.getTime() ||
        currentTrip.plannedEnd.getTime() !== trip.plannedEnd.getTime() ||
        currentTrip.status !== trip.status;
      if (changedDuringReassignment) {
        throw new ApiError(409, TRIP_MESSAGES.TRIP_CHANGED_RETRY);
      }

      await lockTripScheduleResources({ vehicleId, driverId }, session);
      await checkTripOverlap({
        vehicleId,
        driverId,
        plannedStart: currentTrip.plannedStart,
        plannedEnd: currentTrip.plannedEnd,
        excludeTripId: tripId,
        session,
      });

      if (newVehicle) {
        await orderAssignmentService.validateVehicleCapacityForTrip(
          tripId,
          newVehicle,
          session,
        );
      }

      const assignmentLog = await tripAssignmentRepository.create(
        assignmentPayload,
        session,
      );

      const updatedTrip = await tripRepository.updateById(
        tripId,
        tripUpdatePayload,
        session,
      );
      const changes = tripAudit.getAuditChanges(currentTrip, updatedTrip, [
        "vehicleId",
        "driverId",
      ]);
      if (changes.length > 0) {
        await tripAuditLogRepository.create(
          {
            tripId,
            action: "reassigned",
            performedBy: getActorUserId(user),
            changes,
          },
          session,
        );
      }

      return {
        trip: updatedTrip,
        assignment: assignmentLog,
      };
    });

    await tripNotificationService.notifyTripReassigned({
      trip: result.trip,
      oldDriver: trip.driverId,
      newDriver: newDriver || result.trip.driverId,
      actor: user,
      orderCount: result.trip.totalOrder || 0,
      vehicleChanged: isVehicleChanging,
    });

    return result;
  } finally {
    session.endSession();
  }
};

const getAssignmentsByTripId = async (
  tripId,
  { page = 1, limit = 20 } = {},
  user = null,
) => {
  await ensureTripAccess(tripId, false, user);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;

  const [assignments, total] = await Promise.all([
    tripAssignmentRepository.findByTripId(tripId, {
      skip,
      limit: limitNumber,
    }),
    tripAssignmentRepository.countByTripId(tripId),
  ]);

  return {
    data: assignments,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

export default {
  assignFleet,
  reassign,
  getAssignmentsByTripId,
};
