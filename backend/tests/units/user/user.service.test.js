import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  startSession: vi.fn(),
  create: vi.fn(),
  findById: vi.fn(),
  findByEmail: vi.fn(),
  findByPhone: vi.fn(),
  findPassword: vi.fn(),
  findAll: vi.fn(),
  countAll: vi.fn(),
  searchPaginated: vi.fn(),
  countSearch: vi.fn(),
  updateById: vi.fn(),
  customerCreate: vi.fn(),
  driverCreate: vi.fn(),
  staffCreate: vi.fn(),
  dispatcherCreate: vi.fn(),
  accountantCreate: vi.fn(),
  fleetManagerCreate: vi.fn(),
  getCustomerByUserId: vi.fn(),
  getDriverByUserId: vi.fn(),
  getStaffByUserId: vi.fn(),
  getDispatcherByUserId: vi.fn(),
  getAccountantByUserId: vi.fn(),
  getFleetManagerByUserId: vi.fn(),
  updateDriverStatus: vi.fn(),
  updateStaffStatus: vi.fn(),
  updateDispatcherStatus: vi.fn(),
  updateAccountantStatus: vi.fn(),
  updateFleetManagerStatus: vi.fn(),
}));

vi.mock("mongoose", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    default: { ...actual.default, startSession: mocks.startSession },
  };
});

vi.mock("../../../src/modules/user/user.repository.js", () => ({
  default: {
    create: mocks.create,
    findById: mocks.findById,
    findByEmail: mocks.findByEmail,
    findByPhone: mocks.findByPhone,
    findPassword: mocks.findPassword,
    findAll: mocks.findAll,
    countAll: mocks.countAll,
    searchPaginated: mocks.searchPaginated,
    countSearch: mocks.countSearch,
    updateById: mocks.updateById,
  },
}));

vi.mock("../../../src/modules/customer/customer.service.js", () => ({
  default: {
    create: mocks.customerCreate,
    getByUserId: mocks.getCustomerByUserId,
  },
}));

vi.mock("../../../src/modules/driver/driver.service.js", () => ({
  default: {
    create: mocks.driverCreate,
    getByUserId: mocks.getDriverByUserId,
    updateStatus: mocks.updateDriverStatus,
  },
}));

vi.mock("../../../src/modules/staff/staff.service.js", () => ({
  default: {
    create: mocks.staffCreate,
    getByUserId: mocks.getStaffByUserId,
    updateStatus: mocks.updateStaffStatus,
  },
}));

vi.mock("../../../src/modules/dispatcher/dispatcher.service.js", () => ({
  default: {
    create: mocks.dispatcherCreate,
    getByUserId: mocks.getDispatcherByUserId,
    updateStatus: mocks.updateDispatcherStatus,
  },
}));

vi.mock("../../../src/modules/accountant/accountant.service.js", () => ({
  default: {
    create: mocks.accountantCreate,
    getByUserId: mocks.getAccountantByUserId,
    updateStatus: mocks.updateAccountantStatus,
  },
}));

vi.mock("../../../src/modules/fleetManager/fleetManager.service.js", () => ({
  default: {
    create: mocks.fleetManagerCreate,
    getByUserId: mocks.getFleetManagerByUserId,
    updateStatus: mocks.updateFleetManagerStatus,
  },
}));

import {
  COMMON_MESSAGES,
  USER_MESSAGES,
} from "../../../src/constants/messages.js";
import { ApiError } from "../../../src/utils/ApiError.js";
import { ROLES } from "../../../src/constants/user/roles.js";
import { USER_STATUSES } from "../../../src/constants/user/userStatuses.js";
import userService from "../../../src/modules/user/user.service.js";

const userId = "user-1";
const user = {
  _id: userId,
  email: "user@example.com",
  phone: "0123456789",
  fullName: "Test User",
  role: ROLES.CUSTOMER,
  status: USER_STATUSES.ACTIVE,
};

const transaction = {
  startTransaction: vi.fn(),
  commitTransaction: vi.fn().mockResolvedValue(undefined),
  abortTransaction: vi.fn().mockResolvedValue(undefined),
  endSession: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.startSession.mockResolvedValue(transaction);
  mocks.findById.mockResolvedValue(user);
  mocks.findByEmail.mockResolvedValue(null);
  mocks.findByPhone.mockResolvedValue(null);
  mocks.findPassword.mockResolvedValue({ password: "stored-hash" });
  mocks.findAll.mockResolvedValue([user]);
  mocks.countAll.mockResolvedValue(21);
  mocks.searchPaginated.mockResolvedValue([user]);
  mocks.countSearch.mockResolvedValue(21);
  mocks.updateById.mockResolvedValue(user);
});

