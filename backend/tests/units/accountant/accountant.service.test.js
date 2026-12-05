import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getUserById: vi.fn(),
  findAll: vi.fn(),
  countAll: vi.fn(),
  findById: vi.fn(),
  findByUserId: vi.fn(),
  findByCode: vi.fn(),
  create: vi.fn(),
  updateById: vi.fn(),
  generateCode: vi.fn(),
}));

vi.mock("../../../src/modules/user/user.service.js", () => ({
  default: { getById: mocks.getUserById },
}));

vi.mock("../../../src/modules/accountant/accountant.repository.js", () => ({
  default: {
    findAll: mocks.findAll,
    countAll: mocks.countAll,
    findById: mocks.findById,
    findByUserId: mocks.findByUserId,
    findByCode: mocks.findByCode,
    create: mocks.create,
    updateById: mocks.updateById,
  },
}));

vi.mock("../../../src/utils/generateCode.js", () => ({
  generateCode: mocks.generateCode,
}));

import { ROLES } from "../../../src/constants/roles.js";
import { USER_STATUSES } from "../../../src/constants/userStatuses.js";
import {
  ACCOUNTANT_MESSAGES,
  USER_MESSAGES,
} from "../../../src/constants/messages.js";
import accountantService from "../../../src/modules/accountant/accountant.service.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getUserById.mockResolvedValue({
    role: ROLES.ACCOUNTANT,
    status: USER_STATUSES.ACTIVE,
  });
  mocks.findAll.mockResolvedValue([]);
  mocks.countAll.mockResolvedValue(0);
  mocks.findById.mockResolvedValue({
    _id: "accountant-1",
    userId: { _id: "user-1" },
    accountantCode: "ACC-12345678",
    status: USER_STATUSES.INACTIVE,
  });
  mocks.findByUserId.mockResolvedValue(null);
  mocks.findByCode.mockResolvedValue(null);
  mocks.generateCode.mockReturnValue("ACC-12345678");
  mocks.create.mockResolvedValue({
    accountantCode: "ACC-12345678",
    status: "active",
  });
  mocks.updateById.mockImplementation((id, data) =>
    Promise.resolve({ _id: id, ...data }),
  );
});

describe("accountantService.create", () => {
  it("creates a unique accountant profile for an active accountant user", async () => {
    await expect(
      accountantService.create({ userId: "user-1" }, "session-1"),
    ).resolves.toMatchObject({
      accountantCode: "ACC-12345678",
      status: "active",
    });

    expect(mocks.getUserById).toHaveBeenCalledWith("user-1", "session-1");
    expect(mocks.generateCode).toHaveBeenCalledWith("ACC-");
    expect(mocks.findByCode).toHaveBeenCalledWith("ACC-12345678", "session-1");
    expect(mocks.create).toHaveBeenCalledWith(
      {
        userId: "user-1",
        accountantCode: "ACC-12345678",
      },
      "session-1",
    );
  });

  it("rejects users without the accountant role", async () => {
    mocks.getUserById.mockResolvedValueOnce({
      role: ROLES.DISPATCHER,
      status: USER_STATUSES.ACTIVE,
    });

    await expect(
      accountantService.create({ userId: "user-1" }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.ACCOUNTANT_ROLE_INVALID,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects duplicate accountant profiles", async () => {
    mocks.findByUserId.mockResolvedValueOnce({ _id: "accountant-1" });

    await expect(
      accountantService.create({ userId: "user-1" }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: ACCOUNTANT_MESSAGES.ALREADY_EXISTS,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("retries code generation on duplicate accountantCode outside a transaction", async () => {
    mocks.generateCode
      .mockReturnValueOnce("ACC-11111111")
      .mockReturnValueOnce("ACC-22222222");
    mocks.create
      .mockRejectedValueOnce({
        code: 11000,
        keyPattern: { accountantCode: 1 },
      })
      .mockResolvedValueOnce({
        accountantCode: "ACC-22222222",
        status: "active",
      });

    await expect(
      accountantService.create({ userId: "user-1" }),
    ).resolves.toMatchObject({
      accountantCode: "ACC-22222222",
      status: "active",
    });
    expect(mocks.create).toHaveBeenCalledTimes(2);
  });

  it("throws 409 on duplicate accountantCode inside a transaction", async () => {
    mocks.create.mockRejectedValueOnce({
      code: 11000,
      keyPattern: { accountantCode: 1 },
    });

    await expect(
      accountantService.create({ userId: "user-1" }, "session-1"),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: ACCOUNTANT_MESSAGES.CODE_ALREADY_EXISTS,
    });
    expect(mocks.create).toHaveBeenCalledTimes(1);
  });
});

describe("accountantService.getAll", () => {
  it("forwards filter and pagination to repository", async () => {
    await accountantService.getAll({
      filter: { status: "active" },
      page: 2,
      limit: 5,
    });

    expect(mocks.findAll).toHaveBeenCalledWith({
      filter: { status: "active" },
      skip: 5,
      limit: 5,
    });
    expect(mocks.countAll).toHaveBeenCalledWith({ status: "active" });
  });
});

describe("accountantService.getByCode", () => {
  it("trims accountantCode before querying", async () => {
    mocks.findByCode.mockResolvedValueOnce({
      _id: "accountant-1",
      accountantCode: "ACC-12345678",
    });

    await expect(
      accountantService.getByCode("  ACC-12345678  "),
    ).resolves.toMatchObject({ accountantCode: "ACC-12345678" });

    expect(mocks.findByCode).toHaveBeenCalledWith("ACC-12345678");
  });
});

describe("accountantService.updateStatus", () => {
  it("trims status before checking active user guard", async () => {
    mocks.getUserById.mockResolvedValueOnce({
      role: ROLES.ACCOUNTANT,
      status: USER_STATUSES.INACTIVE,
    });

    await expect(
      accountantService.updateStatus("accountant-1", " active "),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.ACCOUNTANT_USER_NOT_ACTIVE,
    });
    expect(mocks.updateById).not.toHaveBeenCalled();
  });

  it("throws ACCOUNTANT_ROLE_INVALID when activating a user without accountant role", async () => {
    mocks.getUserById.mockResolvedValueOnce({
      role: ROLES.CUSTOMER,
      status: USER_STATUSES.ACTIVE,
    });

    await expect(
      accountantService.updateStatus("accountant-1", USER_STATUSES.ACTIVE),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.ACCOUNTANT_ROLE_INVALID,
    });
    expect(mocks.updateById).not.toHaveBeenCalled();
  });

  it("activates accountant with trimmed status when user is an active accountant", async () => {
    await expect(
      accountantService.updateStatus("accountant-1", " active ", "session-1"),
    ).resolves.toMatchObject({
      _id: "accountant-1",
      status: USER_STATUSES.ACTIVE,
    });

    expect(mocks.updateById).toHaveBeenCalledWith(
      "accountant-1",
      { status: USER_STATUSES.ACTIVE },
      "session-1",
    );
  });
});

describe("accountantService.deleteById", () => {
  it("marks accountant inactive", async () => {
    await expect(
      accountantService.deleteById("accountant-1"),
    ).resolves.toMatchObject({
      _id: "accountant-1",
      status: USER_STATUSES.INACTIVE,
    });

    expect(mocks.updateById).toHaveBeenCalledWith(
      "accountant-1",
      { status: USER_STATUSES.INACTIVE },
      null,
    );
  });
});
