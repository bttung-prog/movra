import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getWarehouseById: vi.fn(),
  countTrips: vi.fn(),
  countOrders: vi.fn(),
  findByWarehousePair: vi.fn(),
  findByRouteKey: vi.fn(),
  createRoute: vi.fn(),
  findAllRoutes: vi.fn(),
  countAllRoutes: vi.fn(),
  findRouteById: vi.fn(),
  updateRouteById: vi.fn(),
  deleteRouteById: vi.fn(),
  restoreRouteById: vi.fn(),
}));

vi.mock("../../../src/modules/warehouse/warehouse.service.js", () => ({
  default: { getById: mocks.getWarehouseById },
}));

vi.mock("../../../src/modules/trip/trip.service.js", () => ({
  default: { countAll: mocks.countTrips },
}));

vi.mock("../../../src/modules/order/order.service.js", () => ({
  default: { countAll: mocks.countOrders },
}));

vi.mock("../../../src/modules/route/route.repository.js", () => ({
  default: {
    findByWarehousePair: mocks.findByWarehousePair,
    findByRouteKey: mocks.findByRouteKey,
    create: mocks.createRoute,
    findAll: mocks.findAllRoutes,
    countAll: mocks.countAllRoutes,
    findById: mocks.findRouteById,
    updateById: mocks.updateRouteById,
    deleteById: mocks.deleteRouteById,
    restoreById: mocks.restoreRouteById,
  },
}));

import { ROUTE_MESSAGES } from "../../../src/constants/messages.js";
import { ROLES } from "../../../src/constants/user/roles.js";
import { ROUTE_STATUSES } from "../../../src/constants/route/routeStatuses.js";
import { ROUTE_TYPES } from "../../../src/constants/route/routeTypes.js";
import routeService from "../../../src/modules/route/route.service.js";

const warehouseA = "507f1f77bcf86cd799439011";
const warehouseB = "507f1f77bcf86cd799439012";
const routeId = "507f1f77bcf86cd799439013";

const dispatcherUser = {
  role: ROLES.DISPATCHER,
  warehouseId: warehouseA,
  userId: "user-1",
};

const adminUser = {
  role: ROLES.ADMIN,
  userId: "user-admin",
};

const pointToPointPayload = {
  origin: { latitude: 21.0285, longitude: 105.8048 },
  destination: { latitude: 20.9989, longitude: 105.8522 },
  expectedDuration: 25,
};

const warehousePairPayload = {
  origin: { warehouseId: warehouseA },
  destination: { warehouseId: warehouseB },
  expectedDuration: 90,
};

const buildExistingWarehouseRoute = (overrides = {}) => ({
  _id: routeId,
  originWarehouseId: warehouseA,
  destinationWarehouseId: warehouseB,
  origin: { latitude: 21.0285, longitude: 105.8048 },
  destination: { latitude: 20.9989, longitude: 105.8522 },
  responsibleWarehouseId: warehouseA,
  routeType: ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE,
  routeKey: `wh:${warehouseA}|wh:${warehouseB}`,
  status: ROUTE_STATUSES.ACTIVE,
  expectedDuration: 90,
  deletedAt: null,
  ...overrides,
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getWarehouseById.mockImplementation(async (id) => ({
    _id: id,
    warehouseName: id === warehouseA ? "Warehouse A" : "Warehouse B",
    latitude: id === warehouseA ? 21.0285 : 20.9989,
    longitude: id === warehouseA ? 105.8048 : 105.8522,
  }));
  mocks.countTrips.mockResolvedValue(0);
  mocks.countOrders.mockResolvedValue(0);
});

