import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getTypeById: vi.fn(),
  create: vi.fn(),
  findAll: vi.fn(),
  countAll: vi.fn(),
  findIds: vi.fn(),
  findById: vi.fn(),
  findByPlateNumber: vi.fn(),
  updateById: vi.fn(),
  countOpenUsageLogsByVehicleId: vi.fn(),
  getByUserId: vi.fn(),
}));

vi.mock("../../../src/modules/vehicle/vehicle.repository.js", () => ({
  default: {
    create: mocks.create,
    findAll: mocks.findAll,
    countAll: mocks.countAll,
    findIds: mocks.findIds,
    findById: mocks.findById,
    findByPlateNumber: mocks.findByPlateNumber,
    updateById: mocks.updateById,
  },
}));

vi.mock("../../../src/modules/vehicle/vehicleType.service.js", () => ({
  default: {
    getById: mocks.getTypeById,
  },
}));

vi.mock("../../../src/modules/vehicle/vehicleUsageLog.repository.js", () => ({
  default: {
    countOpenByVehicleId: mocks.countOpenUsageLogsByVehicleId,
  },
}));

vi.mock("../../../src/modules/driver/driver.service.js", () => ({
  default: {
    getByUserId: mocks.getByUserId,
  },
}));

import { ApiError } from "../../../src/utils/ApiError.js";
import { VEHICLE_MESSAGES } from "../../../src/constants/messages.js";
import { ROLES } from "../../../src/constants/roles.js";
import vehicleService from "../../../src/modules/vehicle/vehicle.service.js";

const vehicleId = "vehicle-1";
const vehicleTypeId = "type-1";

const existingVehicle = {
  _id: vehicleId,
  plateNumber: "51A-123.45",
  vehicleTypeId,
  currentOdometer: 1000,
  status: "available",
};

const validVehiclePayload = {
  plateNumber: "51A-123.45",
  vehicleTypeId,
  brand: "Toyota",
  model: "Hilux",
  yearManufactured: 2022,
  capacityWeight: 1000,
  capacityVolume: 10,
  registrationExpiryDate: "2035-01-01",
  insuranceExpiryDate: "2035-01-01",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getTypeById.mockResolvedValue({ _id: vehicleTypeId, deletedAt: null });
  mocks.findByPlateNumber.mockResolvedValue(null);
  mocks.findById.mockResolvedValue(existingVehicle);
  mocks.create.mockResolvedValue({ _id: vehicleId });
  mocks.findAll.mockResolvedValue([]);
  mocks.countAll.mockResolvedValue(0);
  mocks.updateById.mockResolvedValue(existingVehicle);
  mocks.countOpenUsageLogsByVehicleId.mockResolvedValue(0);
});

describe("vehicleService.create", () => {
  it("creates a vehicle in the shared fleet after checking its type", async () => {
    mocks.create.mockResolvedValue({ _id: vehicleId });

    const result = await vehicleService.create(validVehiclePayload);

    expect(result).toEqual({ _id: vehicleId });
    expect(mocks.getTypeById).toHaveBeenCalledWith(vehicleTypeId);
    expect(mocks.create).toHaveBeenCalledWith(validVehiclePayload);
  });

  it("rejects duplicate plate numbers before creating a vehicle", async () => {
    mocks.findByPlateNumber.mockResolvedValue(existingVehicle);

    await expect(
      vehicleService.create(validVehiclePayload),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: VEHICLE_MESSAGES.PLATE_EXISTS,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects a missing vehicle type", async () => {
    mocks.getTypeById.mockRejectedValue(
      new ApiError(404, VEHICLE_MESSAGES.TYPE_NOT_FOUND),
    );

    await expect(
      vehicleService.create(validVehiclePayload),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: VEHICLE_MESSAGES.TYPE_NOT_FOUND,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("vehicleService vehicle access and updates", () => {
  it("returns paginated vehicles using the provided filter for fleet managers", async () => {
    const filter = { status: "available" };
    mocks.findAll.mockResolvedValue([existingVehicle]);
    mocks.countAll.mockResolvedValue(11);

    const result = await vehicleService.getAll({
      filter,
      page: 2,
      limit: 5,
      user: { role: ROLES.FLEET_MANAGER, userId: "fm-1" },
    });

    expect(mocks.findAll).toHaveBeenCalledWith({ filter, skip: 5, limit: 5 });
    expect(mocks.countAll).toHaveBeenCalledWith(filter);
    expect(result.pagination).toEqual({
      page: 2,
      limit: 5,
      total: 11,
      totalPages: 3,
    });
  });

  it("rejects lookup of an unknown vehicle", async () => {
    mocks.findById.mockResolvedValue(null);

    await expect(vehicleService.getById(vehicleId)).rejects.toMatchObject({
      statusCode: 404,
      message: VEHICLE_MESSAGES.NOT_FOUND,
    });
  });

  it("rejects decreasing the odometer", async () => {
    await expect(
      vehicleService.updateOdometer(vehicleId, 999),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: VEHICLE_MESSAGES.ODO_LESS_THAN_CURRENT,
    });
    expect(mocks.updateById).not.toHaveBeenCalled();
  });

  it("updates the odometer when the new value is not lower", async () => {
    await vehicleService.updateOdometer(vehicleId, 1200);

    expect(mocks.updateById).toHaveBeenCalledWith(
      vehicleId,
      { currentOdometer: 1200 },
      null,
    );
  });

  it("does not mark a vehicle available while it has an open usage log", async () => {
    const session = {};
    mocks.countOpenUsageLogsByVehicleId.mockResolvedValue(1);

    await expect(
      vehicleService.changeStatus(vehicleId, "available", session),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: VEHICLE_MESSAGES.VEHICLE_IN_USE,
    });
    expect(mocks.updateById).not.toHaveBeenCalled();
  });

  it("updates a non-available status without opening a transaction", async () => {
    const session = {};

    await vehicleService.changeStatus(vehicleId, "maintenance", session);

    expect(mocks.updateById).toHaveBeenCalledWith(
      vehicleId,
      { status: "maintenance" },
      session,
    );
    expect(mocks.countOpenUsageLogsByVehicleId).not.toHaveBeenCalled();
  });
});
