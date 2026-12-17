import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import { FAILURE_REASON_MESSAGES } from "../../constants/messages.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { TRIP_TYPES } from "../../constants/trip/tripTypes.js";

import { ApiError } from "../../utils/ApiError.js";

import orderService from "../order/order.service.js";
import orderTrackingLogService from "../order/orderTrackingLog.service.js";
import orderNotificationService from "../order/orderNotification.service.js";
import tripService from "../trip/trip.service.js";
import userService from "../user/user.service.js";

import failureReasonRepository from "./failureReason.repository.js";

const validateFailureReason = (failureReason) => {
  if (!failureReason) {
    throw new ApiError(404, FAILURE_REASON_MESSAGES.NOT_FOUND);
  }
};

const checkDriverAssignment = (trip, user) => {
  if (user?.role === ROLES.DRIVER) {
    const tripAssignedDriverId = (
      trip.driverId?._id || trip.driverId
    )?.toString();

    const tripAssignedUserId = (
      trip.driverId?.userId?._id || trip.driverId?.userId
    )?.toString();

    const isAssigned =
      (user.driverId && tripAssignedDriverId === user.driverId.toString()) ||
      (user.userId && tripAssignedUserId === user.userId.toString());

    if (!isAssigned) {
      throw new ApiError(403, FAILURE_REASON_MESSAGES.NOT_ASSIGNED_DRIVER);
    }
  }
};

const checkDriverOrderAssignment = async (
  order,
  user,
  expectedTripId = null,
) => {
  const orderTripId = (order.tripId?._id || order.tripId)?.toString();
  if (
    !orderTripId ||
    (expectedTripId && orderTripId !== expectedTripId.toString())
  ) {
    throw new ApiError(403, FAILURE_REASON_MESSAGES.NOT_ASSIGNED_DRIVER);
  }

  const trip = await tripService.getById(orderTripId, false, user);
  checkDriverAssignment(trip, user);
};

const getEndDateFilter = (endDate) => {
  if (typeof endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    const nextDay = new Date(`${endDate}T00:00:00.000Z`);
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    return { $lt: nextDay };
  }

  return { $lte: new Date(endDate) };
};

/**
 * Reports a pickup or delivery failure for an order on a trip, updates order failure state, and logs tracking history.
 *
 * @param {Object} payload - Failure report payload.
 * @param {string} payload.orderId - ID of the order that failed pickup or delivery.
 * @param {string} payload.tripId - ID of the trip the order is currently assigned to.
 * @param {string} payload.failureReasonType - Categorized failure reason type.
 * @param {string} payload.failureReasonDescription - Detailed description/notes for the failure.
 * @param {string} payload.reportedBy - User ID of the person reporting the failure.
 * @param {number} [payload.latitude] - GPS latitude where the failure was reported.
 * @param {number} [payload.longitude] - GPS longitude where the failure was reported.
 * @param {string} [payload.address] - Address where the failure occurred.
 * @param {Object|null} [payload.user=null] - Authenticated actor used for access and driver-assignment checks.
 *
 * @returns {Promise<Object>} Newly created failure reason record retrieved by ID.
 *
 * @description
 * Business Logic:
 * - Validates existence and actor access for `order`, `trip`, and `reportedBy` user in parallel.
 * - Verifies that a `DRIVER` actor is actually assigned to the trip via `checkDriverAssignment`.
 * - Rejects reports if the order is already in a terminal status (`delivered`, `returned`, `cancelled`), is not assigned to `tripId`, or if the trip is `cancelled`.
 * - Re-loads and re-validates the order's status and trip membership inside a MongoDB transaction to guard against race conditions.
 * - Computes `allowReturned` based on trip type (`DIRECT` trips allow returning only if the order was already picked up; `PICKUP` trips disallow returning; other trip types allow returning) and increments the order's failure attempt.
 *
 * Side Effects:
 * - Runs a MongoDB transaction that creates a `failureReason` document, updates the order's failure attempt/status (`orderService.recordFailureAttempt`), and inserts an `orderTrackingLog` entry.
 * - Sends an order status change notification via `orderNotificationService.notifyOrderStatusChanged` after the transaction commits.
 *
 * @throws {ApiError} 400 - Order is in a terminal status (`delivered`, `returned`, `cancelled`), order does not belong to `tripId`, or trip is `cancelled`.
 * @throws {ApiError} 403 - Driver is not assigned to the trip, or actor lacks access to the order/trip.
 * @throws {ApiError} 404 - Order, trip, or `reportedBy` user not found.
 * @throws {ApiError} 409 - Order was concurrently modified while recording the failure attempt.
 */
