import { beforeEach, describe, expect, it, vi } from "vitest";

const transaction = {
  startTransaction: vi.fn(),
  commitTransaction: vi.fn().mockResolvedValue(undefined),
  abortTransaction: vi.fn().mockResolvedValue(undefined),
  endSession: vi.fn(),
  withTransaction: vi.fn().mockImplementation((cb) => cb()),
};

const mocks = vi.hoisted(() => ({
  startSession: vi.fn(),
  createAssignment: vi.fn(),
  findByTripId: vi.fn(),
  countByTripId: vi.fn(),
  findAssignmentById: vi.fn(),
  findTripById: vi.fn(),
  updateTripById: vi.fn(),
  createAuditLog: vi.fn(),
  findOverlappingTrip: vi.fn(),
  assertTripWarehouseAccess: vi.fn(),
  validateRouteForTrip: vi.fn(),
  getDriverById: vi.fn(),
  ensureLicenseIsValid: vi.fn(),
  lockDriverForTripSchedule: vi.fn(),
  getVehicleById: vi.fn(),
  lockVehicleForTripSchedule: vi.fn(),
  getUserById: vi.fn(),
  validateVehicleCapacityForTrip: vi.fn(),
  markPendingTripOrdersDriverAssigned: vi.fn(),
  notifyOrderStatusChangedBatch: vi.fn(),
  notifyTripFleetAssigned: vi.fn(),
  notifyTripReassigned: vi.fn(),
}));

vi.mock("mongoose", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: { ...actual.default, startSession: mocks.startSession },
  };
});

vi.mock("../../../src/modules/trip/tripAssignment.repository.js", () => ({
  default: {
    create: mocks.createAssignment,
    findByTripId: mocks.findByTripId,
    countByTripId: mocks.countByTripId,
    findById: mocks.findAssignmentById,
  },
}));

vi.mock("../../../src/modules/trip/trip.repository.js", () => ({
  default: {
    findById: mocks.findTripById,
    updateById: mocks.updateTripById,
    findOverlappingTrip: mocks.findOverlappingTrip,
  },
}));

vi.mock("../../../src/modules/trip/tripAuditLog.repository.js", () => ({
  default: {
    create: mocks.createAuditLog,
  },
}));

vi.mock("../../../src/modules/trip/tripNotification.service.js", () => ({
  default: {
    notifyTripFleetAssigned: mocks.notifyTripFleetAssigned,
    notifyTripReassigned: mocks.notifyTripReassigned,
  },
}));

vi.mock("../../../src/modules/trip/trip.access.js", () => ({
  default: {
    assertTripWarehouseAccess: mocks.assertTripWarehouseAccess,
    validateRouteForTrip: mocks.validateRouteForTrip,
  },
}));

vi.mock("../../../src/modules/driver/driver.service.js", () => ({
  default: {
    getById: mocks.getDriverById,
    ensureLicenseIsValid: mocks.ensureLicenseIsValid,
    lockForTripSchedule: mocks.lockDriverForTripSchedule,
  },
}));

vi.mock("../../../src/modules/vehicle/vehicle.service.js", () => ({
  default: {
    getById: mocks.getVehicleById,
    lockForTripSchedule: mocks.lockVehicleForTripSchedule,
  },
}));

vi.mock("../../../src/modules/user/user.service.js", () => ({
  default: {
    getById: mocks.getUserById,
  },
}));

vi.mock("../../../src/modules/order/orderAssignment.service.js", () => ({
  default: {
    validateVehicleCapacityForTrip: mocks.validateVehicleCapacityForTrip,
    markPendingTripOrdersDriverAssigned:
      mocks.markPendingTripOrdersDriverAssigned,
  },
}));

vi.mock("../../../src/modules/order/orderNotification.service.js", () => ({
  default: {
    notifyOrderStatusChangedBatch: mocks.notifyOrderStatusChangedBatch,
  },
}));

import { TRIP_MESSAGES } from "../../../src/constants/messages.js";
import { TRIP_STATUSES } from "../../../src/constants/tripStatuses.js";
import { USER_STATUSES } from "../../../src/constants/userStatuses.js";
import { VEHICLE_STATUSES } from "../../../src/constants/vehicleStatuses.js";
import { ROLES } from "../../../src/constants/roles.js";
import tripAssignmentService from "../../../src/modules/trip/tripAssignment.service.js";

const warehouseId = "507f191e810c19729de860ea";
const driverId = "507f191e810c19729de860eb";
const newDriverId = "507f191e810c19729de860ec";
const vehicleId = "507f191e810c19729de860ed";
const newVehicleId = "507f191e810c19729de860ee";
const routeId = "507f191e810c19729de860ef";

