import logger from "../../configs/logger.js";

import {
  TRIP_NOTIFICATION_EVENTS,
  TRIP_NOTIFICATION_TEMPLATES,
} from "../../constants/tripNotification.js";

import {
  getActorUserId,
  getReferenceIdString,
} from "../../utils/actor.util.js";

import dispatcherRepository from "../dispatcher/dispatcher.repository.js";
import fleetManagerRepository from "../fleetManager/fleetManager.repository.js";
import notificationService from "../notification/notification.service.js";

const normalizeId = (value) => {
  const id = getReferenceIdString(value);
  return id ? String(id) : null;
};

const getDriverId = (driver) => {
  const id = driver?._id || driver;
  return id ? String(id) : null;
};

const getDriverUserId = (driver) => {
  if (!driver?.userId) return null;
  return normalizeId(driver.userId);
};

const getTripId = (trip) => trip?._id || trip?.id || null;

const getVehicleId = (trip) => {
  const vehicle = trip?.vehicleId;
  return vehicle?._id || vehicle || null;
};

const getFleetManagerUserIds = async (_trip = null) => {
  try {
    const userIds = await fleetManagerRepository.findActiveUserIds();
    return [
      ...new Set((userIds || []).map((id) => normalizeId(id)).filter(Boolean)),
    ];
  } catch (error) {
    logger.error("Failed to resolve fleet managers for trip notifications", {
      error: error.message,
    });
    return [];
  }
};

const getDispatcherUserIdsByWarehouse = async (warehouseId) => {
  const normalizedWarehouseId = normalizeId(warehouseId);
  if (!normalizedWarehouseId) return [];

  try {
    const dispatchers = await dispatcherRepository.findActiveByWarehouseId(
      normalizedWarehouseId,
    );
    return [
      ...new Set(
        (dispatchers || [])
          .map((dispatcher) => normalizeId(dispatcher?.userId))
          .filter(Boolean),
      ),
    ];
  } catch (error) {
    logger.error("Failed to resolve dispatchers for trip notifications", {
      warehouseId: normalizedWarehouseId,
      error: error.message,
    });
    return [];
  }
};

const buildEventKey = ({ tripId, event, recipientUserId, action }) => {
  if (event === TRIP_NOTIFICATION_EVENTS.TRIP_ORDERS_UPDATED) {
    return `trip:${tripId}:orders:${action}`;
  }

  return `trip:${tripId}:${event}:${recipientUserId}`;
};

const buildTripNotification = ({
  trip,
  driver,
  actorUserId,
  event,
  action,
  orderCount = 0,
  isNewDriver = false,
  vehicleChanged = false,
}) => {
  const userId = getDriverUserId(driver);
  if (!userId || userId === actorUserId) return null;

  const template = TRIP_NOTIFICATION_TEMPLATES[event];
  if (!template) return null;

  const tripId = getTripId(trip);
  if (!tripId) return null;

  return {
    userId,
    title: template.title,
    message: template.message({
      trip,
      action,
      orderCount,
      isNewDriver,
      vehicleChanged,
    }),
    type: "TRIP_UPDATE",
    data: {
      tripId,
      tripCode: trip?.tripCode || "",
      vehicleId: getVehicleId(trip),
      driverId: getDriverId(driver),
      plannedStart: trip?.plannedStart || null,
      orderCount: Number.isFinite(orderCount) ? orderCount : 0,
      action,
      event,
      eventKey: buildEventKey({
        tripId,
        event,
        recipientUserId: userId,
        action,
      }),
    },
  };
};

const sendNotifications = async (notifications = []) => {
  const validNotifications = notifications.filter(Boolean);
  if (validNotifications.length === 0) return [];

  try {
    await notificationService.createMany(validNotifications);
    return validNotifications;
  } catch (error) {
    logger.error("Failed to create trip notifications", {
      error: error.message,
      notificationCount: validNotifications.length,
    });
    return [];
  }
};

const notifyTripFleetRequested = async ({ trip, actor = null }) => {
  const tripId = getTripId(trip);
  if (!tripId) return [];

  const template =
    TRIP_NOTIFICATION_TEMPLATES[TRIP_NOTIFICATION_EVENTS.TRIP_FLEET_REQUESTED];
  if (!template) return [];

  const actorUserId = normalizeId(getActorUserId(actor));
  const fleetManagerUserIds = await getFleetManagerUserIds(trip);

  const notifications = fleetManagerUserIds
    .filter((userId) => userId !== actorUserId)
    .map((userId) => ({
      userId,
      title: template.title,
      message: template.message({ trip }),
      type: "TRIP_UPDATE",
      data: {
        tripId,
        tripCode: trip?.tripCode || "",
        warehouseId: normalizeId(trip?.warehouseId),
        plannedStart: trip?.plannedStart || null,
        action: "fleet_requested",
        event: TRIP_NOTIFICATION_EVENTS.TRIP_FLEET_REQUESTED,
        eventKey: buildEventKey({
          tripId,
          event: TRIP_NOTIFICATION_EVENTS.TRIP_FLEET_REQUESTED,
          recipientUserId: userId,
          action: "fleet_requested",
        }),
      },
    }));

  return sendNotifications(notifications);
};