describe("userService.createWithHashedPassword", () => {
  it("creates an accountant profile in the user creation transaction", async () => {
    const accountantUser = {
      ...user,
      role: ROLES.ACCOUNTANT,
    };
    mocks.create.mockResolvedValue(accountantUser);

    await userService.createWithHashedPassword({
      email: "accountant@example.com",
      passwordHash: "hashed-password",
      phone: "0123456789",
      fullName: "Test Accountant",
      role: ROLES.ACCOUNTANT,
    });

    expect(mocks.accountantCreate).toHaveBeenCalledWith(
      { userId: accountantUser._id },
      transaction,
    );
    expect(transaction.commitTransaction).toHaveBeenCalled();
    expect(transaction.endSession).toHaveBeenCalled();
  });

  it("rejects duplicate normalized emails and phone numbers", async () => {
    mocks.findByEmail.mockResolvedValueOnce(user);
    await expect(
      userService.createWithHashedPassword({
        email: " User@Example.com ",
        passwordHash: "hashed-password",
        phone: "0123456789",
        fullName: "Test User",
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: USER_MESSAGES.EMAIL_EXISTS,
    });
    expect(mocks.findByEmail).toHaveBeenCalledWith("user@example.com");

    mocks.findByPhone.mockResolvedValueOnce(user);
    await expect(
      userService.createWithHashedPassword({
        email: "new@example.com",
        passwordHash: "hashed-password",
        phone: " 0123456789 ",
        fullName: "Test User",
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: USER_MESSAGES.PHONE_EXISTS,
    });
    expect(mocks.findByPhone).toHaveBeenCalledWith("0123456789");
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects missing password hash", async () => {
    await expect(
      userService.createWithHashedPassword({
        email: "user@example.com",
        passwordHash: "",
        phone: "0123456789",
        fullName: "Test User",
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COMMON_MESSAGES.ALL_FIELDS_REQUIRED,
    });
  });
});

describe("userService.updateMe", () => {
  it("trims profile fields and permits retaining the current phone number", async () => {
    mocks.findByPhone.mockResolvedValue(user);

    await userService.updateMe(userId, {
      phone: " 0123456789 ",
      fullName: "  Updated Name ",
    });

    expect(mocks.updateById).toHaveBeenCalledWith(userId, {
      phone: "0123456789",
      fullName: "Updated Name",
    });
  });

  it("rejects another user's phone number and missing user records", async () => {
    mocks.findByPhone.mockResolvedValueOnce({ _id: "another-user" });
    await expect(
      userService.updateMe(userId, { phone: "0987654321" }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: USER_MESSAGES.PHONE_EXISTS,
    });
    expect(mocks.updateById).not.toHaveBeenCalled();

    mocks.updateById.mockResolvedValueOnce(null);
    await expect(
      userService.updateMe(userId, { fullName: "Updated Name" }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: USER_MESSAGES.NOT_FOUND,
    });
  });
});

describe("userService authentication data access", () => {
  it("retrieves a password hash by user ID", async () => {
    await expect(userService.getPasswordHash(userId)).resolves.toEqual({
      password: "stored-hash",
    });

    expect(mocks.findPassword).toHaveBeenCalledWith(userId);
  });

  it("updates password hash", async () => {
    await userService.updatePasswordHash(userId, "new-hash");

    expect(mocks.updateById).toHaveBeenCalledWith(userId, {
      password: "new-hash",
    });
  });

  it("updates the last login timestamp", async () => {
    await userService.updateLastLoginAt(userId);

    expect(mocks.updateById).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({ lastLoginAt: expect.any(Date) }),
    );
  });
});

describe("userService.searchPaginated", () => {
  it("escapes search text and returns filtered pagination", async () => {
    const result = await userService.searchPaginated("  A+B ", {
      page: 2,
      limit: 5,
      filter: { role: ROLES.CUSTOMER },
    });

    expect(mocks.searchPaginated).toHaveBeenCalledWith("A\\+B", {
      skip: 5,
      limit: 5,
      filter: { role: ROLES.CUSTOMER },
    });
    expect(mocks.countSearch).toHaveBeenCalledWith("A\\+B", {
      role: ROLES.CUSTOMER,
    });
    expect(result).toEqual({
      data: [user],
      pagination: {
        page: 2,
        limit: 5,
        totalUsers: 21,
        totalPages: 5,
      },
    });
  });

  it("returns an empty page for a blank search without querying the repository", async () => {
    await expect(
      userService.searchPaginated("   ", { page: 2, limit: 5 }),
    ).resolves.toEqual({
      data: [],
      pagination: {
        page: 2,
        limit: 5,
        totalUsers: 0,
        totalPages: 0,
      },
    });

    expect(mocks.searchPaginated).not.toHaveBeenCalled();
    expect(mocks.countSearch).not.toHaveBeenCalled();
  });
});

describe("userService.updateById and updateRole preconditions", () => {
  it("activates an existing accountant profile when assigning the accountant role", async () => {
    mocks.getAccountantByUserId.mockResolvedValueOnce({ _id: "accountant-1" });
    mocks.updateById.mockResolvedValueOnce({
      ...user,
      role: ROLES.ACCOUNTANT,
    });

    await userService.updateRole(userId, ROLES.ACCOUNTANT);

    expect(mocks.updateAccountantStatus).toHaveBeenCalledWith(
      "accountant-1",
      "active",
      transaction,
    );
    expect(transaction.commitTransaction).toHaveBeenCalled();
  });

  it("creates an accountant profile when the role changes and no profile exists", async () => {
    mocks.getAccountantByUserId.mockRejectedValueOnce(
      new ApiError(404, "Accountant not found"),
    );
    mocks.updateById.mockResolvedValueOnce({
      ...user,
      role: ROLES.ACCOUNTANT,
    });

    await userService.updateRole(userId, ROLES.ACCOUNTANT);

    expect(mocks.accountantCreate).toHaveBeenCalledWith(
      { userId },
      transaction,
    );
    expect(transaction.commitTransaction).toHaveBeenCalled();
  });

  it("synchronizes accountant profile status with the user account", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.ACCOUNTANT,
    });
    mocks.getAccountantByUserId.mockResolvedValueOnce({
      _id: "accountant-1",
    });

    await userService.updateStatus(userId, USER_STATUSES.LOCKED);

    expect(mocks.updateById).toHaveBeenCalledWith(
      userId,
      { status: USER_STATUSES.LOCKED },
      transaction,
    );
    expect(mocks.updateAccountantStatus).toHaveBeenCalledWith(
      "accountant-1",
      "inactive",
      transaction,
    );
    expect(transaction.commitTransaction).toHaveBeenCalled();
  });

  it("rejects an email already belonging to a different user", async () => {
    mocks.findByEmail.mockResolvedValueOnce({ _id: "another-user" });

    await expect(
      userService.updateById(userId, { email: " OTHER@EXAMPLE.COM " }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: USER_MESSAGES.EMAIL_EXISTS,
    });

    expect(mocks.findByEmail).toHaveBeenCalledWith("other@example.com");
    expect(mocks.updateById).not.toHaveBeenCalled();
  });

  it("requires an active user before assigning any employee role", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...user,
      status: USER_STATUSES.INACTIVE,
    });

    await expect(
      userService.updateRole(userId, ROLES.DISPATCHER, {
        dispatcherData: { warehouseId: "warehouse-1" },
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.DISPATCHER_USER_NOT_ACTIVE,
    });

    mocks.findById.mockResolvedValueOnce({
      ...user,
      status: USER_STATUSES.LOCKED,
    });

    await expect(
      userService.updateRole(userId, ROLES.DRIVER, {
        driverData: { licenseNumber: "DL-1" },
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.DRIVER_USER_NOT_ACTIVE,
    });

    mocks.findById.mockResolvedValueOnce({
      ...user,
      status: USER_STATUSES.INACTIVE,
    });

    await expect(
      userService.updateRole(userId, ROLES.WAREHOUSE_STAFF, {
        staffData: { warehouseId: "warehouse-1" },
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: USER_MESSAGES.STAFF_USER_NOT_ACTIVE,
    });
  });

  it("deactivates old driver and warehouse staff profiles when changing away from those roles", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.DRIVER,
    });
    mocks.getDriverByUserId.mockResolvedValueOnce({ _id: "driver-1" });
    mocks.getCustomerByUserId.mockResolvedValueOnce({ _id: "customer-1" });
    mocks.updateById.mockResolvedValueOnce({
      ...user,
      role: ROLES.CUSTOMER,
    });

    await userService.updateRole(userId, ROLES.CUSTOMER);

    expect(mocks.updateDriverStatus).toHaveBeenCalledWith(
      "driver-1",
      USER_STATUSES.INACTIVE,
      transaction,
    );

    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.WAREHOUSE_STAFF,
    });
    mocks.getStaffByUserId.mockResolvedValueOnce({ _id: "staff-1" });
    mocks.getCustomerByUserId.mockResolvedValueOnce({ _id: "customer-1" });
    mocks.updateById.mockResolvedValueOnce({
      ...user,
      role: ROLES.CUSTOMER,
    });

    await userService.updateRole(userId, ROLES.CUSTOMER);

    expect(mocks.updateStaffStatus).toHaveBeenCalledWith(
      "staff-1",
      USER_STATUSES.INACTIVE,
      transaction,
    );
  });

  it("creates a fleet manager profile when creating a user with fleet_manager role", async () => {
    const fleetManagerUser = {
      ...user,
      role: ROLES.FLEET_MANAGER,
    };
    mocks.create.mockResolvedValue(fleetManagerUser);

    await userService.createWithHashedPassword({
      email: "fleet@example.com",
      passwordHash: "hashed-password",
      phone: "0123456789",
      fullName: "Fleet Manager",
      role: ROLES.FLEET_MANAGER,
    });

    expect(mocks.fleetManagerCreate).toHaveBeenCalledWith(
      { userId: fleetManagerUser._id },
      transaction,
    );
    expect(transaction.commitTransaction).toHaveBeenCalled();
  });

  it("synchronizes fleet manager profile status with the user account", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.FLEET_MANAGER,
    });
    mocks.getFleetManagerByUserId.mockResolvedValueOnce({
      _id: "fleet-manager-1",
    });

    await userService.updateStatus(userId, USER_STATUSES.LOCKED);

    expect(mocks.updateFleetManagerStatus).toHaveBeenCalledWith(
      "fleet-manager-1",
      "inactive",
      transaction,
    );
    expect(transaction.commitTransaction).toHaveBeenCalled();
  });

  it("synchronizes driver profile status in both directions (locked -> inactive, active -> active)", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.DRIVER,
    });
    mocks.getDriverByUserId.mockResolvedValueOnce({ _id: "driver-1" });

    await userService.updateStatus(userId, USER_STATUSES.LOCKED);

    expect(mocks.updateDriverStatus).toHaveBeenCalledWith(
      "driver-1",
      USER_STATUSES.INACTIVE,
      transaction,
    );

    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.DRIVER,
      status: USER_STATUSES.LOCKED,
    });
    mocks.getDriverByUserId.mockResolvedValueOnce({ _id: "driver-1" });

    await userService.updateStatus(userId, USER_STATUSES.ACTIVE);

    expect(mocks.updateDriverStatus).toHaveBeenLastCalledWith(
      "driver-1",
      USER_STATUSES.ACTIVE,
      transaction,
    );
  });

  it("synchronizes warehouse staff and dispatcher profile status when deactivating and reactivating", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.WAREHOUSE_STAFF,
    });
    mocks.getStaffByUserId.mockResolvedValueOnce({ _id: "staff-1" });

    await userService.updateStatus(userId, USER_STATUSES.INACTIVE);

    expect(mocks.updateStaffStatus).toHaveBeenCalledWith(
      "staff-1",
      USER_STATUSES.INACTIVE,
      transaction,
    );

    mocks.findById.mockResolvedValueOnce({
      ...user,
      role: ROLES.DISPATCHER,
      status: USER_STATUSES.INACTIVE,
    });
    mocks.getDispatcherByUserId.mockResolvedValueOnce({ _id: "dispatcher-1" });

    await userService.updateStatus(userId, USER_STATUSES.ACTIVE);

    expect(mocks.updateDispatcherStatus).toHaveBeenCalledWith(
      "dispatcher-1",
      USER_STATUSES.ACTIVE,
      transaction,
    );
  });
});