const baseTrip = {
  _id: "trip-1",
  tripCode: "TRIP-0001",
  status: TRIP_STATUSES.PLANNED,
  deletedAt: null,
  driverId: { _id: driverId },
  vehicleId: { _id: vehicleId },
  routeId: { _id: routeId, originWarehouseId: warehouseId },
  warehouseId,
  totalOrder: 2,
  plannedStart: new Date("2030-05-01T08:00:00.000Z"),
  plannedEnd: new Date("2030-05-01T12:00:00.000Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.startSession.mockResolvedValue(transaction);
  mocks.findTripById.mockResolvedValue(baseTrip);
  mocks.updateTripById.mockResolvedValue({
    ...baseTrip,
    driverId: newDriverId,
    vehicleId: newVehicleId,
  });
  mocks.createAssignment.mockResolvedValue({ _id: "assignment-1" });
  mocks.lockVehicleForTripSchedule.mockResolvedValue(true);
  mocks.lockDriverForTripSchedule.mockResolvedValue(true);
  mocks.findOverlappingTrip.mockResolvedValue(null);
  mocks.validateVehicleCapacityForTrip.mockResolvedValue(undefined);
  mocks.markPendingTripOrdersDriverAssigned.mockResolvedValue({
    updatedCount: 0,
    statusChanges: [],
  });
  mocks.getDriverById.mockResolvedValue({
    _id: newDriverId,
    driverCode: "DR-0002",
    status: USER_STATUSES.ACTIVE,
    licenseExpiryDate: new Date("2035-01-01"),
  });
  mocks.getVehicleById.mockResolvedValue({
    _id: newVehicleId,
    plateNumber: "51A-99999",
    status: VEHICLE_STATUSES.AVAILABLE,
    capacityWeight: 1000,
    capacityVolume: 10,
  });
  mocks.getUserById.mockResolvedValue({
    _id: "user-1",
    status: USER_STATUSES.ACTIVE,
  });
});

describe("tripAssignmentService.assignFleet", () => {
  const pendingTrip = {
    ...baseTrip,
    status: TRIP_STATUSES.PENDING_ASSIGNMENT,
    driverId: null,
    vehicleId: null,
  };

  it("assigns driver and vehicle to a pending_assignment trip, checks capacity, transitions to planned, and notifies", async () => {
    mocks.findTripById.mockResolvedValue(pendingTrip);
    mocks.updateTripById.mockResolvedValue({
      ...pendingTrip,
      driverId: newDriverId,
      vehicleId: newVehicleId,
      status: TRIP_STATUSES.PLANNED,
    });
    const fleetUser = { userId: "fm-1", role: ROLES.FLEET_MANAGER };

    const result = await tripAssignmentService.assignFleet(
      "trip-1",
      { driverId: newDriverId, vehicleId: newVehicleId },
      fleetUser,
    );

    expect(mocks.createAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        tripId: "trip-1",
        newDriverId,
        newVehicleId,
        changedBy: "fm-1",
      }),
      transaction,
    );

    expect(mocks.validateVehicleCapacityForTrip).toHaveBeenCalledWith(
      "trip-1",
      expect.objectContaining({ _id: newVehicleId }),
    );
    expect(mocks.updateTripById).toHaveBeenCalledWith(
      "trip-1",
      {
        driverId: newDriverId,
        vehicleId: newVehicleId,
        status: TRIP_STATUSES.PLANNED,
      },
      transaction,
    );
    expect(mocks.markPendingTripOrdersDriverAssigned).toHaveBeenCalled();
    expect(mocks.createAuditLog).toHaveBeenCalledWith(
      expect.objectContaining({
        tripId: "trip-1",
        action: "fleet_assigned",
      }),
      transaction,
    );
    expect(mocks.notifyTripFleetAssigned).toHaveBeenCalledWith(
      expect.objectContaining({
        trip: expect.objectContaining({ status: TRIP_STATUSES.PLANNED }),
      }),
    );
    expect(result.trip.status).toBe(TRIP_STATUSES.PLANNED);
  });

  it("rejects assignFleet if trip is not in pending_assignment status", async () => {
    await expect(
      tripAssignmentService.assignFleet("trip-1", {
        driverId: newDriverId,
        vehicleId: newVehicleId,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.CANNOT_ASSIGN_FLEET_STATUS(TRIP_STATUSES.PLANNED),
    });
  });

  it("rejects assignFleet if either driverId or vehicleId is missing", async () => {
    await expect(
      tripAssignmentService.assignFleet("trip-1", { driverId: newDriverId }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.FLEET_BOTH_REQUIRED,
    });
  });
});