const notifyTripAssigned = async ({
  trip,
  driver,
  actor = null,
  orderCount = 0,
}) => {
  const actorUserId = normalizeId(getActorUserId(actor));
  const notification = buildTripNotification({
    trip,
    driver,
    actorUserId,
    event: TRIP_NOTIFICATION_EVENTS.TRIP_ASSIGNED,
    action: "assigned",
    orderCount,
  });

  return sendNotifications([notification]);
};

const notifyTripFleetAssigned = async ({
  trip,
  driver,
  vehicle = null,
  actor = null,
  orderCount = 0,
}) => {
  const tripId = getTripId(trip);
  if (!tripId) return [];

  const actorUserId = normalizeId(getActorUserId(actor));
  const notifications = [];

  const driverNotification = buildTripNotification({
    trip,
    driver,
    actorUserId,
    event: TRIP_NOTIFICATION_EVENTS.TRIP_ASSIGNED,
    action: "assigned",
    orderCount,
  });
  if (driverNotification) {
    notifications.push(driverNotification);
  }

  const template =
    TRIP_NOTIFICATION_TEMPLATES[TRIP_NOTIFICATION_EVENTS.TRIP_FLEET_ASSIGNED];
  const dispatcherUserIds = await getDispatcherUserIdsByWarehouse(
    trip?.warehouseId,
  );

  if (template && dispatcherUserIds.length > 0) {
    for (const userId of dispatcherUserIds) {
      if (userId === actorUserId) continue;
      notifications.push({
        userId,
        title: template.title,
        message: template.message({ trip, vehicle, driver }),
        type: "TRIP_UPDATE",
        data: {
          tripId,
          tripCode: trip?.tripCode || "",
          warehouseId: normalizeId(trip?.warehouseId),
          vehicleId: getVehicleId(trip) || normalizeId(vehicle),
          driverId: getDriverId(driver),
          plannedStart: trip?.plannedStart || null,
          orderCount: Number.isFinite(orderCount) ? orderCount : 0,
          action: "fleet_assigned",
          event: TRIP_NOTIFICATION_EVENTS.TRIP_FLEET_ASSIGNED,
          eventKey: buildEventKey({
            tripId,
            event: TRIP_NOTIFICATION_EVENTS.TRIP_FLEET_ASSIGNED,
            recipientUserId: userId,
            action: "fleet_assigned",
          }),
        },
      });
    }
  }

  return sendNotifications(notifications);
};

const notifyTripReassigned = async ({
  trip,
  oldDriver,
  newDriver,
  actor = null,
  orderCount = 0,
  vehicleChanged = false,
}) => {
  const actorUserId = normalizeId(getActorUserId(actor));
  const oldDriverId = getDriverId(oldDriver);
  const newDriverId = getDriverId(newDriver);
  const driverChanged = oldDriverId !== newDriverId;

  const notifications = [];

  if (driverChanged) {
    notifications.push(
      buildTripNotification({
        trip,
        driver: oldDriver,
        actorUserId,
        event: TRIP_NOTIFICATION_EVENTS.TRIP_REASSIGNED,
        action: "removed",
        orderCount,
      }),
    );
  }

  notifications.push(
    buildTripNotification({
      trip,
      driver: newDriver,
      actorUserId,
      event: TRIP_NOTIFICATION_EVENTS.TRIP_REASSIGNED,
      action: driverChanged ? "assigned" : "vehicle_changed",
      orderCount,
      isNewDriver: driverChanged,
      vehicleChanged,
    }),
  );

  return sendNotifications(notifications);
};

const notifyTripOrdersUpdated = async ({
  trip,
  driver,
  actor = null,
  orderCount = 0,
  action,
}) => {
  const actorUserId = normalizeId(getActorUserId(actor));
  const notification = buildTripNotification({
    trip,
    driver,
    actorUserId,
    event: TRIP_NOTIFICATION_EVENTS.TRIP_ORDERS_UPDATED,
    action,
    orderCount,
  });

  return sendNotifications([notification]);
};

export default {
  notifyTripFleetRequested,
  notifyTripAssigned,
  notifyTripFleetAssigned,
  notifyTripReassigned,
  notifyTripOrdersUpdated,
};
