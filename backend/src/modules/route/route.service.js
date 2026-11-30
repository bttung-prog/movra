import { ROLES } from "../../constants/roles.js";
import { ROUTE_STATUSES } from "../../constants/routeStatuses.js";
import { ROUTE_TYPES } from "../../constants/routeTypes.js";
import {
  ROUTE_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { getActorUserId } from "../../utils/actor.util.js";
import {
  calculateHaversineDistanceKm,
  roundDistanceKm,
} from "../../utils/distance.util.js";

import warehouseService from "../warehouse/warehouse.service.js";
import tripService from "../trip/trip.service.js";
import orderService from "../order/order.service.js";

import routeRepository from "./route.repository.js";

const ROUTE_KEY_PRECISION = 4;

const getReferenceId = (reference) => reference?._id ?? reference ?? null;

const formatCoordinateKey = ({ latitude, longitude }) =>
  `${Number(latitude).toFixed(ROUTE_KEY_PRECISION)},${Number(longitude).toFixed(ROUTE_KEY_PRECISION)}`;

const formatCoordinateLabel = ({ latitude, longitude }) =>
  `(${latitude}, ${longitude})`;

const formatEndpointKey = (endpoint) =>
  endpoint.warehouseId
    ? `wh:${endpoint.warehouseId}`
    : `pt:${formatCoordinateKey(endpoint.coordinates)}`;

const validateRouteExists = (route, requireNotDeleted = true) => {
  if (!route) {
    throw new ApiError(404, ROUTE_MESSAGES.NOT_FOUND);
  }

  if (requireNotDeleted && route.deletedAt !== null) {
    throw new ApiError(400, ROUTE_MESSAGES.ALREADY_DELETED);
  }

  return route;
};

const resolveEndpoint = async (endpoint, position) => {
  if (!endpoint) {
    throw new ApiError(
      400,
      position === "origin"
        ? ROUTE_MESSAGES.ORIGIN_REQUIRED
        : ROUTE_MESSAGES.DESTINATION_REQUIRED,
    );
  }

  const warehouseId = getReferenceId(endpoint.warehouseId);

  if (warehouseId) {
    const warehouse = await warehouseService.getById(warehouseId, true, true);

    if (
      !Number.isFinite(warehouse.latitude) ||
      !Number.isFinite(warehouse.longitude)
    ) {
      throw new ApiError(
        400,
        ROUTE_MESSAGES.WAREHOUSE_COORDINATES_REQUIRED(warehouse.warehouseName),
      );
    }

    return {
      warehouseId: warehouse._id,
      coordinates: {
        latitude: warehouse.latitude,
        longitude: warehouse.longitude,
      },
      label: warehouse.warehouseName,
    };
  }

  const latitude = Number(endpoint.latitude);
  const longitude = Number(endpoint.longitude);

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new ApiError(
      400,
      ROUTE_MESSAGES.ENDPOINT_COORDINATES_REQUIRED(
        position === "origin" ? "đi" : "đến",
      ),
    );
  }

  return {
    warehouseId: null,
    coordinates: { latitude, longitude },
    label: formatCoordinateLabel({ latitude, longitude }),
  };
};

const deriveRouteType = (origin, destination) => {
  if (origin.warehouseId && destination.warehouseId) {
    return ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE;
  }

  if (!origin.warehouseId && destination.warehouseId) {
    return ROUTE_TYPES.POINT_TO_WAREHOUSE;
  }

  if (origin.warehouseId && !destination.warehouseId) {
    return ROUTE_TYPES.WAREHOUSE_TO_POINT;
  }

  return ROUTE_TYPES.POINT_TO_POINT;
};

const buildRoutePayload = async ({ origin, destination }) => {
  const [resolvedOrigin, resolvedDestination] = await Promise.all([
    resolveEndpoint(origin, "origin"),
    resolveEndpoint(destination, "destination"),
  ]);

  const originKey = formatEndpointKey(resolvedOrigin);
  const destinationKey = formatEndpointKey(resolvedDestination);

  if (originKey === destinationKey) {
    throw new ApiError(400, ROUTE_MESSAGES.ENDPOINT_NOT_IDENTICAL);
  }

  const routeType = deriveRouteType(resolvedOrigin, resolvedDestination);
  const distance = roundDistanceKm(
    calculateHaversineDistanceKm(
      resolvedOrigin.coordinates,
      resolvedDestination.coordinates,
    ),
  );

  if (!Number.isFinite(distance) || distance <= 0) {
    throw new ApiError(400, ROUTE_MESSAGES.DISTANCE_MUST_POSITIVE);
  }

  return {
    persisted: {
      originWarehouseId: resolvedOrigin.warehouseId,
      destinationWarehouseId: resolvedDestination.warehouseId,
      origin: resolvedOrigin.coordinates,
      destination: resolvedDestination.coordinates,
      routeType,
      routeKey: `${originKey}|${destinationKey}`,
      distance,
    },
    labels: {
      origin: resolvedOrigin.label,
      destination: resolvedDestination.label,
    },
  };
};

