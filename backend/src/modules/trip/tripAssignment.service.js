import mongoose from "mongoose";

import { TRIP_STATUSES } from "../../constants/tripStatuses.js";
import { VEHICLE_STATUSES } from "../../constants/vehicleStatuses.js";
import { USER_STATUSES } from "../../constants/userStatuses.js";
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
