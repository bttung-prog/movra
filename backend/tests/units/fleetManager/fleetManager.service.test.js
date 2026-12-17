import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUserById: vi.fn(),
  findByUserId: vi.fn(),
  findByCode: vi.fn(),
  findById: vi.fn(),
  findAll: vi.fn(),
  countAll: vi.fn(),
  create: vi.fn(),
  updateById: vi.fn(),
  generateCode: vi.fn(),
}));

vi.mock("../../../src/modules/user/user.service.js", () => ({
  default: { getById: mocks.getUserById },
}));

vi.mock("../../../src/modules/fleetManager/fleetManager.repository.js", () => ({
  default: {
    findByUserId: mocks.findByUserId,
    findByCode: mocks.findByCode,
    findById: mocks.findById,
    findAll: mocks.findAll,
    countAll: mocks.countAll,
    create: mocks.create,
    updateById: mocks.updateById,
  },
}));

vi.mock("../../../src/utils/generateCode.js", () => ({
  generateCode: mocks.generateCode,
}));

import { ROLES } from "../../../src/constants/user/roles.js";
import { USER_STATUSES } from "../../../src/constants/user/userStatuses.js";
import {
  FLEET_MANAGER_MESSAGES,
  USER_MESSAGES,
} from "../../../src/constants/messages.js";
import fleetManagerService from "../../../src/modules/fleetManager/fleetManager.service.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUserById.mockResolvedValue({
    _id: "user-1",
    role: ROLES.FLEET_MANAGER,
    status: USER_STATUSES.ACTIVE,
  });
  mocks.findByUserId.mockResolvedValue(null);
  mocks.findByCode.mockResolvedValue(null);
  mocks.generateCode.mockReturnValue("FM-12345678");
  mocks.create.mockResolvedValue({
    _id: "fm-1",
    userId: "user-1",
    fleetManagerCode: "FM-12345678",
    status: "active",
  });
});

describe("fleetManagerService.create", () => {
  it("creates a unique fleet manager profile for an active fleet_manager user", async () => {
    await expect(
      fleetManagerService.create({ userId: "user-1" }, "session-1"),
    ).resolves.toMatchObject({
      fleetManagerCode: "FM-12345678",
      status: "active",
    });

    expect(mocks.getUserById).toHaveBeenCalledWith("user-1", "session-1");
    expect(mocks.generateCode).toHaveBeenCalledWith("FM-");
    expect(mocks.create).toHaveBeenCalledWith(
      {
        userId: "user-1",
        fleetManagerCode: "FM-12345678",
      },
      "session-1",
    );
  });

  it("rejects users without the fleet_manager role", async () => {
    mocks.getUserById.mockResolvedValueOnce({
      role: ROLES.DISPATCHER,
      status: USER_STATUSES.ACTIVE,
    });

    await expect(
      fleetManagerService.create({ userId: "user-1" }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.FLEET_MANAGER_ROLE_INVALID,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects inactive fleet_manager users", async () => {
    mocks.getUserById.mockResolvedValueOnce({
      role: ROLES.FLEET_MANAGER,
      status: USER_STATUSES.INACTIVE,
    });

    await expect(
      fleetManagerService.create({ userId: "user-1" }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.FLEET_MANAGER_USER_NOT_ACTIVE,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects duplicate fleet manager profiles", async () => {
    mocks.findByUserId.mockResolvedValueOnce({ _id: "fm-1" });

    await expect(
      fleetManagerService.create({ userId: "user-1" }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: FLEET_MANAGER_MESSAGES.ALREADY_EXISTS,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });
});

describe("fleetManagerService.updateStatus", () => {
  it("reactivates a fleet manager profile when underlying user is active fleet_manager", async () => {
    mocks.findById.mockResolvedValueOnce({
      _id: "fm-1",
      userId: { _id: "user-1" },
      status: "inactive",
    });
    mocks.updateById.mockResolvedValueOnce({
      _id: "fm-1",
      status: "active",
    });

    await expect(
      fleetManagerService.updateStatus("fm-1", "active", "session-1"),
    ).resolves.toMatchObject({ status: "active" });

    expect(mocks.updateById).toHaveBeenCalledWith(
      "fm-1",
      { status: "active" },
      "session-1",
    );
  });

  it("rejects activating a fleet manager when the user role is no longer fleet_manager", async () => {
    mocks.findById.mockResolvedValueOnce({
      _id: "fm-1",
      userId: "user-1",
      status: "inactive",
    });
    mocks.getUserById.mockResolvedValueOnce({
      _id: "user-1",
      role: ROLES.CUSTOMER,
      status: USER_STATUSES.ACTIVE,
    });

    await expect(
      fleetManagerService.updateStatus("fm-1", "active"),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.FLEET_MANAGER_USER_NOT_ACTIVE,
    });
    expect(mocks.updateById).not.toHaveBeenCalled();
  });
});