const create = async ({
  orderId,
  tripId,
  failureReasonType,
  failureReasonDescription,
  reportedBy,
  latitude,
  longitude,
  address,
  user = null,
}) => {
  const [order, trip] = await Promise.all([
    orderService.getById(orderId, true, user),
    tripService.getById(tripId, true, user),
    userService.getById(reportedBy),
  ]);

  checkDriverAssignment(trip, user);

  if (["delivered", "returned", "cancelled"].includes(order.status)) {
    throw new ApiError(
      400,
      FAILURE_REASON_MESSAGES.CANNOT_REPORT_STATUS(order.status),
    );
  }

  const orderTripId = (order.tripId?._id || order.tripId)?.toString();

  if (!orderTripId || orderTripId !== tripId.toString()) {
    throw new ApiError(400, FAILURE_REASON_MESSAGES.ORDER_NOT_IN_TRIP);
  }

  if (trip.status === "cancelled") {
    throw new ApiError(
      400,
      FAILURE_REASON_MESSAGES.CANNOT_REPORT_CANCELLED_TRIP,
    );
  }

  const session = await mongoose.startSession();
  let failureLogId;
  let notificationOrder = null;
  let previousOrderStatus = null;
  let failedOrderStatus = null;
  let deliveryAttempt = null;

  try {
    await session.withTransaction(async () => {
      const currentOrder = await orderService.getById(
        orderId,
        true,
        user,
        session,
      );
      if (
        [
          ORDER_STATUSES.DELIVERED,
          ORDER_STATUSES.RETURNED,
          ORDER_STATUSES.CANCELLED,
        ].includes(currentOrder.status)
      ) {
        throw new ApiError(
          400,
          FAILURE_REASON_MESSAGES.CANNOT_REPORT_STATUS(currentOrder.status),
        );
      }

      const currentOrderTripId = (
        currentOrder.tripId?._id || currentOrder.tripId
      )?.toString();
      if (!currentOrderTripId || currentOrderTripId !== tripId.toString()) {
        throw new ApiError(400, FAILURE_REASON_MESSAGES.ORDER_NOT_IN_TRIP);
      }

      previousOrderStatus = currentOrder.status;
      notificationOrder = currentOrder;

      const failureLog = await failureReasonRepository.create(
        {
          orderId,
          tripId,
          failureReasonType,
          failureReasonDescription,
          reportedBy,
          latitude,
          longitude,
          address,
        },
        session,
      );

      const updatedOrder = await orderService.recordFailureAttempt({
        orderId,
        notes: failureReasonDescription,
        session,
        user,
        allowReturned:
          trip.type === TRIP_TYPES.DIRECT
            ? Boolean(currentOrder.pickedUpAt)
            : trip.type !== TRIP_TYPES.PICKUP,
      });
      if (!updatedOrder) {
        throw new ApiError(
          409,
          FAILURE_REASON_MESSAGES.CONCURRENT_UPDATE_ERROR,
        );
      }

      failedOrderStatus = updatedOrder.status;
      deliveryAttempt = updatedOrder.deliveryAttempts;

      await orderTrackingLogService.create({
        orderId,
        tripId,
        status: updatedOrder.status,
        latitude,
        longitude,
        address,
        notes: failureReasonDescription,
        changedBy: reportedBy,
        session,
        user,
      });

      failureLogId = failureLog._id;
    });

    if (notificationOrder && previousOrderStatus && failedOrderStatus) {
      await orderNotificationService.notifyOrderStatusChanged(
        notificationOrder,
        previousOrderStatus,
        failedOrderStatus,
        user,
        {
          notes: failureReasonDescription,
          eventKey: failureLogId ? String(failureLogId) : null,
          attempt: deliveryAttempt,
        },
      );
    }

    return await failureReasonRepository.findById(failureLogId);
  } finally {
    session.endSession();
  }
};

