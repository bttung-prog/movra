import mongoose from "mongoose";

import {
  ORDER_STATUSES,
  TRACKING_STATUS_TRANSITIONS,
} from "../../constants/order/orderStatuses.js";
import { ORDER_MESSAGES } from "../../constants/messages.js";
import { TRIP_TYPES } from "../../constants/trip/tripTypes.js";
import { TRIP_STATUSES } from "../../constants/trip/tripStatuses.js";

import { ApiError } from "../../utils/ApiError.js";

import userService from "../user/user.service.js";
import tripService from "../trip/trip.service.js";

import orderRepository from "./order.repository.js";
import orderTrackingLogRepository from "./orderTrackingLog.repository.js";
import orderAccess from "./order.access.js";
import orderNotificationService from "./orderNotification.service.js";

const ensureOrderAccess = async (
  orderId,
  requireNotDeleted = true,
  user = null,
  session = null,
) => {
  const order = await orderRepository.findById(orderId, session);
  const validatedOrder = orderAccess.validateOrder(order, requireNotDeleted);
  orderAccess.checkOrderOwnership(validatedOrder, user);
  await orderAccess.assertOrderWarehouseAccess(validatedOrder, user);
  return validatedOrder;
};

/**
 * Appends an order tracking log and atomically transitions the order's status with transition and concurrency guards.
 *
 * @param {Object} payload - Tracking log creation payload.
 * @param {string} payload.orderId - ID of the order being tracked.
 * @param {string} [payload.tripId] - Optional trip ID (when provided, must match the order's currently assigned trip).
 * @param {string} payload.status - Target order status to record in the tracking log and apply to the order.
 * @param {number} [payload.latitude] - Optional GPS latitude.
 * @param {number} [payload.longitude] - Optional GPS longitude.
 * @param {string} [payload.address] - Optional location address.
 * @param {string} [payload.notes] - Optional tracking notes.
 * @param {string} [payload.changedBy] - Optional user ID of the actor making the status change.
 * @param {string} [payload.warehouseId] - Optional warehouse ID to update on the order.
 * @param {string} [payload.expectedStatus] - Optional optimistic precondition for the order's current status.
 * @param {string} [payload.expectedWarehouseId] - Optional optimistic precondition for the order's current warehouse.
 * @param {Object|null} [payload.session=null] - Optional MongoDB session; when omitted, an internal transaction is started and committed.
 * @param {Object|null} [payload.user=null] - Optional authenticated actor; when present, user-facing transition guards are enforced.
 * @param {boolean} [payload.allowPickupConfirmation=false] - Allows user-initiated transition to `PICKED_UP` (set by `confirmPickup`).
 * @param {boolean} [payload.clearTrip=false] - When true, clears `tripId` (`null`) on the order during the update.
 * @param {string|null} [payload.notificationEvent=null] - Optional custom notification event key (e.g., `"PICKUP_FAILED"`).
 *
 * @returns {Promise<Object>} Newly created `orderTrackingLog` document.
 *
 * @description
 * Business Logic:
 * - Verifies order existence and actor access via `ensureOrderAccess`, and validates optional `expectedStatus` and `expectedWarehouseId` preconditions (`409` if stale).
 * - When called with `user`, blocks direct `STORED` transitions (must use warehouse receipt), blocks direct `PICKED_UP` without `allowPickupConfirmation`, and validates status changes against `TRACKING_STATUS_TRANSITIONS`.
 * - Rejects if `tripId` does not match the order's assigned trip; validates `changedBy` user and `tripId` existence when provided.
 * - On `PICKED_UP`, sets `pickedUpAt` (if unset) and resets `deliveryAttempts` to `0`; clears `tripId` if `clearTrip` is true.
 * - Guards the order update with current `status`, `deletedAt: null`, optional `expectedWarehouseId`, and `assignedTripId` (`409` on concurrent change).
 *
 * Side Effects:
 * - Inside either the caller's `session` or an internal MongoDB transaction, inserts an `orderTrackingLog` document and updates the order's `status` (plus optional `warehouseId`, `pickedUpAt`, `deliveryAttempts`, `tripId`).
 * - When managing an internal transaction, sends an order status change notification via `orderNotificationService.notifyOrderStatusChanged` after commit.
 *
 * @throws {ApiError} 400 - Direct `STORED`/`PICKED_UP` transition not allowed, `tripId` mismatches assigned trip, or invalid status transition.
 * @throws {ApiError} 403 - Actor lacks ownership or warehouse access to the order/trip.
 * @throws {ApiError} 404 - Order, `changedBy` user, or `tripId` not found.
 * @throws {ApiError} 409 - Order status, warehouse, or trip assignment changed concurrently.
 */