describe("tripAssignmentService.reassign", () => {
  it("throws 404 if trip not found", async () => {
    mocks.findTripById.mockResolvedValue(null);

    await expect(
      tripAssignmentService.reassign("missing-trip", {
        newDriverId,
        reason: "Driver sick",
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: TRIP_MESSAGES.NOT_FOUND,
    });
  });

  it("throws 400 if trip is already deleted", async () => {
    mocks.findTripById.mockResolvedValue({
      ...baseTrip,
      deletedAt: new Date(),
    });

    await expect(
      tripAssignmentService.reassign("trip-1", {
        newDriverId,
        reason: "Driver sick",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.ALREADY_DELETED,
    });
  });

  it("throws 400 if trip is PENDING_ASSIGNMENT", async () => {
    mocks.findTripById.mockResolvedValue({
      ...baseTrip,
      status: TRIP_STATUSES.PENDING_ASSIGNMENT,
      driverId: null,
      vehicleId: null,
    });

    await expect(
      tripAssignmentService.reassign("trip-1", {
        newDriverId,
        reason: "Driver sick",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.CANNOT_REASSIGN_PENDING_ASSIGNMENT,
    });
  });

  it("throws 400 if trip is COMPLETED or CANCELLED", async () => {
    mocks.findTripById.mockResolvedValue({
      ...baseTrip,
      status: TRIP_STATUSES.COMPLETED,
    });

    await expect(
      tripAssignmentService.reassign("trip-1", {
        newDriverId,
        reason: "Driver sick",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.CANNOT_REASSIGN_STATUS(TRIP_STATUSES.COMPLETED),
    });
  });

  it("throws 400 if trip is IN_PROGRESS", async () => {
    mocks.findTripById.mockResolvedValue({
      ...baseTrip,
      status: TRIP_STATUSES.IN_PROGRESS,
    });

    await expect(
      tripAssignmentService.reassign("trip-1", {
        newDriverId,
        reason: "Driver sick",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.CANNOT_REASSIGN_IN_PROGRESS,
    });
  });

  it("throws 400 if neither newDriverId nor newVehicleId is provided", async () => {
    await expect(
      tripAssignmentService.reassign("trip-1", {
        reason: "Driver sick",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.REASSIGN_PARAMS_REQUIRED,
    });
  });

  it("throws 400 if new driver is not active", async () => {
    mocks.getDriverById.mockResolvedValue({
      _id: newDriverId,
      status: USER_STATUSES.INACTIVE,
      licenseExpiryDate: new Date("2035-01-01"),
    });

    await expect(
      tripAssignmentService.reassign("trip-1", {
        newDriverId,
        reason: "Driver change",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.NEW_DRIVER_NOT_ACTIVE,
    });
  });

  it("throws 400 if new vehicle is in MAINTENANCE", async () => {
    mocks.getVehicleById.mockResolvedValue({
      _id: newVehicleId,
      status: VEHICLE_STATUSES.MAINTENANCE,
    });

    await expect(
      tripAssignmentService.reassign("trip-1", {
        newVehicleId,
        reason: "Vehicle change",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.NEW_VEHICLE_NOT_AVAILABLE(
        VEHICLE_STATUSES.MAINTENANCE,
      ),
    });
  });

  it("successfully reassigns driver and vehicle with capacity check, transaction, and audit log", async () => {
    const result = await tripAssignmentService.reassign(
      "trip-1",
      {
        newDriverId,
        newVehicleId,
        reason: "Optimization",
      },
      { userId: "user-1", role: ROLES.FLEET_MANAGER },
    );

    expect(mocks.validateVehicleCapacityForTrip).toHaveBeenCalledWith(
      "trip-1",
      expect.objectContaining({ _id: newVehicleId }),
    );
    expect(mocks.createAssignment).toHaveBeenCalledWith(
      expect.objectContaining({
        tripId: "trip-1",
        oldDriverId: driverId,
        newDriverId,
        oldVehicleId: vehicleId,
        newVehicleId,
        reason: "Optimization",
        changedBy: "user-1",
      }),
      transaction,
    );
    expect(mocks.updateTripById).toHaveBeenCalledWith(
      "trip-1",
      { driverId: newDriverId, vehicleId: newVehicleId },
      transaction,
    );
    expect(mocks.createAuditLog).toHaveBeenCalled();
    expect(result).toHaveProperty("trip");
    expect(result).toHaveProperty("assignment");
  });

  it("rejects reassigning when neither driver nor vehicle actually changes", async () => {
    await expect(
      tripAssignmentService.reassign(
        "trip-1",
        {
          newDriverId: driverId,
          newVehicleId: vehicleId,
          reason: "No-op",
        },
        { userId: "user-1", role: ROLES.FLEET_MANAGER },
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: TRIP_MESSAGES.REASSIGN_NO_CHANGE,
    });
    expect(mocks.createAssignment).not.toHaveBeenCalled();
    expect(mocks.notifyTripReassigned).not.toHaveBeenCalled();
  });
});

describe("tripAssignmentService.getAssignmentsByTripId", () => {
  it("returns paginated assignments for a trip", async () => {
    const assignments = [{ _id: "assignment-1" }, { _id: "assignment-2" }];
    mocks.findByTripId.mockResolvedValue(assignments);
    mocks.countByTripId.mockResolvedValue(2);

    const result = await tripAssignmentService.getAssignmentsByTripId(
      "trip-1",
      { page: 1, limit: 10 },
      { userId: "user-1" },
    );

    expect(mocks.findByTripId).toHaveBeenCalledWith("trip-1", {
      skip: 0,
      limit: 10,
    });
    expect(result).toEqual({
      data: assignments,
      pagination: {
        page: 1,
        limit: 10,
        total: 2,
        totalPages: 1,
      },
    });
  });
});
