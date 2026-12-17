import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateById: vi.fn(),
  updateRole: vi.fn(),
  updateStatus: vi.fn(),
  getById: vi.fn(),
  searchPaginated: vi.fn(),
  updatePasswordHash: vi.fn(),
  createAuthUser: vi.fn(),
  revokeRefreshTokenByUserId: vi.fn(),
  hashPassword: vi.fn(),
  notifyRoleChanged: vi.fn(),
}));

vi.mock("../../../src/modules/auth/auth.service.js", () => ({
  default: {
    createUser: mocks.createAuthUser,
    revokeRefreshTokenByUserId: mocks.revokeRefreshTokenByUserId,
  },
}));

vi.mock("../../../src/modules/user/user.service.js", () => ({
  default: {
    getById: mocks.getById,
    searchPaginated: mocks.searchPaginated,
    updateById: mocks.updateById,
    updateRole: mocks.updateRole,
    updateStatus: mocks.updateStatus,
    updatePasswordHash: mocks.updatePasswordHash,
  },
}));

vi.mock("../../../src/modules/user/accountNotification.service.js", () => ({
  default: { notifyRoleChanged: mocks.notifyRoleChanged },
}));

vi.mock("../../../src/utils/password.js", () => ({
  hashPassword: mocks.hashPassword,
}));

import { ADMIN_MESSAGES } from "../../../src/constants/messages.js";
import { ROLES } from "../../../src/constants/user/roles.js";
import { USER_STATUSES } from "../../../src/constants/user/userStatuses.js";
import adminService from "../../../src/modules/admin/admin.service.js";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getById.mockResolvedValue({ _id: "user-1", role: ROLES.ADMIN });
  mocks.notifyRoleChanged.mockResolvedValue(1);
  mocks.hashPassword.mockResolvedValue("hashed-password");
  mocks.updatePasswordHash.mockResolvedValue({ _id: "user-1" });
});

describe("adminService password operations", () => {
  it("delegates user creation to auth service", async () => {
    const userData = {
      email: "user@example.com",
      password: "plain-password",
    };
    mocks.createAuthUser.mockResolvedValue({ _id: "user-1" });

    await expect(adminService.createUser(userData)).resolves.toEqual({
      _id: "user-1",
    });
    expect(mocks.createAuthUser).toHaveBeenCalledWith(userData);
  });

  it("hashes the password and revokes target user refresh tokens", async () => {
    await expect(
      adminService.resetPassword("user-1", "new-password"),
    ).resolves.toEqual({ _id: "user-1" });
    expect(mocks.getById).toHaveBeenCalledWith("user-1");
    expect(mocks.hashPassword).toHaveBeenCalledWith("new-password");
    expect(mocks.updatePasswordHash).toHaveBeenCalledWith(
      "user-1",
      "hashed-password",
    );
    expect(mocks.revokeRefreshTokenByUserId).toHaveBeenCalledWith("user-1");
  });
});

describe("adminService.searchUsers", () => {
  it("delegates paginated search with filter, page, and limit to user service", async () => {
    const paginatedResult = {
      data: [{ _id: "user-1" }],
      pagination: { page: 2, limit: 10, totalUsers: 15, totalPages: 2 },
    };
    mocks.searchPaginated.mockResolvedValue(paginatedResult);

    await expect(
      adminService.searchUsers("an", {
        filter: { role: ROLES.DRIVER, status: USER_STATUSES.ACTIVE },
        page: 2,
        limit: 10,
      }),
    ).resolves.toEqual(paginatedResult);

    expect(mocks.searchPaginated).toHaveBeenCalledWith("an", {
      filter: { role: ROLES.DRIVER, status: USER_STATUSES.ACTIVE },
      page: 2,
      limit: 10,
    });
  });
});