const create = async ({
  orderId,
  tripId,
  status,
  latitude,
  longitude,
  address,
  notes,
  changedBy,
  warehouseId,
  expectedStatus,
  expectedWarehouseId,
  session = null,
  user = null,
  allowPickupConfirmation = false,
  clearTrip = false,
  notificationEvent = null,
}) => {
  const order = await ensureOrderAccess(orderId, true, user, session);
  const assignedTripId = order.tripId?._id || order.tripId;
  const currentWarehouseId = (
    order.warehouseId?._id || order.warehouseId
  )?.toString();
  const expectedWarehouseIdString = (
    expectedWarehouseId?._id || expectedWarehouseId
  )?.toString();

  if (
    (expectedStatus !== undefined && order.status !== expectedStatus) ||
    (expectedWarehouseId !== undefined &&
      currentWarehouseId !== expectedWarehouseIdString)
  ) {
    throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
  }

  if (user && status === ORDER_STATUSES.STORED) {
    throw new ApiError(400, ORDER_MESSAGES.STORAGE_REQUIRES_RECEIPT);
  }

  if (user && status === ORDER_STATUSES.PICKED_UP && !allowPickupConfirmation) {
    throw new ApiError(400, ORDER_MESSAGES.PICKUP_CONFIRMATION_REQUIRED);
  }

  if (
    tripId &&
    (!assignedTripId || tripId.toString() !== assignedTripId.toString())
  ) {
    throw new ApiError(400, ORDER_MESSAGES.ORDER_ALREADY_ASSIGNED);
  }

  if (
    user &&
    status !== order.status &&
    !TRACKING_STATUS_TRANSITIONS[order.status]?.includes(status)
  ) {
    throw new ApiError(
      400,
      ORDER_MESSAGES.INVALID_TRACKING_STATUS_TRANSITION(order.status, status),
    );
  }

  if (changedBy) {
    await userService.getById(changedBy);
  }

  if (tripId) {
    await tripService.getById(tripId, false, user);
  }

  const isInternalSession = !session;
  const dbSession = session || (await mongoose.startSession());
  if (isInternalSession) {
    dbSession.startTransaction();
  }

  try {
    const trackingLog = await orderTrackingLogRepository.create(
      {
        orderId,
        tripId: tripId || order.tripId?._id || order.tripId,
        status,
        latitude,
        longitude,
        address,
        notes,
        changedBy,
      },
      dbSession,
    );

    const updatePayload = { status };
    if (warehouseId !== undefined) {
      updatePayload.warehouseId = warehouseId;
    }

    if (status === ORDER_STATUSES.PICKED_UP) {
      if (!order.pickedUpAt) {
        updatePayload.pickedUpAt = new Date();
      }
      updatePayload.deliveryAttempts = 0;
    }

    if (clearTrip) {
      updatePayload.tripId = null;
    }

    const updatedOrder = await orderRepository.updateById(
      orderId,
      updatePayload,
      dbSession,
      {
        status: order.status,
        deletedAt: null,
        ...(expectedWarehouseId !== undefined
          ? { warehouseId: expectedWarehouseId }
          : {}),
        ...(assignedTripId ? { tripId: assignedTripId } : {}),
      },
    );
    if (!updatedOrder) {
      throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
    }

    if (isInternalSession) {
      await dbSession.commitTransaction();

      await orderNotificationService.notifyOrderStatusChanged(
        updatedOrder,
        order.status,
        status,
        user,
        {
          event: notificationEvent,
          notes,
          eventKey:
            status === ORDER_STATUSES.FAILED || notificationEvent
              ? String(trackingLog._id)
              : null,
        },
      );
    }

    return trackingLog;
  } catch (error) {
    if (isInternalSession) {
      await dbSession.abortTransaction();
    }
    throw error;
  } finally {
    if (isInternalSession) {
      dbSession.endSession();
    }
  }
};

