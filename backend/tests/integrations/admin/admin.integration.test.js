import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

import { ADMIN_MESSAGES } from "../../../src/constants/messages.js";
import { ApiError } from "../../../src/utils/ApiError.js";

const adminServiceMock = vi.hoisted(() => ({
  createUser: vi.fn(),
  getAllUsers: vi.fn(),
  getUserById: vi.fn(),
  searchUsers: vi.fn(),
  updateUser: vi.fn(),
  changeRoleUser: vi.fn(),
  changeStatusUser: vi.fn(),
  resetPassword: vi.fn(),
}));

const authState = vi.hoisted(() => ({
  user: {
    userId: "507f1f77bcf86cd799439099",
    role: "admin",
  },
}));

vi.mock("../../../src/modules/admin/admin.service.js", () => ({
  default: adminServiceMock,
}));

vi.mock("../../../src/middlewares/auth.middleware.js", () => ({
  default: (req, res, next) => {
    req.user = authState.user;
    next();
  },
}));

vi.mock("../../../src/middlewares/authorize.middleware.js", () => ({
  default:
    (...allowedRoles) =>
    (req, res, next) => {
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return next(new ApiError(403, "Forbidden"));
      }
      next();
    },
}));

import app from "../../../src/app.js";

const targetUserId = "507f1f77bcf86cd799439011";
const validDriverData = {
  idCardNumber: "123456789012",
  dateOfBirth: "1990-01-01",
  gender: "male",
  address: "123 Main Street",
  licenseNumber: "DL-123456",
  licenseType: "B",
  licenseExpiryDate: "2099-01-01",
};

describe("Admin API integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = {
      userId: "507f1f77bcf86cd799439099",
      role: "admin",
    };
  });

  it("searches users with keyword, filters, and pagination", async () => {
    const searchResult = {
      data: [{ _id: targetUserId, fullName: "Nguyen Van An", role: "driver" }],
      pagination: { page: 2, limit: 10, totalUsers: 15, totalPages: 2 },
    };
    adminServiceMock.searchUsers.mockResolvedValue(searchResult);

    const response = await request(app)
      .get("/api/v1/admin/users")
      .set("Origin", "http://localhost:5173")
      .query({
        keyword: "  an  ",
        role: "driver",
        status: "active",
        page: 2,
        limit: 10,
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe(ADMIN_MESSAGES.SEARCH_USERS_SUCCESS);
    expect(response.body.data).toEqual(searchResult);
    expect(adminServiceMock.searchUsers).toHaveBeenCalledWith("an", {
      filter: { role: "driver", status: "active" },
      page: 2,
      limit: 10,
    });
    expect(adminServiceMock.getAllUsers).not.toHaveBeenCalled();
  });

  it("lists users with filters and pagination when keyword is absent", async () => {
    const listResult = {
      data: [{ _id: targetUserId, role: "customer" }],
      pagination: { page: 1, limit: 10, totalUsers: 1, totalPages: 1 },
    };
    adminServiceMock.getAllUsers.mockResolvedValue(listResult);

    const response = await request(app)
      .get("/api/v1/admin/users")
      .set("Origin", "http://localhost:5173")
      .query({ role: "customer", page: 1, limit: 10 });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe(ADMIN_MESSAGES.GET_ALL_USERS_SUCCESS);
    expect(response.body.data).toEqual(listResult);
    expect(adminServiceMock.getAllUsers).toHaveBeenCalledWith({
      filter: { role: "customer" },
      page: 1,
      limit: 10,
    });
    expect(adminServiceMock.searchUsers).not.toHaveBeenCalled();
  });

  it("rejects creating a user with whitespace-only fullName before calling the service", async () => {
    const response = await request(app)
      .post("/api/v1/admin/users")
      .set("Origin", "http://localhost:5173")
      .send({
        email: "user@example.com",
        password: "password123",
        phone: "0123456789",
        fullName: "   ",
        role: "customer",
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(adminServiceMock.createUser).not.toHaveBeenCalled();
  });

  it("rejects invalid driver licenseType when changing user role", async () => {
    const response = await request(app)
      .patch(`/api/v1/admin/users/${targetUserId}/role`)
      .set("Origin", "http://localhost:5173")
      .send({
        role: "driver",
        driverData: { ...validDriverData, licenseType: "INVALID" },
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(adminServiceMock.changeRoleUser).not.toHaveBeenCalled();
  });

  it("changes user role and passes the authenticated admin id", async () => {
    adminServiceMock.changeRoleUser.mockResolvedValue({
      _id: targetUserId,
      role: "driver",
    });

    const response = await request(app)
      .patch(`/api/v1/admin/users/${targetUserId}/role`)
      .set("Origin", "http://localhost:5173")
      .send({
        role: "driver",
        driverData: validDriverData,
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(adminServiceMock.changeRoleUser).toHaveBeenCalledWith(
      targetUserId,
      expect.objectContaining({
        role: "driver",
        driverData: expect.objectContaining({ licenseType: "B" }),
      }),
      authState.user.userId,
    );
  });

  it("returns validation message when resetting password without newPassword", async () => {
    const response = await request(app)
      .patch(`/api/v1/admin/users/${targetUserId}/reset-password`)
      .set("Origin", "http://localhost:5173")
      .send({});

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.errors).toContain("New password is required");
    expect(adminServiceMock.resetPassword).not.toHaveBeenCalled();
  });

  it("blocks non-admin roles with 403", async () => {
    authState.user = {
      userId: targetUserId,
      role: "customer",
    };

    const response = await request(app)
      .get("/api/v1/admin/users")
      .set("Origin", "http://localhost:5173");

    expect(response.status).toBe(403);
    expect(response.body.success).toBe(false);
    expect(adminServiceMock.getAllUsers).not.toHaveBeenCalled();
  });
});