const buildEndpointInput = (route, position) => {
  const warehouseId = getReferenceId(route[`${position}WarehouseId`]);

  if (warehouseId) {
    return { warehouseId };
  }

  const coordinates = route[position] || {};

  return {
    latitude: coordinates.latitude,
    longitude: coordinates.longitude,
  };
};

const resolveResponsibleWarehouseId = async ({
  responsibleWarehouseId,
  originWarehouseId,
  destinationWarehouseId,
  routeType,
  user,
}) => {
  let fallbackOwnerId = null;

  if (routeType === ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE) {
    fallbackOwnerId = originWarehouseId;
  } else if (routeType === ROUTE_TYPES.POINT_TO_WAREHOUSE) {
    fallbackOwnerId = destinationWarehouseId;
  } else if (routeType === ROUTE_TYPES.WAREHOUSE_TO_POINT) {
    fallbackOwnerId = originWarehouseId;
  }

  if (user?.role === ROLES.DISPATCHER) {
    if (!user.warehouseId) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.DISPATCHER_NOT_ASSIGNED);
    }

    const userWarehouseId = String(user.warehouseId);

    if (
      responsibleWarehouseId &&
      String(responsibleWarehouseId) !== userWarehouseId
    ) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.ACCESS_DENIED);
    }

    if (fallbackOwnerId && String(fallbackOwnerId) !== userWarehouseId) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.ACCESS_DENIED);
    }

    return user.warehouseId;
  }

  const ownerWarehouseId = responsibleWarehouseId || fallbackOwnerId;

  if (!ownerWarehouseId) {
    throw new ApiError(400, ROUTE_MESSAGES.RESPONSIBLE_WAREHOUSE_REQUIRED);
  }

  const warehouse = await warehouseService.getById(
    ownerWarehouseId,
    true,
    true,
  );

  return warehouse._id;
};

const assertRouteAccess = (route, user) => {
  if (user?.role !== ROLES.DISPATCHER) return;

  if (!user.warehouseId) {
    throw new ApiError(403, WAREHOUSE_MESSAGES.DISPATCHER_NOT_ASSIGNED);
  }

  const responsibleWarehouseId = getReferenceId(route?.responsibleWarehouseId);

  if (
    !responsibleWarehouseId ||
    String(responsibleWarehouseId) !== String(user.warehouseId)
  ) {
    throw new ApiError(403, WAREHOUSE_MESSAGES.ACCESS_DENIED);
  }
};

const scopeRouteFilter = (filter, user) => {
  if (user?.role !== ROLES.DISPATCHER) return filter;

  if (!user.warehouseId) {
    throw new ApiError(403, WAREHOUSE_MESSAGES.DISPATCHER_NOT_ASSIGNED);
  }

  return { ...filter, responsibleWarehouseId: user.warehouseId };
};

const findDuplicateRoute = async ({ persisted, ownerWarehouseId }) => {
  if (persisted.routeType === ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE) {
    return routeRepository.findByWarehousePair(
      persisted.originWarehouseId,
      persisted.destinationWarehouseId,
    );
  }

  return routeRepository.findByRouteKey({
    responsibleWarehouseId: ownerWarehouseId,
    routeKey: persisted.routeKey,
  });
};

const buildRouteConflict = (labels, routeId = null) => {
  const error = new ApiError(
    409,
    ROUTE_MESSAGES.ALREADY_EXISTS(labels.origin, labels.destination),
  );

  if (routeId) {
    error.routeId = String(routeId);
  }

  return error;
};

const countRouteReferences = async (routeId) => {
  const [tripCount, orderCount] = await Promise.all([
    tripService.countAll({ filter: { routeId, deletedAt: null } }),
    orderService.countAll({ filter: { routeId, deletedAt: null } }),
  ]);

  return { tripCount, orderCount };
};

const assertDispatcherRouteTypeAllowed = (routeType, user) => {
  if (
    user?.role === ROLES.DISPATCHER &&
    routeType === ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE
  ) {
    throw new ApiError(
      403,
      ROUTE_MESSAGES.DISPATCHER_INTER_WAREHOUSE_FORBIDDEN,
    );
  }
};

