import { beforeEach, describe, expect, it, vi } from "vitest";

import { ROLES } from "../../../src/constants/user/roles.js";
import {
  TRIP_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../../src/constants/messages.js";

const mocks = vi.hoisted(() => ({
  getDriverByUserId: vi.fn(),
}));

vi.mock("../../../src/modules/driver/driver.service.js", () => ({
  default: {
    getByUserId: mocks.getDriverByUserId,
  },
}));

import tripAccess from "../../../src/modules/trip/trip.access.js";

const driverUser = {
  role: ROLES.DRIVER,
  userId: "user-1",
  driverId: "driver-1",
};

describe("tripAccess driver identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getDriverByUserId.mockResolvedValue({ _id: "driver-1" });
  });

  it("looks up the driver profile by the token userId", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        { _id: "trip-1", driverId: "driver-1" },
        driverUser,
      ),
    ).resolves.toBeUndefined();

    expect(mocks.getDriverByUserId).toHaveBeenCalledWith("user-1");
  });

  it("rejects a driver that is not assigned to the trip", async () => {
    mocks.getDriverByUserId.mockResolvedValue({ _id: "driver-2" });

    await expect(
      tripAccess.assertTripWarehouseAccess(
        { _id: "trip-1", driverId: "driver-1" },
        driverUser,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: TRIP_MESSAGES.NOT_ASSIGNED_DRIVER,
    });
  });

  it("rejects a driver when trip has no assigned driver yet", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        { _id: "trip-1", driverId: null },
        driverUser,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: TRIP_MESSAGES.NOT_ASSIGNED_DRIVER,
    });
    expect(mocks.getDriverByUserId).not.toHaveBeenCalled();
  });

  it("scopes trip filters using the token userId", async () => {
    const filter = await tripAccess.scopeTripFilter(
      { status: "planned" },
      driverUser,
    );

    expect(mocks.getDriverByUserId).toHaveBeenCalledWith("user-1");
    expect(filter).toEqual({
      $and: [{ status: "planned" }, { driverId: "driver-1" }],
    });
  });

  it("uses a populated driver userId without querying the driver service", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        {
          _id: "trip-1",
          driverId: { _id: "driver-1", userId: { _id: "user-1" } },
        },
        driverUser,
      ),
    ).resolves.toBeUndefined();

    expect(mocks.getDriverByUserId).not.toHaveBeenCalled();
  });

  it("rejects a populated driver userId that does not match the token", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        {
          _id: "trip-1",
          driverId: { _id: "driver-1", userId: { _id: "user-2" } },
        },
        driverUser,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: TRIP_MESSAGES.NOT_ASSIGNED_DRIVER,
    });
    expect(mocks.getDriverByUserId).not.toHaveBeenCalled();
  });
});

describe("tripAccess dispatcher and fleet manager scope", () => {
  const dispatcherUser = {
    role: ROLES.DISPATCHER,
    warehouseId: "warehouse-1",
  };
  const fleetManagerUser = {
    role: ROLES.FLEET_MANAGER,
    userId: "fm-user-1",
  };

  it("allows dispatcher access to trips belonging to their warehouse", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        {
          _id: "trip-1",
          warehouseId: "warehouse-1",
          vehicleId: { _id: "vehicle-1" },
        },
        dispatcherUser,
      ),
    ).resolves.toBeUndefined();
  });

  it("rejects dispatcher access to trips belonging to another warehouse", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        {
          _id: "trip-1",
          warehouseId: "warehouse-2",
        },
        dispatcherUser,
      ),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: WAREHOUSE_MESSAGES.ACCESS_DENIED,
    });
  });

  it("scopes dispatcher queries strictly by trip warehouseId", async () => {
    const filter = await tripAccess.scopeTripFilter(
      { deletedAt: null },
      dispatcherUser,
    );

    expect(filter).toEqual({
      $and: [{ deletedAt: null }, { warehouseId: "warehouse-1" }],
    });
  });

  it("allows fleet managers unrestricted access across all warehouse trips", async () => {
    await expect(
      tripAccess.assertTripWarehouseAccess(
        { _id: "trip-1", warehouseId: "warehouse-2" },
        fleetManagerUser,
      ),
    ).resolves.toBeUndefined();

    const filter = await tripAccess.scopeTripFilter(
      { deletedAt: null, status: "pending_assignment" },
      fleetManagerUser,
    );
    expect(filter).toEqual({ deletedAt: null, status: "pending_assignment" });
  });
});
