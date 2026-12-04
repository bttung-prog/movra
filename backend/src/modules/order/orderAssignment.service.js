import mongoose from "mongoose";

import { ROLES } from "../../constants/roles.js";
import { SHIPPING_MODES } from "../../constants/shippingModes.js";
import { TRIP_TYPES } from "../../constants/tripTypes.js";
import {
  ASSIGNABLE_TRIP_STATUSES,
  TRIP_STATUSES,
} from "../../constants/tripStatuses.js";
import {
  ORDER_STATUSES,
  PICKUP_ASSIGNABLE_ORDER_STATUSES,
} from "../../constants/orderStatuses.js";
import {
  ORDER_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";
import { CM3_PER_M3 } from "../../constants/pricingUnits.js";
import { DIRECT_ROUTE_MATCH_TOLERANCE_KM } from "../../constants/routeMatching.js";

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