const create = async (payload = {}, user = null) => {
  const { persisted, labels } = await buildRoutePayload({
    origin: payload.origin,
    destination: payload.destination,
  });

  assertDispatcherRouteTypeAllowed(persisted.routeType, user);

  const ownerWarehouseId = await resolveResponsibleWarehouseId({
    responsibleWarehouseId: payload.responsibleWarehouseId,
    originWarehouseId: persisted.originWarehouseId,
    destinationWarehouseId: persisted.destinationWarehouseId,
    routeType: persisted.routeType,
    user,
  });

  const duplicate = await findDuplicateRoute({ persisted, ownerWarehouseId });

  const routePayload = {
    ...persisted,
    responsibleWarehouseId: ownerWarehouseId,
    expectedDuration: payload.expectedDuration,
    status: ROUTE_STATUSES.ACTIVE,
    deletedAt: null,
  };

  if (duplicate) {
    const isReusable =
      duplicate.deletedAt !== null ||
      duplicate.status === ROUTE_STATUSES.INACTIVE;

    if (!isReusable) {
      throw buildRouteConflict(labels, duplicate._id);
    }

    return routeRepository.updateById(duplicate._id, routePayload);
  }

  try {
    return await routeRepository.create({
      ...routePayload,
      createdBy: getActorUserId(user),
    });
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    throw buildRouteConflict(labels);
  }
};

const getAll = async ({
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  const finalFilter = scopeRouteFilter({ deletedAt: null, ...filter }, user);

  const [routes, total] = await Promise.all([
    routeRepository.findAll({
      filter: finalFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    routeRepository.countAll({ filter: finalFilter }),
  ]);

  return {
    data: routes,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getById = async (routeId, requireNotDeleted = true) => {
  const route = await routeRepository.findById(routeId);

  return validateRouteExists(route, requireNotDeleted);
};

const getActiveByWarehousePair = (
  originWarehouseId,
  destinationWarehouseId,
) => {
  if (!originWarehouseId || !destinationWarehouseId) {
    return Promise.resolve(null);
  }

  return routeRepository.findByWarehousePair(
    originWarehouseId,
    destinationWarehouseId,
    {
      deletedAt: null,
      status: { $ne: ROUTE_STATUSES.INACTIVE },
    },
  );
};

const updateById = async (routeId, updateData = {}, user = null) => {
  const existingRoute = await getById(routeId);
  assertRouteAccess(existingRoute, user);

  const { tripCount, orderCount } = await countRouteReferences(routeId);

  if (tripCount > 0 || orderCount > 0) {
    throw new ApiError(400, ROUTE_MESSAGES.CANNOT_UPDATE_USED_ROUTE);
  }

  const { persisted, labels } = await buildRoutePayload({
    origin:
      updateData.origin !== undefined
        ? updateData.origin
        : buildEndpointInput(existingRoute, "origin"),
    destination:
      updateData.destination !== undefined
        ? updateData.destination
        : buildEndpointInput(existingRoute, "destination"),
  });

  assertDispatcherRouteTypeAllowed(persisted.routeType, user);

  const ownerWarehouseId = await resolveResponsibleWarehouseId({
    responsibleWarehouseId:
      updateData.responsibleWarehouseId !== undefined
        ? updateData.responsibleWarehouseId
        : getReferenceId(existingRoute.responsibleWarehouseId),
    originWarehouseId: persisted.originWarehouseId,
    destinationWarehouseId: persisted.destinationWarehouseId,
    routeType: persisted.routeType,
    user,
  });

  const duplicate = await findDuplicateRoute({ persisted, ownerWarehouseId });

  if (duplicate && String(duplicate._id) !== String(routeId)) {
    throw buildRouteConflict(labels, duplicate._id);
  }

  try {
    return await routeRepository.updateById(routeId, {
      ...persisted,
      responsibleWarehouseId: ownerWarehouseId,
      expectedDuration:
        updateData.expectedDuration !== undefined
          ? updateData.expectedDuration
          : existingRoute.expectedDuration,
    });
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    throw buildRouteConflict(labels);
  }
};

const changeStatus = async (routeId, status, user = null) => {
  if (!Object.values(ROUTE_STATUSES).includes(status)) {
    throw new ApiError(400, ROUTE_MESSAGES.INVALID_STATUS);
  }

  const existingRoute = await getById(routeId);
  assertRouteAccess(existingRoute, user);
  assertDispatcherRouteTypeAllowed(existingRoute.routeType, user);

  if (existingRoute.status === status) {
    return existingRoute;
  }

  return routeRepository.updateById(routeId, { status });
};

const deleteById = async (routeId) => {
  await getById(routeId);

  const { tripCount, orderCount } = await countRouteReferences(routeId);

  if (tripCount > 0 || orderCount > 0) {
    throw new ApiError(400, ROUTE_MESSAGES.CANNOT_DELETE_USED_ROUTE);
  }

  return routeRepository.deleteById(routeId);
};

const restoreById = async (routeId) => {
  const route = await getById(routeId, false);

  if (route.deletedAt === null) {
    throw new ApiError(400, ROUTE_MESSAGES.NOT_DELETED);
  }

  return routeRepository.restoreById(routeId);
};

export default {
  create,
  getAll,
  getById,
  getActiveByWarehousePair,
  updateById,
  changeStatus,
  deleteById,
  restoreById,
  assertRouteAccess,
  scopeRouteFilter,
};
