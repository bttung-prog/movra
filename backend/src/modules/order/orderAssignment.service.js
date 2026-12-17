import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import { SHIPPING_MODES } from "../../constants/pricing/shippingModes.js";
import { TRIP_TYPES } from "../../constants/trip/tripTypes.js";
import {
  ASSIGNABLE_TRIP_STATUSES,
  TRIP_STATUSES,
} from "../../constants/trip/tripStatuses.js";
import {
  ORDER_STATUSES,
  PICKUP_ASSIGNABLE_ORDER_STATUSES,
} from "../../constants/order/orderStatuses.js";
import {
  ORDER_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";
import { CM3_PER_M3 } from "../../constants/pricing/pricingUnits.js";
import { DIRECT_ROUTE_MATCH_TOLERANCE_KM } from "../../constants/route/routeMatching.js";

import { ApiError } from "../../utils/ApiError.js";
import { getActorUserId } from "../../utils/actor.util.js";
import {
  calculateHaversineDistanceKm,
  hasValidCoordinates,
} from "../../utils/distance.util.js";

import tripService from "../trip/trip.service.js";
import tripNotificationService from "../trip/tripNotification.service.js";

import orderRepository from "./order.repository.js";
import orderTrackingLogRepository from "./orderTrackingLog.repository.js";
import orderAccess from "./order.access.js";

const getTripLoadMetrics = async (
  tripId,
  excludeOrderIds = [],
  session = null,
) => {
  if (!tripId) {
    return { totalWeight: 0, totalVolumeCm3: 0, count: 0 };
  }

  const orders = await orderRepository.findLoadsByTripId(tripId, session);
  const excludeSet = new Set(
    (excludeOrderIds || []).map((id) => id?.toString()),
  );

  return orders.reduce(
    (acc, order) => {
      if (!excludeSet.has(order._id?.toString())) {
        const quantity = Number(order.quantity) || 1;

        acc.totalWeight += (Number(order.weight) || 0) * quantity;
        acc.totalVolumeCm3 += (Number(order.volume) || 0) * quantity;
        acc.count += 1;
      }
      return acc;
    },
    { totalWeight: 0, totalVolumeCm3: 0, count: 0 },
  );
};

/**
 * Validates that assigning candidate orders to a trip does not exceed its vehicle's weight or volume capacity.
 *
 * @param {Object} trip - Trip document with populated `vehicleId` containing optional `capacityWeight` (kg) and `capacityVolume` (m3).
 * @param {Array<Object>} [candidateOrders=[]] - Orders being added or validated against the trip's remaining capacity.
 * @param {Object|null} [session=null] - Optional MongoDB session for reading current trip loads inside a transaction.
 *
 * @returns {Promise<void>} Resolves when capacity constraints are satisfied or no capacity limits are configured.
 *
 * @description
 * Business Logic:
 * - Exits early if the trip's vehicle is unpopulated or has neither a positive `capacityWeight` nor a positive `capacityVolume`.
 * - Aggregates existing load metrics on the trip while excluding `candidateOrders` IDs to avoid double-counting orders already on the trip.
 * - Adds candidate orders' weighted totals (`weight * quantity` and `volume * quantity`), rounds to 2 decimal places, and converts volume from `cm³` to `m³`.
 * - Rejects if projected total weight exceeds `vehicle.capacityWeight` or projected total volume exceeds `vehicle.capacityVolume`.
 *
 * Side Effects:
 * - None (read-only database query for existing trip loads).
 *
 * @throws {ApiError} 400 - Projected weight exceeds `vehicle.capacityWeight` or projected volume exceeds `vehicle.capacityVolume`.
 */
const assertTripCapacity = async (
  trip,
  candidateOrders = [],
  session = null,
) => {
  const vehicle = trip?.vehicleId;
  const hasCapacityLimit =
    vehicle &&
    typeof vehicle === "object" &&
    ((typeof vehicle.capacityWeight === "number" &&
      vehicle.capacityWeight > 0) ||
      (typeof vehicle.capacityVolume === "number" &&
        vehicle.capacityVolume > 0));

  if (!hasCapacityLimit) {
    return;
  }

  const candidateOrderIds = candidateOrders
    .map((o) => {
      if (o?._id) return o._id.toString();
      if (typeof o === "string") return o;
      return null;
    })
    .filter(Boolean);

  const existingMetrics = await getTripLoadMetrics(
    trip._id || trip.id,
    candidateOrderIds,
    session,
  );

  const newWeight = candidateOrders.reduce(
    (sum, o) => sum + (Number(o.weight) || 0) * (Number(o.quantity) || 1),
    0,
  );
  const newVolumeCm3 = candidateOrders.reduce(
    (sum, o) => sum + (Number(o.volume) || 0) * (Number(o.quantity) || 1),
    0,
  );

  const totalWeight =
    Math.round((existingMetrics.totalWeight + newWeight) * 100) / 100;
  const totalVolumeCm3 =
    Math.round((existingMetrics.totalVolumeCm3 + newVolumeCm3) * 100) / 100;
  const totalVolumeM3 = totalVolumeCm3 / CM3_PER_M3;

  if (
    typeof vehicle.capacityWeight === "number" &&
    vehicle.capacityWeight > 0 &&
    totalWeight > vehicle.capacityWeight
  ) {
    throw new ApiError(
      400,
      ORDER_MESSAGES.EXCEED_VEHICLE_WEIGHT(totalWeight, vehicle.capacityWeight),
    );
  }

  if (
    typeof vehicle.capacityVolume === "number" &&
    vehicle.capacityVolume > 0 &&
    totalVolumeM3 > vehicle.capacityVolume
  ) {
    throw new ApiError(
      400,
      ORDER_MESSAGES.EXCEED_VEHICLE_VOLUME(
        Number(totalVolumeM3.toFixed(2)),
        vehicle.capacityVolume,
      ),
    );
  }
};

const countByTripId = (tripId, session = null) => {
  return orderRepository.countByTripId(tripId, session);
};

const countByTripIds = (tripIds = [], session = null) => {
  return orderRepository.countByTripIds(tripIds, session);
};

const loadTripsByIds = async (tripIds = [], session = null) => {
  const uniqueTripIds = Array.from(
    new Set(
      (tripIds || []).map((tripId) => tripId?.toString()).filter(Boolean),
    ),
  );
  if (uniqueTripIds.length === 0) {
    return new Map();
  }

  const trips = await tripService.getByIds(uniqueTripIds, session);
  return new Map(trips.map((trip) => [trip._id.toString(), trip]));
};

const countRouteMismatchesByTripId = (tripId, routeId) => {
  return orderRepository.countRouteMismatchesByTripId(tripId, routeId);
};

/**
 * Validates that a `DIRECT` order's pickup and delivery coordinates fall within tolerance of the trip route's origin and destination.
 *
 * @param {Object} order - Order document containing `pickupLocation` and `deliveryLocation` coordinates.
 * @param {Object} trip - Trip document containing `type` and populated `routeId` (`origin`, `destination`).
 *
 * @returns {void} Returns normally when the trip is not `DIRECT` or both endpoints match within tolerance.
 *
 * @description
 * Business Logic:
 * - No-ops for non-`DIRECT` trips.
 * - Requires valid GPS coordinates on both the order (`pickupLocation`, `deliveryLocation`) and the trip's route (`origin`, `destination`).
 * - Computes Haversine distances for pickup-to-origin and delivery-to-destination and ensures neither exceeds `DIRECT_ROUTE_MATCH_TOLERANCE_KM`.
 *
 * Side Effects:
 * - None (pure in-memory validation).
 *
 * @throws {ApiError} 400 - Missing order/route coordinates or pickup/delivery distance exceeds `DIRECT_ROUTE_MATCH_TOLERANCE_KM`.
 */
const assertDirectOrderMatchesRoute = (order, trip) => {
  if (trip?.type !== TRIP_TYPES.DIRECT) return;

  const pickupLocation = order.pickupLocation;
  const deliveryLocation = order.deliveryLocation;

  if (
    !hasValidCoordinates(pickupLocation) ||
    !hasValidCoordinates(deliveryLocation)
  ) {
    throw new ApiError(400, ORDER_MESSAGES.DIRECT_ORDER_LOCATIONS_REQUIRED);
  }

  const routeOrigin = trip.routeId?.origin;
  const routeDestination = trip.routeId?.destination;

  if (
    !hasValidCoordinates(routeOrigin) ||
    !hasValidCoordinates(routeDestination)
  ) {
    throw new ApiError(400, ORDER_MESSAGES.DIRECT_ROUTE_LOCATION_MISMATCH);
  }

  const pickupGapKm = calculateHaversineDistanceKm(pickupLocation, routeOrigin);
  const deliveryGapKm = calculateHaversineDistanceKm(
    deliveryLocation,
    routeDestination,
  );

  if (
    pickupGapKm > DIRECT_ROUTE_MATCH_TOLERANCE_KM ||
    deliveryGapKm > DIRECT_ROUTE_MATCH_TOLERANCE_KM
  ) {
    throw new ApiError(400, ORDER_MESSAGES.DIRECT_ROUTE_LOCATION_MISMATCH);
  }
};

const getByTripId = async ({
  tripId,
  page = 1,
  limit = 20,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  const trip = await tripService.getById(tripId, false, user);
  orderAccess.assertDriverAssignedToTrip(trip, user);

  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 20);
  const skip = (pageNumber - 1) * limitNumber;

  const [orders, total] = await Promise.all([
    orderRepository.findByTripId(tripId, {
      skip,
      limit: limitNumber,
      sort,
    }),
    orderRepository.countByTripId(tripId),
  ]);

  return {
    data: orders,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const validateVehicleCapacityForTrip = async (
  tripId,
  vehicle,
  session = null,
) => {
  if (!tripId || !vehicle) return;
  await assertTripCapacity({ _id: tripId, vehicleId: vehicle }, [], session);
};

/**
 * Transitions all `CREATED` orders on a `PICKUP` or `DIRECT` trip to `DRIVER_ASSIGNED` once a driver and vehicle are dispatched.
 *
 * @param {Object} params - Assignment update parameters.
 * @param {Object} params.trip - Trip document (requires `_id` and `type`; optionally `tripCode`).
 * @param {Object|null} [params.actor=null] - Authenticated actor recorded as `changedBy` in tracking logs.
 * @param {Object|null} [params.session=null] - Optional MongoDB session for running inside a caller's transaction.
 *
 * @returns {Promise<{ updatedCount: number, statusChanges: Array<{ order: Object, oldStatus: string, newStatus: string }> }>} Count and per-order status change metadata for downstream notifications.
 *
 * @description
 * Business Logic:
 * - Applies only to `PICKUP` and `DIRECT` trips; returns zero updates immediately for other trip types or if no `CREATED` orders exist on the trip.
 * - Bulk-updates matching non-deleted `CREATED` orders to `DRIVER_ASSIGNED` and writes a tracking log entry per updated order.
 *
 * Side Effects:
 * - Bulk-updates matching orders' `status` to `DRIVER_ASSIGNED` and bulk-inserts `orderTrackingLog` documents in the database (within `session` if provided).
 */
const markPendingTripOrdersDriverAssigned = async ({
  trip,
  actor = null,
  session = null,
}) => {
  const tripId = trip?._id || trip;
  const tripType = trip?.type;
  if (!tripId || ![TRIP_TYPES.PICKUP, TRIP_TYPES.DIRECT].includes(tripType)) {
    return { updatedCount: 0, statusChanges: [] };
  }

  const pendingOrders = await orderRepository.findRawByFilter(
    {
      tripId,
      status: ORDER_STATUSES.CREATED,
      deletedAt: null,
    },
    session,
  );

  if (pendingOrders.length === 0) {
    return { updatedCount: 0, statusChanges: [] };
  }

  const orderIds = pendingOrders.map((order) => order._id);
  await orderRepository.updateMany(
    {
      _id: { $in: orderIds },
      tripId,
      status: ORDER_STATUSES.CREATED,
    },
    { status: ORDER_STATUSES.DRIVER_ASSIGNED },
    session,
  );

  await orderTrackingLogRepository.insertMany(
    pendingOrders.map((order) => ({
      orderId: order._id,
      tripId,
      status: ORDER_STATUSES.DRIVER_ASSIGNED,
      notes: `Chuyến ${trip.tripCode || tripId} đã được điều động tài xế và phương tiện`,
      changedBy: getActorUserId(actor),
    })),
    session,
  );

  return {
    updatedCount: pendingOrders.length,
    statusChanges: pendingOrders.map((order) => ({
      order,
      oldStatus: order.status,
      newStatus: ORDER_STATUSES.DRIVER_ASSIGNED,
    })),
  };
};

/**
 * Assigns one or more orders to a trip with full eligibility, routing, capacity, and concurrency validation.
 *
 * @param {Object} payload - Order assignment payload.
 * @param {string} payload.tripId - ID of the target trip.
 * @param {Array<string>} [payload.orderIds=[]] - IDs of orders to assign to the trip.
 * @param {Object|null} [user=null] - Authenticated actor performing the assignment (used for access checks, tracking logs, and notifications).
 *
 * @returns {Promise<{ assignedCount: number, tripId: string }>} Summary containing the assigned order count and trip ID.
 *
 * @description
 * Business Logic:
 * - Validates the trip is in an assignable status (`ASSIGNABLE_TRIP_STATUSES`) and that all requested `orderIds` exist.
 * - Enforces order-to-trip compatibility: `DIRECT` trips accept only a single `DIRECT` order in pickup-assignable status (with `totalOrder === 0`); non-`DIRECT` trips reject `DIRECT` orders (`PICKUP` requires pickup-assignable statuses; `TRANSFER`/`DELIVERY` require `STORED`).
 * - Verifies warehouse access, ensures orders are not assigned to a different trip, validates route match for `TRANSFER` trips, enforces `DIRECT` coordinate tolerance, checks `destinationWarehouseId` match for `DELIVERY` trips, validates dispatcher warehouse references, and checks vehicle capacity.
 * - Re-loads and re-validates trip, orders, rules, and capacity inside a MongoDB transaction to eliminate TOCTOU races.
 * - Updates `STORED` orders' `tripId`/`warehouseId` and updates pickup orders (also transitioning to `DRIVER_ASSIGNED` when `trip.status === PLANNED`) with conditional filters (`409` on modified-count mismatch).
 *
 * Side Effects:
 * - Runs a MongoDB transaction that updates assigned orders, bulk-inserts `orderTrackingLog` entries, and syncs `trip.totalOrder` via `tripService.syncTotalOrder`.
 * - After commit, notifies the trip's assigned driver (if present) via `tripNotificationService.notifyTripOrdersUpdated`.
 *
 * @throws {ApiError} 400 - Trip not assignable, order/trip type or status mismatch, `DIRECT` trip exceeds 1 order, route/warehouse/delivery-destination mismatch, or vehicle capacity exceeded.
 * @throws {ApiError} 403 - Actor lacks trip/order warehouse access, or dispatcher assigns an order lacking warehouse/trip reference.
 * @throws {ApiError} 404 - Trip or one or more orders not found.
 * @throws {ApiError} 409 - Order is already assigned to another trip or was concurrently modified during assignment.
 */
const assignOrdersToTrip = async ({ tripId, orderIds = [] }, user = null) => {
  const trip = await tripService.getById(tripId, true, user);
  if (!ASSIGNABLE_TRIP_STATUSES.includes(trip.status)) {
    throw new ApiError(400, ORDER_MESSAGES.TRIP_NOT_PLANNED);
  }

  const tripWarehouseId = trip.warehouseId?._id || trip.warehouseId;

  const orders = await orderRepository.findByIds(orderIds);
  if (orders.length !== orderIds.length) {
    throw new ApiError(404, ORDER_MESSAGES.ORDERS_NOT_FOUND);
  }

  const isOrderAssignable = (order, targetTrip) => {
    const isDirectOrder = order.shippingMode === SHIPPING_MODES.DIRECT;

    if (targetTrip.type === TRIP_TYPES.DIRECT) {
      return (
        isDirectOrder && PICKUP_ASSIGNABLE_ORDER_STATUSES.includes(order.status)
      );
    }

    if (isDirectOrder) {
      return false;
    }

    return targetTrip.type === TRIP_TYPES.PICKUP
      ? PICKUP_ASSIGNABLE_ORDER_STATUSES.includes(order.status)
      : order.status === ORDER_STATUSES.STORED;
  };
  const invalidOrder = orders.find((order) => !isOrderAssignable(order, trip));
  if (invalidOrder) {
    throw new ApiError(400, ORDER_MESSAGES.ORDER_TRIP_TYPE_MISMATCH);
  }

  if (
    trip.type === TRIP_TYPES.DIRECT &&
    (orders.length > 1 || Number(trip.totalOrder || 0) > 0)
  ) {
    throw new ApiError(400, ORDER_MESSAGES.DIRECT_TRIP_SINGLE_ORDER);
  }

  const orderTripIds = orders
    .map((order) => order.tripId?._id || order.tripId)
    .filter(Boolean);
  const tripsById = await loadTripsByIds(orderTripIds);

  for (const order of orders) {
    await orderAccess.assertOrderWarehouseAccess(order, user, { tripsById });

    const assignedTripId = order.tripId?._id || order.tripId;
    if (assignedTripId && assignedTripId.toString() !== tripId.toString()) {
      throw new ApiError(409, ORDER_MESSAGES.ORDER_ALREADY_ASSIGNED);
    }

    const orderRouteId = order.routeId?._id || order.routeId;
    const tripRouteId = trip.routeId?._id || trip.routeId;
    if (
      trip.type === TRIP_TYPES.TRANSFER &&
      (!orderRouteId || orderRouteId.toString() !== tripRouteId?.toString())
    ) {
      throw new ApiError(400, ORDER_MESSAGES.ROUTE_TRIP_MISMATCH);
    }

    const orderWarehouseId = order.warehouseId?._id || order.warehouseId;
    if (
      orderWarehouseId &&
      orderWarehouseId.toString() !== tripWarehouseId?.toString()
    ) {
      throw new ApiError(400, WAREHOUSE_MESSAGES.ACCESS_DENIED);
    }

    assertDirectOrderMatchesRoute(order, trip);

    const orderDestinationWarehouseId =
      order.destinationWarehouseId?._id || order.destinationWarehouseId;
    if (
      trip.type === TRIP_TYPES.DELIVERY &&
      orderDestinationWarehouseId &&
      tripWarehouseId &&
      orderDestinationWarehouseId.toString() !== tripWarehouseId.toString()
    ) {
      throw new ApiError(400, ORDER_MESSAGES.TRANSFER_REQUIRED_BEFORE_DELIVERY);
    }
  }

  if (user?.role === ROLES.DISPATCHER) {
    for (const order of orders) {
      if (!order.warehouseId && !order.tripId) {
        throw new ApiError(403, WAREHOUSE_MESSAGES.INVALID_WAREHOUSE_REF);
      }
    }
  }

  await assertTripCapacity(trip, orders);

  const storedOrderIds = orders
    .filter((o) => o.status === ORDER_STATUSES.STORED)
    .map((o) => o._id);

  const pickupOrderIds = orders
    .filter((o) => o.status !== ORDER_STATUSES.STORED)
    .map((o) => o._id);

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const currentTrip = await tripService.getById(tripId, true, user, session);
    if (!ASSIGNABLE_TRIP_STATUSES.includes(currentTrip.status)) {
      throw new ApiError(400, ORDER_MESSAGES.TRIP_NOT_PLANNED);
    }
    const currentTripWarehouseId =
      currentTrip.warehouseId?._id || currentTrip.warehouseId;
    const currentTripRouteId = currentTrip.routeId?._id || currentTrip.routeId;
    const currentOrders = await orderRepository.findByIds(orderIds, session);
    if (currentOrders.length !== orderIds.length) {
      throw new ApiError(404, ORDER_MESSAGES.ORDERS_NOT_FOUND);
    }

    if (
      currentTrip.type === TRIP_TYPES.DIRECT &&
      (currentOrders.length > 1 || Number(currentTrip.totalOrder || 0) > 0)
    ) {
      throw new ApiError(400, ORDER_MESSAGES.DIRECT_TRIP_SINGLE_ORDER);
    }
    const currentOrderTripIds = currentOrders
      .map((order) => order.tripId?._id || order.tripId)
      .filter(Boolean);
    const currentTripsById = await loadTripsByIds(currentOrderTripIds, session);

    for (const order of currentOrders) {
      await orderAccess.assertOrderWarehouseAccess(order, user, {
        tripsById: currentTripsById,
      });
      if (!isOrderAssignable(order, currentTrip)) {
        throw new ApiError(400, ORDER_MESSAGES.ORDER_TRIP_TYPE_MISMATCH);
      }

      const currentAssignedTripId = order.tripId?._id || order.tripId;
      if (
        currentAssignedTripId &&
        currentAssignedTripId.toString() !== tripId.toString()
      ) {
        throw new ApiError(409, ORDER_MESSAGES.ORDER_ALREADY_ASSIGNED);
      }

      const currentOrderRouteId = order.routeId?._id || order.routeId;
      if (
        currentTrip.type === TRIP_TYPES.TRANSFER &&
        (!currentOrderRouteId ||
          currentOrderRouteId.toString() !== currentTripRouteId?.toString())
      ) {
        throw new ApiError(400, ORDER_MESSAGES.ROUTE_TRIP_MISMATCH);
      }

      const currentOrderWarehouseId =
        order.warehouseId?._id || order.warehouseId;
      if (
        currentOrderWarehouseId &&
        currentOrderWarehouseId.toString() !==
          currentTripWarehouseId?.toString()
      ) {
        throw new ApiError(400, WAREHOUSE_MESSAGES.ACCESS_DENIED);
      }

      assertDirectOrderMatchesRoute(order, currentTrip);

      const currentOrderDestinationWarehouseId =
        order.destinationWarehouseId?._id || order.destinationWarehouseId;
      if (
        currentTrip.type === TRIP_TYPES.DELIVERY &&
        currentOrderDestinationWarehouseId &&
        currentTripWarehouseId &&
        currentOrderDestinationWarehouseId.toString() !==
          currentTripWarehouseId.toString()
      ) {
        throw new ApiError(
          400,
          ORDER_MESSAGES.TRANSFER_REQUIRED_BEFORE_DELIVERY,
        );
      }
    }

    await assertTripCapacity(currentTrip, currentOrders, session);

    if (storedOrderIds.length > 0) {
      const result = await orderRepository.updateMany(
        {
          _id: { $in: storedOrderIds },
          status: ORDER_STATUSES.STORED,
          $or: [{ tripId: null }, { tripId }],
        },
        { tripId, warehouseId: currentTripWarehouseId },
        session,
      );
      if (result.modifiedCount !== storedOrderIds.length) {
        throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
      }
    }

    const hasAssignedDriver = currentTrip.status === TRIP_STATUSES.PLANNED;

    if (pickupOrderIds.length > 0) {
      const pickupUpdate = hasAssignedDriver
        ? {
            tripId,
            status: ORDER_STATUSES.DRIVER_ASSIGNED,
            warehouseId: currentTripWarehouseId,
          }
        : {
            tripId,
            warehouseId: currentTripWarehouseId,
          };

      const result = await orderRepository.updateMany(
        {
          _id: { $in: pickupOrderIds },
          status: { $in: PICKUP_ASSIGNABLE_ORDER_STATUSES },
          $or: [{ tripId: null }, { tripId }],
        },
        pickupUpdate,
        session,
      );
      if (result.modifiedCount !== pickupOrderIds.length) {
        throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
      }
    }

    const trackingLogs = currentOrders.map((order) => ({
      orderId: order._id,
      tripId,
      status:
        order.status === ORDER_STATUSES.STORED
          ? ORDER_STATUSES.STORED
          : hasAssignedDriver
            ? ORDER_STATUSES.DRIVER_ASSIGNED
            : order.status,
      notes: hasAssignedDriver
        ? `Đơn hàng được gán vào chuyến ${currentTrip.tripCode || tripId}`
        : `Đơn hàng được gán vào chuyến ${currentTrip.tripCode || tripId} (chờ điều động đội xe)`,
      changedBy: getActorUserId(user),
    }));
    await orderTrackingLogRepository.insertMany(trackingLogs, session);

    await tripService.syncTotalOrder(tripId, session);

    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }

  if (trip.driverId) {
    await tripNotificationService.notifyTripOrdersUpdated({
      trip,
      driver: trip.driverId,
      actor: user,
      orderCount: orderIds.length,
      action: "assigned",
    });
  }

  return { assignedCount: orderIds.length, tripId };
};

const isResolvedOrderReleasable = (trip, order) =>
  [TRIP_STATUSES.COMPLETED, TRIP_STATUSES.CANCELLED].includes(trip.status) &&
  (trip.type === TRIP_TYPES.PICKUP
    ? [
        ORDER_STATUSES.CREATED,
        ORDER_STATUSES.DRIVER_ASSIGNED,
        ORDER_STATUSES.PICKUP_SCHEDULED,
        ORDER_STATUSES.FAILED,
      ].includes(order.status)
    : [
        ORDER_STATUSES.CREATED,
        ORDER_STATUSES.STORED,
        ORDER_STATUSES.FAILED,
        ORDER_STATUSES.RETURNED,
      ].includes(order.status));

/**
 * Detaches one or more orders from their assigned trips, restores appropriate order statuses, and syncs trip counts.
 *
 * @param {Object} payload - Order unassignment payload.
 * @param {Array<string>} [payload.orderIds=[]] - IDs of orders to unassign from their current trips.
 * @param {Object|null} [user=null] - Authenticated actor performing the unassignment.
 *
 * @returns {Promise<{ unassignedCount: number }>} Count of unassigned orders.
 *
 * @description
 * Business Logic:
 * - Loads all requested orders and verifies none are missing, all are currently assigned to a trip, and the actor has access to both each order's warehouse and its assigned trip.
 * - Allows unassigning only when the trip is in `ASSIGNABLE_TRIP_STATUSES` or the order is releasable from a `COMPLETED`/`CANCELLED` trip (`isResolvedOrderReleasable`), and the order is in a detachable status (`CREATED`, `STORED`, `DRIVER_ASSIGNED`, `PICKUP_SCHEDULED`, `FAILED`, `RETURNED`).
 * - Inside a MongoDB transaction, re-validates trip access/status and computes each order's restored status: `STORED` keeps `STORED`; `FAILED`/`RETURNED` becomes `RETURNED` (if `DIRECT` and picked up), `CREATED` (if `DIRECT` and not picked up), or `STORED` (non-`DIRECT`); other statuses revert to `CREATED`. Backfills `warehouseId` from the trip if missing.
 * - Executes a conditional `bulkWrite` matching `_id`, `tripId`, `status`, and `deletedAt: null` (`409` if `matchedCount` differs).
 *
 * Side Effects:
 * - Runs a MongoDB transaction that bulk-updates orders (`tripId: null`, restored `status`, optional `warehouseId`) and syncs `totalOrder` on every affected trip via `tripService.syncTotalOrders`.
 * - After commit, notifies each affected trip's assigned driver (grouped by trip) via `tripNotificationService.notifyTripOrdersUpdated`.
 *
 * @throws {ApiError} 400 - Order is not assigned to any trip, trip status does not allow unassigning, or order status cannot be unassigned.
 * @throws {ApiError} 403 - Actor lacks warehouse or trip access.
 * @throws {ApiError} 404 - One or more orders (or their trips) not found.
 * @throws {ApiError} 409 - One or more orders were concurrently modified before bulk unassignment completed.
 */
const unassignOrdersFromTrip = async ({ orderIds = [] }, user = null) => {
  const orders = await orderRepository.findByIds(orderIds);
  if (orders.length !== orderIds.length) {
    throw new ApiError(404, ORDER_MESSAGES.ORDERS_NOT_FOUND);
  }

  const assignedTripIds = orders
    .map((order) => order.tripId?._id || order.tripId)
    .filter(Boolean);
  const tripsById = await loadTripsByIds(assignedTripIds);
  const validatedTripIds = new Set();

  for (const order of orders) {
    await orderAccess.assertOrderWarehouseAccess(order, user, { tripsById });
    if (!order.tripId) {
      throw new ApiError(400, ORDER_MESSAGES.ORDER_NOT_ASSIGNED);
    }

    const sourceTripId = order.tripId?._id || order.tripId;
    const trip = tripsById.get(String(sourceTripId));
    if (!validatedTripIds.has(String(sourceTripId))) {
      await tripService.assertTripAccess(trip, user);
      validatedTripIds.add(String(sourceTripId));
    }

    const canReleaseResolvedOrder = isResolvedOrderReleasable(trip, order);
    if (
      !ASSIGNABLE_TRIP_STATUSES.includes(trip.status) &&
      !canReleaseResolvedOrder
    ) {
      throw new ApiError(400, ORDER_MESSAGES.TRIP_NOT_PLANNED);
    }

    if (
      ![
        ORDER_STATUSES.CREATED,
        ORDER_STATUSES.STORED,
        ORDER_STATUSES.DRIVER_ASSIGNED,
        ORDER_STATUSES.PICKUP_SCHEDULED,
        ORDER_STATUSES.FAILED,
        ORDER_STATUSES.RETURNED,
      ].includes(order.status)
    ) {
      throw new ApiError(
        400,
        ORDER_MESSAGES.CANNOT_UNASSIGN_ORDER_STATUS(
          order.orderCode,
          order.status,
        ),
      );
    }
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const affectedTripIds = new Map();
    const currentAssignedTripIds = orders
      .map((order) => order.tripId?._id || order.tripId)
      .filter(Boolean);
    const currentTripsById = await loadTripsByIds(
      currentAssignedTripIds,
      session,
    );
    const currentValidatedTripIds = new Set();
    const bulkOps = [];

    for (const order of orders) {
      const sourceTripId = order.tripId?._id || order.tripId;
      const sourceTrip = currentTripsById.get(String(sourceTripId));

      if (!currentValidatedTripIds.has(String(sourceTripId))) {
        await tripService.assertTripAccess(sourceTrip, user);
        currentValidatedTripIds.add(String(sourceTripId));
      }

      const canReleaseResolvedOrder = isResolvedOrderReleasable(
        sourceTrip,
        order,
      );
      if (
        !ASSIGNABLE_TRIP_STATUSES.includes(sourceTrip.status) &&
        !canReleaseResolvedOrder
      ) {
        throw new ApiError(400, ORDER_MESSAGES.TRIP_NOT_PLANNED);
      }

      const tripWarehouseId =
        sourceTrip.warehouseId?._id || sourceTrip.warehouseId;
      const isDirectTrip = sourceTrip.type === TRIP_TYPES.DIRECT;
      const updateData =
        order.status === ORDER_STATUSES.STORED
          ? { tripId: null }
          : [ORDER_STATUSES.FAILED, ORDER_STATUSES.RETURNED].includes(
                order.status,
              )
            ? {
                tripId: null,
                status: isDirectTrip
                  ? order.pickedUpAt
                    ? ORDER_STATUSES.RETURNED
                    : ORDER_STATUSES.CREATED
                  : ORDER_STATUSES.STORED,
              }
            : { tripId: null, status: ORDER_STATUSES.CREATED };
      if (!order.warehouseId) {
        updateData.warehouseId = tripWarehouseId;
      }

      bulkOps.push({
        updateOne: {
          filter: {
            _id: order._id,
            tripId: sourceTripId,
            status: order.status,
            deletedAt: null,
          },
          update: { $set: updateData },
        },
      });

      affectedTripIds.set(sourceTripId.toString(), sourceTripId);
    }

    if (bulkOps.length > 0) {
      const result = await orderRepository.bulkWrite(bulkOps, session);
      if (result.matchedCount !== bulkOps.length) {
        throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
      }
    }

    await tripService.syncTotalOrders([...affectedTripIds.values()], session);

    await session.commitTransaction();
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }

  const orderCountsByTrip = new Map();
  for (const order of orders) {
    const sourceTripId = order.tripId?._id || order.tripId;
    if (!sourceTripId) continue;

    const key = String(sourceTripId);
    orderCountsByTrip.set(key, (orderCountsByTrip.get(key) || 0) + 1);
  }

  for (const [tripId, orderCount] of orderCountsByTrip.entries()) {
    const sourceTrip = tripsById.get(tripId);
    if (!sourceTrip || !sourceTrip.driverId) continue;

    await tripNotificationService.notifyTripOrdersUpdated({
      trip: sourceTrip,
      driver: sourceTrip.driverId,
      actor: user,
      orderCount,
      action: "unassigned",
    });
  }

  return { unassignedCount: orders.length };
};

const countUnfinishedOrdersByTrip = async (trip, session = null) => {
  const tripId = trip._id || trip;
  const tripType = trip.type;
  return orderRepository.countUnfinishedOrdersByTrip(tripId, tripType, session);
};

/**
 * Releases and transitions remaining `FAILED` or `RETURNED` orders when a trip is completed.
 *
 * @param {Object} trip - Completed trip document (requires `_id` and `type`).
 * @param {Object|null} [session=null] - Optional MongoDB session for running inside the trip-completion transaction.
 * @param {Object|null} [user=null] - Authenticated actor recorded as `changedBy` in tracking logs.
 *
 * @returns {Promise<{ statusChanges: Array<{ order: Object, oldStatus: string, newStatus: string }> }|undefined>} Status-change summary for updated orders, or `undefined` if no failed/returned orders remain on the trip.
 *
 * @description
 * Business Logic:
 * - For `DIRECT` trips: finds `FAILED`/`RETURNED` orders and transitions them to `RETURNED` (if already `RETURNED` or `pickedUpAt` is set) or `CREATED` (if pickup failed), clearing `tripId`.
 * - For `PICKUP` trips: finds `FAILED` orders and reverts them to `CREATED`, clearing `tripId`.
 * - For `TRANSFER`/`DELIVERY` trips: groups `FAILED`/`RETURNED` orders so `RETURNED` stays `RETURNED` and `FAILED` reverts to `STORED`, clearing `tripId`.
 * - Inserts a tracking log explaining the post-completion disposition for every updated order.
 *
 * Side Effects:
 * - Updates affected orders (`tripId: null`, new `status`) and bulk-inserts `orderTrackingLog` entries in the database (within `session` if provided).
 */
const handleOrdersOnTripCompletion = async (
  trip,
  session = null,
  user = null,
) => {
  const tripId = trip._id || trip;
  const tripType = trip.type;
  const actorId = getActorUserId(user);

  if (tripType === TRIP_TYPES.DIRECT) {
    const failedOrders = await orderRepository.findRawByFilter(
      {
        tripId,
        status: { $in: [ORDER_STATUSES.FAILED, ORDER_STATUSES.RETURNED] },
        deletedAt: null,
      },
      session,
    );
    if (failedOrders.length === 0) {
      return;
    }

    const getNextStatus = (order) => {
      if (order.status === ORDER_STATUSES.RETURNED) {
        return ORDER_STATUSES.RETURNED;
      }

      return order.pickedUpAt
        ? ORDER_STATUSES.RETURNED
        : ORDER_STATUSES.CREATED;
    };

    for (const order of failedOrders) {
      await orderRepository.updateMany(
        { _id: order._id, tripId },
        { tripId: null, status: getNextStatus(order) },
        session,
      );
    }

    await orderTrackingLogRepository.insertMany(
      failedOrders.map((order) => {
        const nextStatus = getNextStatus(order);

        return {
          orderId: order._id,
          tripId,
          status: nextStatus,
          notes:
            nextStatus === ORDER_STATUSES.CREATED
              ? "Chuyến chạy thẳng kết thúc, đơn hàng lấy không thành công được trả về chờ điều phối"
              : "Chuyến chạy thẳng kết thúc, đơn hàng không giao được chuyển trạng thái chuyển hoàn",
          changedBy: actorId,
        };
      }),
      session,
    );

    return {
      statusChanges: failedOrders.map((order) => ({
        order,
        oldStatus: order.status,
        newStatus: getNextStatus(order),
      })),
    };
  }

  if (tripType === TRIP_TYPES.PICKUP) {
    const failedOrders = await orderRepository.findRawByFilter(
      {
        tripId,
        status: ORDER_STATUSES.FAILED,
        deletedAt: null,
      },
      session,
    );
    if (failedOrders.length === 0) {
      return;
    }

    await orderRepository.updateMany(
      { _id: { $in: failedOrders.map((order) => order._id) }, tripId },
      { tripId: null, status: ORDER_STATUSES.CREATED },
      session,
    );
    await orderTrackingLogRepository.insertMany(
      failedOrders.map((order) => ({
        orderId: order._id,
        tripId,
        status: ORDER_STATUSES.CREATED,
        notes:
          "Chuyến xe kết thúc, đơn lấy hàng thất bại được hoàn về trạng thái chờ điều phối",
        changedBy: actorId,
      })),
      session,
    );

    return {
      statusChanges: failedOrders.map((order) => ({
        order,
        oldStatus: order.status,
        newStatus: ORDER_STATUSES.CREATED,
      })),
    };
  }

  const failedOrders = await orderRepository.findRawByFilter(
    {
      tripId,
      status: { $in: [ORDER_STATUSES.FAILED, ORDER_STATUSES.RETURNED] },
      deletedAt: null,
    },
    session,
  );
  if (failedOrders.length === 0) {
    return;
  }

  const ordersByNextStatus = new Map();
  for (const order of failedOrders) {
    const nextStatus =
      order.status === ORDER_STATUSES.RETURNED
        ? ORDER_STATUSES.RETURNED
        : ORDER_STATUSES.STORED;

    if (!ordersByNextStatus.has(nextStatus)) {
      ordersByNextStatus.set(nextStatus, []);
    }
    ordersByNextStatus.get(nextStatus).push(order);
  }

  for (const [nextStatus, orders] of ordersByNextStatus.entries()) {
    await orderRepository.updateMany(
      { _id: { $in: orders.map((order) => order._id) }, tripId },
      { tripId: null, status: nextStatus },
      session,
    );
  }

  await orderTrackingLogRepository.insertMany(
    failedOrders.map((order) => {
      const nextStatus =
        order.status === ORDER_STATUSES.RETURNED
          ? ORDER_STATUSES.RETURNED
          : ORDER_STATUSES.STORED;

      return {
        orderId: order._id,
        tripId,
        status: nextStatus,
        notes:
          nextStatus === ORDER_STATUSES.RETURNED
            ? "Chuyến xe kết thúc, đơn hàng chuyển trạng thái chuyển hoàn"
            : "Chuyến xe kết thúc, đơn hàng chưa giao thành công được trả về kho",
        changedBy: actorId,
      };
    }),
    session,
  );

  return {
    statusChanges: failedOrders.map((order) => ({
      order,
      oldStatus: order.status,
      newStatus:
        order.status === ORDER_STATUSES.RETURNED
          ? ORDER_STATUSES.RETURNED
          : ORDER_STATUSES.STORED,
    })),
  };
};

/**
 * Detaches all non-deleted orders from a cancelled trip and reverts them to their pre-trip status.
 *
 * @param {Object} trip - Cancelled trip document (requires `_id` and `type`).
 * @param {Object|null} [session=null] - Optional MongoDB session for running inside the trip-cancellation transaction.
 * @param {Object|null} [user=null] - Authenticated actor recorded as `changedBy` in tracking logs.
 *
 * @returns {Promise<{ statusChanges: Array<{ order: Object, oldStatus: string, newStatus: string }> }|undefined>} Status-change summary for detached orders, or `undefined` if the trip has no orders.
 *
 * @description
 * Business Logic:
 * - Loads all non-deleted orders assigned to the trip; exits early if none exist.
 * - For `DIRECT` trips, blocks cancellation if any order has `pickedUpAt` set or is already in a post-pickup status (`PICKED_UP`, `OUT_FOR_DELIVERY`, `DELIVERY_SCHEDULED`, `TRANSPORTING`); otherwise reverts orders to `CREATED`.
 * - For `PICKUP` trips, reverts orders to `CREATED`; for `TRANSFER`/`DELIVERY` trips, reverts orders to `STORED`.
 * - Bulk-clears `tripId`, updates `status`, and records a cancellation tracking log per order.
 *
 * Side Effects:
 * - Bulk-updates affected orders (`tripId: null`, reverted `status`) and bulk-inserts `orderTrackingLog` entries in the database (within `session` if provided).
 *
 * @throws {ApiError} 400 - Attempting to cancel a `DIRECT` trip that already has picked-up or in-transit orders.
 */
const handleOrdersOnTripCancellation = async (
  trip,
  session = null,
  user = null,
) => {
  const tripId = trip._id || trip;
  const tripType = trip.type;
  const actorId = getActorUserId(user);

  const orders = await orderRepository.findRawByFilter(
    { tripId, deletedAt: null },
    session,
  );
  if (orders.length === 0) {
    return;
  }

  let nextStatus;

  if (tripType === TRIP_TYPES.DIRECT) {
    const pickedUpStatuses = [
      ORDER_STATUSES.PICKED_UP,
      ORDER_STATUSES.OUT_FOR_DELIVERY,
      ORDER_STATUSES.DELIVERY_SCHEDULED,
      ORDER_STATUSES.TRANSPORTING,
    ];
    const hasPickedUpOrder = orders.some(
      (order) => order.pickedUpAt || pickedUpStatuses.includes(order.status),
    );

    if (hasPickedUpOrder) {
      throw new ApiError(
        400,
        ORDER_MESSAGES.DIRECT_TRIP_CANNOT_CANCEL_WITH_PICKED_UP,
      );
    }

    nextStatus = ORDER_STATUSES.CREATED;
  } else {
    nextStatus =
      tripType === TRIP_TYPES.PICKUP
        ? ORDER_STATUSES.CREATED
        : ORDER_STATUSES.STORED;
  }

  await orderRepository.updateMany(
    { _id: { $in: orders.map((order) => order._id) }, tripId },
    { tripId: null, status: nextStatus },
    session,
  );

  await orderTrackingLogRepository.insertMany(
    orders.map((order) => ({
      orderId: order._id,
      tripId,
      status: nextStatus,
      notes: "Chuyến xe bị hủy, đơn hàng được gỡ khỏi chuyến xe",
      changedBy: actorId,
    })),
    session,
  );

  return {
    statusChanges: orders.map((order) => ({
      order,
      oldStatus: order.status,
      newStatus: nextStatus,
    })),
  };
};

export default {
  getTripLoadMetrics,
  assertTripCapacity,
  validateVehicleCapacityForTrip,
  markPendingTripOrdersDriverAssigned,
  countByTripId,
  countByTripIds,
  countRouteMismatchesByTripId,
  getByTripId,
  assignOrdersToTrip,
  unassignOrdersFromTrip,
  countUnfinishedOrdersByTrip,
  handleOrdersOnTripCompletion,
  handleOrdersOnTripCancellation,
};
