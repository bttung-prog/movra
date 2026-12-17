import { ROLES } from "../../constants/user/roles.js";
import { ROUTE_STATUSES } from "../../constants/route/routeStatuses.js";
import { ROUTE_TYPES } from "../../constants/route/routeTypes.js";
import {
  ROUTE_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { getActorUserId } from "../../utils/actor.util.js";
import {
  calculateDrivingDistanceKm,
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

/**
 * Resolves a route endpoint input (either a warehouse reference or raw GPS coordinates) into a normalized descriptor.
 *
 * @param {Object} endpoint - Endpoint definition containing either `warehouseId` or `latitude`/`longitude`.
 * @param {string} [endpoint.warehouseId] - Optional warehouse ID (or populated warehouse object).
 * @param {number} [endpoint.latitude] - Latitude when specifying a non-warehouse point.
 * @param {number} [endpoint.longitude] - Longitude when specifying a non-warehouse point.
 * @param {"origin"|"destination"} position - Endpoint role used for validation error messages.
 *
 * @returns {Promise<{ warehouseId: Object|null, coordinates: { latitude: number, longitude: number }, label: string }>} Normalized endpoint descriptor.
 *
 * @description
 * Business Logic:
 * - Rejects missing endpoint objects with a position-specific error.
 * - When `warehouseId` is supplied, loads the active, non-deleted warehouse via `warehouseService.getById` and requires finite `latitude`/`longitude` on the warehouse record.
 * - Otherwise parses numeric `latitude`/`longitude` and requires both to be finite numbers, generating a coordinate label.
 *
 * Side Effects:
 * - None (read-only warehouse lookup when `warehouseId` is provided).
 *
 * @throws {ApiError} 400 - Missing endpoint, warehouse lacks valid coordinates, or raw point coordinates are non-finite.
 * @throws {ApiError} 404 - Referenced warehouse not found or inactive/deleted.
 */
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

/**
 * Resolves both route endpoints, derives `routeType` and canonical `routeKey`, and computes road driving distance.
 *
 * @param {Object} params - Route endpoint inputs.
 * @param {Object} params.origin - Origin endpoint (`warehouseId` or `{ latitude, longitude }`).
 * @param {Object} params.destination - Destination endpoint (`warehouseId` or `{ latitude, longitude }`).
 *
 * @returns {Promise<{ persisted: { originWarehouseId: Object|null, destinationWarehouseId: Object|null, origin: { latitude: number, longitude: number }, destination: { latitude: number, longitude: number }, routeType: string, routeKey: string, distance: number }, labels: { origin: string, destination: string } }>} Persistable route geometry fields and human-readable endpoint labels.
 *
 * @description
 * Business Logic:
 * - Resolves `origin` and `destination` in parallel via `resolveEndpoint`.
 * - Formats canonical endpoint keys (`wh:<id>` or 4-decimal `pt:<lat>,<lng>`) and rejects identical origin and destination keys.
 * - Derives `routeType` (`WAREHOUSE_TO_WAREHOUSE`, `POINT_TO_WAREHOUSE`, `WAREHOUSE_TO_POINT`, or `POINT_TO_POINT`) and computes rounded road driving distance (must be finite and strictly positive).
 *
 * Side Effects:
 * - None (read-only warehouse lookups via `resolveEndpoint`).
 *
 * @throws {ApiError} 400 - Missing/invalid endpoint coordinates, identical origin and destination, or non-positive computed distance.
 * @throws {ApiError} 404 - Referenced origin or destination warehouse not found.
 */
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
    await calculateDrivingDistanceKm(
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

/**
 * Determines and authorizes the `responsibleWarehouseId` that owns a route based on `routeType` and actor role.
 *
 * @param {Object} params - Owner resolution inputs.
 * @param {string|null} [params.responsibleWarehouseId] - Explicitly requested responsible warehouse ID.
 * @param {Object|null} [params.originWarehouseId] - Resolved origin warehouse ID (if any).
 * @param {Object|null} [params.destinationWarehouseId] - Resolved destination warehouse ID (if any).
 * @param {string} params.routeType - Derived route type (`ROUTE_TYPES`).
 * @param {Object|null} [params.user] - Authenticated actor used for `DISPATCHER` authorization checks.
 *
 * @returns {Promise<Object>} Authorized responsible warehouse ID.
 *
 * @description
 * Business Logic:
 * - Computes `fallbackOwnerId`: `originWarehouseId` for `WAREHOUSE_TO_WAREHOUSE`/`WAREHOUSE_TO_POINT`, `destinationWarehouseId` for `POINT_TO_WAREHOUSE`, and `null` for `POINT_TO_POINT`.
 * - For `DISPATCHER` actors, requires an assigned `user.warehouseId` and rejects if either requested `responsibleWarehouseId` or `fallbackOwnerId` differs from `user.warehouseId`; returns `user.warehouseId`.
 * - For non-dispatcher actors, uses `responsibleWarehouseId || fallbackOwnerId` (requiring a value, e.g., explicitly supplied for `POINT_TO_POINT`) and validates the warehouse is active via `warehouseService.getById`.
 *
 * Side Effects:
 * - None (read-only warehouse validation for non-dispatcher actors).
 *
 * @throws {ApiError} 400 - No responsible warehouse could be resolved (e.g., `POINT_TO_POINT` route without `responsibleWarehouseId`).
 * @throws {ApiError} 403 - `DISPATCHER` is unassigned or attempts to manage a route belonging to another warehouse.
 * @throws {ApiError} 404 - Resolved responsible warehouse not found or inactive.
 */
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

/**
 * Creates a new active route or reactivates a matching inactive/soft-deleted route with duplicate and RBAC checks.
 *
 * @param {Object} [payload={}] - Route creation payload.
 * @param {Object} payload.origin - Origin endpoint (`warehouseId` or `{ latitude, longitude }`).
 * @param {Object} payload.destination - Destination endpoint (`warehouseId` or `{ latitude, longitude }`).
 * @param {string} [payload.responsibleWarehouseId] - Optional owning warehouse ID (required for non-dispatcher `POINT_TO_POINT` routes).
 * @param {number} [payload.expectedDuration] - Expected travel duration for the route.
 * @param {Object|null} [user=null] - Authenticated actor creating the route.
 *
 * @returns {Promise<Object>} Newly created or reactivated `ACTIVE` route document.
 *
 * @description
 * Business Logic:
 * - Resolves endpoints, `routeType`, `routeKey`, and driving `distance` via `buildRoutePayload`.
 * - Forbids `DISPATCHER` actors from creating `WAREHOUSE_TO_WAREHOUSE` routes and resolves/authorizes `responsibleWarehouseId`.
 * - Checks for an existing duplicate route (by warehouse pair for `WAREHOUSE_TO_WAREHOUSE`, or by `responsibleWarehouseId` + `routeKey` otherwise):
 *   - If an existing duplicate is soft-deleted or `INACTIVE`, reuses and reactivates it as `ACTIVE` (`deletedAt: null`) via `updateById`.
 *   - If an active duplicate already exists, throws `409` with `error.routeId` attached.
 * - Maps concurrent MongoDB duplicate-key errors (`code === 11000`) to `409`.
 *
 * Side Effects:
 * - Inserts a new `route` document or updates/reactivates an existing inactive/deleted `route` document in the database.
 *
 * @throws {ApiError} 400 - Invalid endpoints, identical origin/destination, non-positive distance, or missing responsible warehouse.
 * @throws {ApiError} 403 - `DISPATCHER` attempts to create a `WAREHOUSE_TO_WAREHOUSE` route or target another warehouse.
 * @throws {ApiError} 404 - Referenced warehouse not found.
 * @throws {ApiError} 409 - An active duplicate route already exists (or concurrent insert triggered duplicate-key error).
 */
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

/**
 * Updates an unused route's endpoints, responsible warehouse, or expected duration while enforcing uniqueness and access controls.
 *
 * @param {string} routeId - ID of the route to update.
 * @param {Object} [updateData={}] - Fields to update (`origin`, `destination`, `responsibleWarehouseId`, `expectedDuration`).
 * @param {Object|null} [user=null] - Authenticated actor performing the update.
 *
 * @returns {Promise<Object>} Updated route document.
 *
 * @description
 * Business Logic:
 * - Loads the route, enforces `DISPATCHER` warehouse access via `assertRouteAccess`, and blocks modification if any non-deleted trip or order references `routeId`.
 * - Merges updated `origin`/`destination` with existing endpoints and recomputes `routeType`, `routeKey`, and driving `distance` via `buildRoutePayload`.
 * - Re-checks `DISPATCHER` restriction against `WAREHOUSE_TO_WAREHOUSE` routes and re-validates `responsibleWarehouseId`.
 * - Rejects updates that would collide with another existing route (`409` with `error.routeId`), and maps concurrent `11000` errors to `409`.
 *
 * Side Effects:
 * - Updates the `route` document in the database.
 *
 * @throws {ApiError} 400 - Route is already referenced by trips/orders, endpoints are invalid/identical, distance is non-positive, or responsible warehouse is missing.
 * @throws {ApiError} 403 - `DISPATCHER` lacks access to the route/warehouse or attempts to convert it into a `WAREHOUSE_TO_WAREHOUSE` route.
 * @throws {ApiError} 404 - Route or referenced warehouse not found.
 * @throws {ApiError} 409 - Updated endpoints/owner collide with another existing route.
 */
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
