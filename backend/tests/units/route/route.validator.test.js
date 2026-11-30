import { describe, expect, it } from "vitest";

import routeValidator from "../../../src/modules/route/route.validator.js";

const originWarehouseId = "507f1f77bcf86cd799439011";
const destinationWarehouseId = "507f1f77bcf86cd799439012";

const validCoordinateRoute = {
  origin: { latitude: 21.0285, longitude: 105.8048 },
  destination: { latitude: 20.9989, longitude: 105.8522 },
  expectedDuration: 25,
};

describe("routeValidator.createSchema", () => {
  it("accepts a point-to-point route", () => {
    const result = routeValidator.createSchema.validate(validCoordinateRoute);

    expect(result.error).toBeUndefined();
    expect(result.value).toMatchObject(validCoordinateRoute);
  });

  it("accepts warehouse endpoints and an optional responsible warehouse", () => {
    const result = routeValidator.createSchema.validate({
      origin: { warehouseId: originWarehouseId },
      destination: { warehouseId: destinationWarehouseId },
      responsibleWarehouseId: originWarehouseId,
      expectedDuration: 90,
    });

    expect(result.error).toBeUndefined();
  });

  it("rejects an endpoint that defines both a warehouse and coordinates", () => {
    const result = routeValidator.createSchema.validate({
      ...validCoordinateRoute,
      origin: {
        warehouseId: originWarehouseId,
        latitude: 21.0285,
        longitude: 105.8048,
      },
    });

    expect(result.error).toBeDefined();
  });

  it("rejects an endpoint that defines only one coordinate", () => {
    const result = routeValidator.createSchema.validate({
      ...validCoordinateRoute,
      origin: { latitude: 21.0285 },
    });

    expect(result.error).toBeDefined();
  });

  it("rejects identical endpoints", () => {
    const sameCoordinates = routeValidator.createSchema.validate({
      ...validCoordinateRoute,
      destination: { ...validCoordinateRoute.origin },
    });
    expect(sameCoordinates.error).toBeDefined();

    const sameWarehouse = routeValidator.createSchema.validate({
      origin: { warehouseId: originWarehouseId },
      destination: { warehouseId: originWarehouseId.toUpperCase() },
      expectedDuration: 90,
    });
    expect(sameWarehouse.error).toBeDefined();
  });

  it("requires a positive expected duration and rejects a manual distance", () => {
    expect(
      routeValidator.createSchema.validate({
        ...validCoordinateRoute,
        expectedDuration: 0,
      }).error,
    ).toBeDefined();

    expect(
      routeValidator.createSchema.validate({
        ...validCoordinateRoute,
        distance: 10,
      }).error,
    ).toBeDefined();
  });
});

describe("routeValidator.updateSchema", () => {
  it("requires at least one field", () => {
    const result = routeValidator.updateSchema.validate({});

    expect(result.error).toBeDefined();
    expect(result.error.details[0].type).toBe("object.min");
  });

  it("accepts partial endpoint and duration updates", () => {
    const result = routeValidator.updateSchema.validate({
      origin: { latitude: 10, longitude: 106 },
      expectedDuration: 30,
    });

    expect(result.error).toBeUndefined();
  });

  it("rejects identical endpoints when both are provided", () => {
    const result = routeValidator.updateSchema.validate({
      origin: { latitude: 10, longitude: 106 },
      destination: { latitude: 10, longitude: 106 },
    });

    expect(result.error).toBeDefined();
  });
});

describe("routeValidator.statusSchema", () => {
  it("accepts supported statuses and rejects unknown ones", () => {
    expect(
      routeValidator.statusSchema.validate({ status: "active" }).error,
    ).toBeUndefined();
    expect(
      routeValidator.statusSchema.validate({ status: "inactive" }).error,
    ).toBeUndefined();
    expect(
      routeValidator.statusSchema.validate({ status: "archived" }).error,
    ).toBeDefined();
    expect(routeValidator.statusSchema.validate({}).error).toBeDefined();
  });
});

describe("routeValidator.querySchema", () => {
  it("accepts valid filters", () => {
    const result = routeValidator.querySchema.validate({
      page: 2,
      limit: 25,
      responsibleWarehouseId: originWarehouseId,
      status: "active",
      routeType: "point_to_point",
    });

    expect(result.error).toBeUndefined();
  });

  it("rejects invalid filters", () => {
    expect(
      routeValidator.querySchema.validate({ page: 0 }).error,
    ).toBeDefined();
    expect(
      routeValidator.querySchema.validate({ limit: 101 }).error,
    ).toBeDefined();
    expect(
      routeValidator.querySchema.validate({ status: "archived" }).error,
    ).toBeDefined();
    expect(
      routeValidator.querySchema.validate({ routeType: "unknown" }).error,
    ).toBeDefined();
    expect(
      routeValidator.querySchema.validate({ originWarehouseId: "bad-id" })
        .error,
    ).toBeDefined();
  });
});

describe("routeValidator.paramSchema", () => {
  it("requires a valid Mongo ObjectId in routeId", () => {
    expect(
      routeValidator.paramSchema.validate({ routeId: originWarehouseId }).error,
    ).toBeUndefined();

    expect(
      routeValidator.paramSchema.validate({ routeId: "invalid-id" }).error,
    ).toBeDefined();
  });
});