const getAll = async ({
  filter = {},
  page = 1,
  limit = 20,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;

  const queryFilter = { ...filter };
  if (queryFilter.startDate || queryFilter.endDate) {
    queryFilter.createdAt = {};

    if (queryFilter.startDate) {
      queryFilter.createdAt.$gte = new Date(queryFilter.startDate);
      delete queryFilter.startDate;
    }

    if (queryFilter.endDate) {
      Object.assign(
        queryFilter.createdAt,
        getEndDateFilter(queryFilter.endDate),
      );
      delete queryFilter.endDate;
    }
  }

  if (user?.role === ROLES.DISPATCHER) {
    const [orderIds, tripIds] = await Promise.all([
      orderService.getIdsByWarehouseId(user.warehouseId),
      tripService.getIdsByWarehouseId(user.warehouseId),
    ]);
    queryFilter.$and = [
      ...(queryFilter.$and || []),
      { orderId: { $in: orderIds } },
      { tripId: { $in: tripIds } },
    ];
  }

  const [logs, total] = await Promise.all([
    failureReasonRepository.findAll({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    failureReasonRepository.countAll({ filter: queryFilter }),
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

const getById = async (failureReasonId, user = null) => {
  const failureReason = await failureReasonRepository.findById(failureReasonId);

  validateFailureReason(failureReason);
  if (user?.role === ROLES.DISPATCHER) {
    await orderService.getById(
      failureReason.orderId?._id || failureReason.orderId,
      true,
      user,
    );
    await tripService.getById(
      failureReason.tripId?._id || failureReason.tripId,
      false,
      user,
    );
  } else if (user?.role === ROLES.DRIVER) {
    const order = await orderService.getById(
      failureReason.orderId?._id || failureReason.orderId,
      true,
      user,
    );
    await checkDriverOrderAssignment(
      order,
      user,
      failureReason.tripId?._id || failureReason.tripId,
    );
  }

  return failureReason;
};

const getByOrderId = async ({
  orderId,
  user = null,
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
} = {}) => {
  const order = await orderService.getById(orderId, true, user);

  if (user?.role === ROLES.CUSTOMER) {
    const orderCustomerId = (
      order.customerId?._id || order.customerId
    )?.toString();

    if (!user.customerId || orderCustomerId !== user.customerId.toString()) {
      throw new ApiError(403, FAILURE_REASON_MESSAGES.ACCESS_DENIED);
    }
  } else if (user?.role === ROLES.DRIVER) {
    await checkDriverOrderAssignment(order, user);
  }

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;
  const filter = { orderId };

  const [logs, total] = await Promise.all([
    failureReasonRepository.findByOrderId(orderId, {
      skip,
      limit: limitNumber,
      sort,
    }),
    failureReasonRepository.countAll({ filter }),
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

const getByTripId = async ({
  tripId,
  user = null,
  page = 1,
  limit = 20,
  sort = { createdAt: -1 },
} = {}) => {
  const trip = await tripService.getById(tripId, false, user);

  checkDriverAssignment(trip, user);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;
  const filter = { tripId };

  const [logs, total] = await Promise.all([
    failureReasonRepository.findByTripId(tripId, {
      skip,
      limit: limitNumber,
      sort,
    }),
    failureReasonRepository.countAll({ filter }),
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

const getStatsByFailureType = async ({ filter = {}, user = null } = {}) => {
  const matchFilter = {};

  if (filter.failureReasonType) {
    matchFilter.failureReasonType = filter.failureReasonType;
  }

  if (filter.orderId) {
    matchFilter.orderId = mongoose.Types.ObjectId.createFromHexString(
      String(filter.orderId),
    );
  }

  if (filter.tripId) {
    matchFilter.tripId = mongoose.Types.ObjectId.createFromHexString(
      String(filter.tripId),
    );
  }

  if (filter.reportedBy) {
    matchFilter.reportedBy = mongoose.Types.ObjectId.createFromHexString(
      String(filter.reportedBy),
    );
  }

  if (filter.startDate || filter.endDate) {
    matchFilter.createdAt = {};
    if (filter.startDate) {
      matchFilter.createdAt.$gte = new Date(filter.startDate);
    }

    if (filter.endDate) {
      Object.assign(matchFilter.createdAt, getEndDateFilter(filter.endDate));
    }
  }

  if (user?.role === ROLES.DISPATCHER) {
    const [orderIds, tripIds] = await Promise.all([
      orderService.getIdsByWarehouseId(user.warehouseId),
      tripService.getIdsByWarehouseId(user.warehouseId),
    ]);
    matchFilter.$and = [
      { orderId: { $in: orderIds } },
      { tripId: { $in: tripIds } },
    ];
  }

  return failureReasonRepository.countByFailureType(matchFilter);
};

const updateById = async ({
  failureReasonId,
  updateData,
  session = null,
  user = null,
}) => {
  await getById(failureReasonId, user);

  return failureReasonRepository.updateById(
    failureReasonId,
    updateData,
    session,
  );
};

const deleteById = async ({ failureReasonId, session = null }) => {
  await getById(failureReasonId);

  return failureReasonRepository.deleteById(failureReasonId, session);
};

export default {
  create,
  getAll,
  getById,
  getByOrderId,
  getByTripId,
  getStatsByFailureType,
  updateById,
  deleteById,
};