describe("routeService.create", () => {
  it("creates a point-to-point route owned by the dispatcher warehouse", async () => {
    mocks.findByRouteKey.mockResolvedValue(null);
    mocks.createRoute.mockImplementation(async (payload) => ({
      _id: routeId,
      ...payload,
    }));

    const route = await routeService.create(
      pointToPointPayload,
      dispatcherUser,
    );

    expect(route).toMatchObject({
      _id: routeId,
      routeType: ROUTE_TYPES.POINT_TO_POINT,
      responsibleWarehouseId: warehouseA,
      expectedDuration: 25,
      status: ROUTE_STATUSES.ACTIVE,
    });
    expect(route.routeKey).toBe("pt:21.0285,105.8048|pt:20.9989,105.8522");
    expect(route.distance).toBeGreaterThan(0);
    expect(mocks.createRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        createdBy: "user-1",
        responsibleWarehouseId: warehouseA,
      }),
    );
  });

  it("defaults the responsible warehouse to the origin warehouse for an admin", async () => {
    mocks.findByWarehousePair.mockResolvedValue(null);
    mocks.createRoute.mockImplementation(async (payload) => ({
      _id: routeId,
      ...payload,
    }));

    const route = await routeService.create(warehousePairPayload, adminUser);

    expect(route).toMatchObject({
      routeType: ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE,
      responsibleWarehouseId: warehouseA,
    });
    expect(route.distance).toBeGreaterThan(0);
  });

  it("rejects warehouse endpoints that do not have coordinates yet", async () => {
    mocks.getWarehouseById.mockResolvedValue({
      _id: warehouseA,
      warehouseName: "Warehouse A",
      latitude: null,
      longitude: null,
    });

    await expect(
      routeService.create({
        origin: { warehouseId: warehouseA },
        destination: { latitude: 20.9989, longitude: 105.8522 },
        expectedDuration: 10,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ROUTE_MESSAGES.WAREHOUSE_COORDINATES_REQUIRED("Warehouse A"),
    });
    expect(mocks.createRoute).not.toHaveBeenCalled();
  });

  it("reactivates an inactive route with the same key", async () => {
    mocks.findByRouteKey.mockResolvedValue({
      _id: routeId,
      status: ROUTE_STATUSES.INACTIVE,
      deletedAt: null,
    });
    mocks.updateRouteById.mockImplementation(async (id, payload) => ({
      _id: id,
      ...payload,
    }));

    const route = await routeService.create(
      pointToPointPayload,
      dispatcherUser,
    );

    expect(route).toMatchObject({
      _id: routeId,
      status: ROUTE_STATUSES.ACTIVE,
      deletedAt: null,
    });
    expect(mocks.createRoute).not.toHaveBeenCalled();
  });

  it("returns a 409 conflict with the existing route id", async () => {
    mocks.findByRouteKey.mockResolvedValue({
      _id: "existing-route",
      status: ROUTE_STATUSES.ACTIVE,
      deletedAt: null,
    });

    await expect(
      routeService.create(pointToPointPayload, dispatcherUser),
    ).rejects.toMatchObject({
      statusCode: 409,
      routeId: "existing-route",
      message: ROUTE_MESSAGES.ALREADY_EXISTS(
        "(21.0285, 105.8048)",
        "(20.9989, 105.8522)",
      ),
    });
    expect(mocks.createRoute).not.toHaveBeenCalled();
  });

  it("blocks a dispatcher from creating an inter-warehouse route that starts elsewhere", async () => {
    await expect(
      routeService.create(warehousePairPayload, {
        role: ROLES.DISPATCHER,
        warehouseId: warehouseB,
        userId: "user-2",
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.createRoute).not.toHaveBeenCalled();
  });

  it("blocks a dispatcher from creating an inter-warehouse route for their own warehouse", async () => {
    await expect(
      routeService.create(warehousePairPayload, dispatcherUser),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: ROUTE_MESSAGES.DISPATCHER_INTER_WAREHOUSE_FORBIDDEN,
    });
    expect(mocks.createRoute).not.toHaveBeenCalled();
  });

  it("allows a dispatcher to create a point-to-warehouse route for their warehouse", async () => {
    mocks.findByRouteKey.mockResolvedValue(null);
    mocks.createRoute.mockImplementation(async (payload) => ({
      _id: routeId,
      ...payload,
    }));

    const route = await routeService.create(
      {
        origin: { latitude: 20.9989, longitude: 105.8522 },
        destination: { warehouseId: warehouseA },
        expectedDuration: 30,
      },
      dispatcherUser,
    );

    expect(route).toMatchObject({
      routeType: ROUTE_TYPES.POINT_TO_WAREHOUSE,
      responsibleWarehouseId: warehouseA,
    });
    expect(mocks.createRoute).toHaveBeenCalled();
  });

  it("maps duplicate key races to a route conflict", async () => {
    mocks.findByWarehousePair.mockResolvedValue(null);
    mocks.createRoute.mockRejectedValue({ code: 11000 });

    await expect(
      routeService.create(warehousePairPayload, adminUser),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("routeService.getAll", () => {
  it("scopes the filter to the dispatcher warehouse", async () => {
    mocks.findAllRoutes.mockResolvedValue([{ _id: routeId }]);
    mocks.countAllRoutes.mockResolvedValue(1);

    const result = await routeService.getAll({
      page: 2,
      limit: 5,
      user: dispatcherUser,
    });

    expect(result.pagination).toMatchObject({
      page: 2,
      limit: 5,
      total: 1,
      totalPages: 1,
    });
    expect(mocks.findAllRoutes).toHaveBeenCalledWith(
      expect.objectContaining({
        filter: { deletedAt: null, responsibleWarehouseId: warehouseA },
        skip: 5,
        limit: 5,
      }),
    );
  });
});

describe("routeService.getActiveByWarehousePair", () => {
  it("only looks up active routes when both warehouses are present", async () => {
    mocks.findByWarehousePair.mockResolvedValue({
      _id: routeId,
      distance: 150,
    });

    const route = await routeService.getActiveByWarehousePair(
      warehouseA,
      warehouseB,
    );

    expect(route).toMatchObject({ _id: routeId, distance: 150 });
    expect(mocks.findByWarehousePair).toHaveBeenCalledWith(
      warehouseA,
      warehouseB,
      { deletedAt: null, status: { $ne: ROUTE_STATUSES.INACTIVE } },
    );
  });

  it("returns null when one of the warehouses is missing", async () => {
    await expect(
      routeService.getActiveByWarehousePair(null, warehouseB),
    ).resolves.toBeNull();
    expect(mocks.findByWarehousePair).not.toHaveBeenCalled();
  });
});

describe("routeService.updateById", () => {
  it("blocks updates once the route has been used", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());
    mocks.countTrips.mockResolvedValue(1);

    await expect(
      routeService.updateById(routeId, { expectedDuration: 45 }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ROUTE_MESSAGES.CANNOT_UPDATE_USED_ROUTE,
    });
    expect(mocks.updateRouteById).not.toHaveBeenCalled();
  });

  it("recomputes the route payload from the merged endpoints", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());
    mocks.findByWarehousePair.mockResolvedValue(null);
    mocks.updateRouteById.mockImplementation(async (id, payload) => ({
      _id: id,
      ...payload,
    }));

    const route = await routeService.updateById(routeId, {
      expectedDuration: 45,
    });

    expect(route).toMatchObject({
      _id: routeId,
      expectedDuration: 45,
      routeType: ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE,
      routeKey: `wh:${warehouseA}|wh:${warehouseB}`,
    });
    expect(route.distance).toBeGreaterThan(0);
  });

  it("rejects a conflicting update on the same endpoints", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());
    mocks.findByWarehousePair.mockResolvedValue({
      _id: "other-route",
      deletedAt: null,
      status: ROUTE_STATUSES.ACTIVE,
    });

    await expect(
      routeService.updateById(routeId, { expectedDuration: 45 }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("blocks a dispatcher from turning a point route into an inter-warehouse route", async () => {
    mocks.findRouteById.mockResolvedValue({
      _id: routeId,
      originWarehouseId: warehouseA,
      destinationWarehouseId: null,
      origin: { latitude: 21.0285, longitude: 105.8048 },
      destination: { latitude: 20.9989, longitude: 105.8522 },
      responsibleWarehouseId: warehouseA,
      routeType: ROUTE_TYPES.WAREHOUSE_TO_POINT,
      routeKey: `wh:${warehouseA}|pt:20.9989,105.8522`,
      status: ROUTE_STATUSES.ACTIVE,
      expectedDuration: 30,
      deletedAt: null,
    });

    await expect(
      routeService.updateById(
        routeId,
        { destination: { warehouseId: warehouseB } },
        dispatcherUser,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: ROUTE_MESSAGES.DISPATCHER_INTER_WAREHOUSE_FORBIDDEN,
    });
    expect(mocks.updateRouteById).not.toHaveBeenCalled();
  });
});

describe("routeService.changeStatus", () => {
  it("updates the route status", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());
    mocks.updateRouteById.mockResolvedValue(
      buildExistingWarehouseRoute({ status: ROUTE_STATUSES.INACTIVE }),
    );

    await expect(
      routeService.changeStatus(routeId, ROUTE_STATUSES.INACTIVE),
    ).resolves.toMatchObject({ status: ROUTE_STATUSES.INACTIVE });
  });

  it("rejects an invalid status", async () => {
    await expect(
      routeService.changeStatus(routeId, "archived"),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ROUTE_MESSAGES.INVALID_STATUS,
    });
  });

  it("blocks a dispatcher from changing the status of an inter-warehouse route", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());

    await expect(
      routeService.changeStatus(
        routeId,
        ROUTE_STATUSES.INACTIVE,
        dispatcherUser,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: ROUTE_MESSAGES.DISPATCHER_INTER_WAREHOUSE_FORBIDDEN,
    });
    expect(mocks.updateRouteById).not.toHaveBeenCalled();
  });
});