/**
 * Confirms the pickup outcome (`PICKED_UP` or `FAILED`) for an order on an in-progress pickup or direct trip.
 *
 * @param {Object} payload - Pickup confirmation payload.
 * @param {string} payload.orderId - ID of the order being picked up.
 * @param {string} payload.outcome - Pickup result (`ORDER_STATUSES.PICKED_UP` or `ORDER_STATUSES.FAILED`).
 * @param {string} [payload.notes=""] - Optional driver notes (prefixed on pickup failure).
 * @param {string} payload.changedBy - User ID recording the pickup confirmation.
 * @param {Object} payload.user - Authenticated actor performing confirmation.
 * @param {Object|null} [payload.session=null] - Optional MongoDB session forwarded to `create`.
 *
 * @returns {Promise<Object>} Newly created `orderTrackingLog` document returned by `create`.
 *
 * @description
 * Business Logic:
 * - Verifies order existence and actor access via `ensureOrderAccess`.
 * - Requires the order to belong to a `PICKUP` or `DIRECT` trip whose status is `IN_PROGRESS`, and requires the order status to be `DRIVER_ASSIGNED` or `PICKUP_SCHEDULED`.
 * - Transitions status to `PICKED_UP` (with `allowPickupConfirmation: true`) on success, or keeps `order.status` unchanged with `"PICKUP_FAILED"` notification event and prefixed failure notes on failure.
 * - Delegates atomic tracking-log creation, order update, and notification to `create`.
 *
 * Side Effects:
 * - Creates an `orderTrackingLog` entry, updates the order (`status`, `pickedUpAt`, `deliveryAttempts` on `PICKED_UP`), and dispatches status/pickup-failed notifications (when `session` is null) via `create`.
 *
 * @throws {ApiError} 400 - Order is not on a `PICKUP`/`DIRECT` trip, trip is not `IN_PROGRESS`, or order status is not pickup-ready.
 * @throws {ApiError} 403 - Actor lacks access to the order or trip.
 * @throws {ApiError} 404 - Order, trip, or `changedBy` user not found.
 * @throws {ApiError} 409 - Order state changed concurrently before pickup confirmation applied.
 */
const confirmPickup = async ({
  orderId,
  outcome,
  notes = "",
  changedBy,
  user,
  session = null,
}) => {
  const order = await ensureOrderAccess(orderId, true, user);
  const trip = order.tripId;

  if (!trip || ![TRIP_TYPES.PICKUP, TRIP_TYPES.DIRECT].includes(trip.type)) {
    throw new ApiError(400, ORDER_MESSAGES.PICKUP_TRIP_REQUIRED);
  }

  if (trip.status !== TRIP_STATUSES.IN_PROGRESS) {
    throw new ApiError(400, ORDER_MESSAGES.PICKUP_TRIP_NOT_IN_PROGRESS);
  }

  if (
    ![ORDER_STATUSES.DRIVER_ASSIGNED, ORDER_STATUSES.PICKUP_SCHEDULED].includes(
      order.status,
    )
  ) {
    throw new ApiError(
      400,
      ORDER_MESSAGES.PICKUP_ORDER_STATUS_INVALID(order.status),
    );
  }

  const status =
    outcome === ORDER_STATUSES.PICKED_UP
      ? ORDER_STATUSES.PICKED_UP
      : order.status;
  const trackingNotes =
    outcome === ORDER_STATUSES.FAILED ? `Lấy hàng thất bại: ${notes}` : notes;

  return create({
    orderId,
    tripId: trip._id,
    status,
    notes: trackingNotes,
    changedBy,
    user,
    expectedStatus: order.status,
    session,
    allowPickupConfirmation: outcome === ORDER_STATUSES.PICKED_UP,
    notificationEvent:
      outcome === ORDER_STATUSES.FAILED ? "PICKUP_FAILED" : null,
  });
};

const getByOrderId = async ({
  orderId,
  page = 1,
  limit = 20,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  await ensureOrderAccess(orderId, false, user);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;

  const [logs, total] = await Promise.all([
    orderTrackingLogRepository.findByOrderId(orderId, {
      skip,
      limit: limitNumber,
      sort,
    }),
    orderTrackingLogRepository.countByOrderId(orderId),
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

const getLatestByOrderId = async ({ orderId, user = null }) => {
  await ensureOrderAccess(orderId, false, user);

  const log = await orderTrackingLogRepository.getLatestByOrderId(orderId);
  if (!log) {
    throw new ApiError(404, ORDER_MESSAGES.TRACKING_NOT_FOUND);
  }

  return log;
};

const getPublicByCode = async (orderCode) => {
  const order = await orderRepository.findByCode(orderCode);
  const validatedOrder = orderAccess.validateOrder(order, true);

  const trackingLogs = await orderTrackingLogRepository.findPublicByOrderId(
    validatedOrder._id,
    {
      skip: 0,
      limit: 100,
      sort: { createdAt: 1 },
    },
  );

  return {
    orderCode: validatedOrder.orderCode,
    status: validatedOrder.status,
    weight: validatedOrder.weight,
    volume: validatedOrder.volume,
    type: validatedOrder.type,
    deliveredAt: validatedOrder.deliveredAt,
    createdAt: validatedOrder.createdAt,
    trackingLogs,
  };
};

export default {
  create,
  confirmPickup,
  getByOrderId,
  getLatestByOrderId,
  getPublicByCode,
};