describe("adminService.updateUser", () => {
  it("delegates user update to user service", async () => {
    const updateData = { fullName: "New Name" };
    mocks.updateById.mockResolvedValue({ _id: "user-1", ...updateData });

    await expect(
      adminService.updateUser("user-1", updateData),
    ).resolves.toEqual({ _id: "user-1", fullName: "New Name" });

    expect(mocks.updateById).toHaveBeenCalledWith("user-1", updateData);
  });
});

describe("adminService.changeRoleUser", () => {
  it("prevents an admin from demoting themself", async () => {
    await expect(
      adminService.changeRoleUser(
        "admin-1",
        { role: ROLES.CUSTOMER },
        "admin-1",
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ADMIN_MESSAGES.CANNOT_DEMOTE_SELF,
    });

    expect(mocks.updateRole).not.toHaveBeenCalled();
  });

  it("allows an admin to retain their role and forwards role-specific data", async () => {
    const roleData = {
      role: ROLES.ADMIN,
      dispatcherData: { warehouseId: "warehouse-1" },
    };
    mocks.updateRole.mockResolvedValue({ id: "admin-1", role: ROLES.ADMIN });

    await expect(
      adminService.changeRoleUser("admin-1", roleData, "admin-1"),
    ).resolves.toMatchObject({ role: ROLES.ADMIN });

    expect(mocks.updateRole).toHaveBeenCalledWith("admin-1", ROLES.ADMIN, {
      dispatcherData: roleData.dispatcherData,
    });
    expect(mocks.revokeRefreshTokenByUserId).not.toHaveBeenCalled();
    expect(mocks.notifyRoleChanged).not.toHaveBeenCalled();
  });

  it("revokes refresh tokens and notifies the target user when the role actually changes", async () => {
    const updatedUser = { _id: "user-1", role: ROLES.DRIVER };
    mocks.getById.mockResolvedValueOnce({
      _id: "user-1",
      role: ROLES.CUSTOMER,
    });
    mocks.updateRole.mockResolvedValue(updatedUser);

    await adminService.changeRoleUser(
      "user-1",
      { role: ROLES.DRIVER },
      "admin-1",
    );

    expect(mocks.revokeRefreshTokenByUserId).toHaveBeenCalledWith("user-1");
    expect(mocks.notifyRoleChanged).toHaveBeenCalledWith({
      user: updatedUser,
      userId: "user-1",
      previousRole: ROLES.CUSTOMER,
      role: ROLES.DRIVER,
    });
  });
});

describe("adminService.changeStatusUser", () => {
  it("prevents an admin from deactivating or locking themself", async () => {
    for (const status of [USER_STATUSES.INACTIVE, USER_STATUSES.LOCKED]) {
      await expect(
        adminService.changeStatusUser("admin-1", status, "admin-1"),
      ).rejects.toMatchObject({
        statusCode: 400,
        message: ADMIN_MESSAGES.CANNOT_DEACTIVATE_SELF,
      });
    }

    expect(mocks.updateStatus).not.toHaveBeenCalled();
  });

  it("allows an admin to remain active and revokes refresh tokens when locking or deactivating users", async () => {
    mocks.updateStatus.mockResolvedValue({ id: "user-1" });

    await expect(
      adminService.changeStatusUser("admin-1", USER_STATUSES.ACTIVE, "admin-1"),
    ).resolves.toMatchObject({ id: "user-1" });
    expect(mocks.revokeRefreshTokenByUserId).not.toHaveBeenCalled();

    await adminService.changeStatusUser(
      "user-1",
      USER_STATUSES.LOCKED,
      "admin-1",
    );

    expect(mocks.updateStatus).toHaveBeenNthCalledWith(
      1,
      "admin-1",
      USER_STATUSES.ACTIVE,
    );
    expect(mocks.updateStatus).toHaveBeenNthCalledWith(
      2,
      "user-1",
      USER_STATUSES.LOCKED,
    );
    expect(mocks.revokeRefreshTokenByUserId).toHaveBeenCalledTimes(1);
    expect(mocks.revokeRefreshTokenByUserId).toHaveBeenCalledWith("user-1");
  });
});