describe("routeService.deleteById and restoreById", () => {
  it("blocks deletion when the route has been used", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());
    mocks.countOrders.mockResolvedValue(2);

    await expect(routeService.deleteById(routeId)).rejects.toMatchObject({
      statusCode: 400,
      message: ROUTE_MESSAGES.CANNOT_DELETE_USED_ROUTE,
    });
    expect(mocks.deleteRouteById).not.toHaveBeenCalled();
  });

  it("deletes an unused route", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());
    mocks.deleteRouteById.mockResolvedValue(
      buildExistingWarehouseRoute({ deletedAt: new Date() }),
    );

    await expect(routeService.deleteById(routeId)).resolves.toMatchObject({
      _id: routeId,
      deletedAt: expect.any(Date),
    });
  });

  it("restores a soft-deleted route", async () => {
    mocks.findRouteById.mockResolvedValue(
      buildExistingWarehouseRoute({ deletedAt: new Date() }),
    );
    mocks.restoreRouteById.mockResolvedValue(buildExistingWarehouseRoute());

    await expect(routeService.restoreById(routeId)).resolves.toMatchObject({
      _id: routeId,
      deletedAt: null,
    });
  });

  it("rejects restoring a route that is not deleted", async () => {
    mocks.findRouteById.mockResolvedValue(buildExistingWarehouseRoute());

    await expect(routeService.restoreById(routeId)).rejects.toMatchObject({
      statusCode: 400,
      message: ROUTE_MESSAGES.NOT_DELETED,
    });
  });
});

describe("routeService.getById", () => {
  it("throws 404 when the route is missing", async () => {
    mocks.findRouteById.mockResolvedValue(null);

    await expect(routeService.getById(routeId)).rejects.toMatchObject({
      statusCode: 404,
      message: ROUTE_MESSAGES.NOT_FOUND,
    });
  });
});
