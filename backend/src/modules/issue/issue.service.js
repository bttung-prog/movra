import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import { TRIP_TYPES } from "../../constants/trip/tripTypes.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { ISSUE_STATUSES } from "../../constants/issue/issueStatuses.js";
import { SHIPPING_MODES } from "../../constants/pricing/shippingModes.js";
import {
  INVENTORY_STATUSES,
  INVENTORY_CONDITIONS,
} from "../../constants/inventory/inventoryStatuses.js";
import {
  ISSUE_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import {
  getActorUserId,
  getActorUserIdString,
} from "../../utils/actor.util.js";
import { generateCode } from "../../utils/generateCode.js";
import { checkWarehouseAccess } from "../../utils/checkWarehouseAccess.js";
import { escapeRegex } from "../../utils/regexUtils.js";

import tripService from "../trip/trip.service.js";
import orderService from "../order/order.service.js";
import orderTrackingLogService from "../order/orderTrackingLog.service.js";
import orderNotificationService from "../order/orderNotification.service.js";
import warehouseNotificationService from "../warehouse/warehouseNotification.service.js";
import goodsCategoryService from "../goodsCategory/goodsCategory.service.js";
import warehouseService from "../warehouse/warehouse.service.js";
import userService from "../user/user.service.js";
import inventoryService from "../inventory/inventory.service.js";

import issueRepository from "./issue.repository.js";

const validateIssue = (issue) => {
  if (!issue) {
    throw new ApiError(404, ISSUE_MESSAGES.NOT_FOUND);
  }
};

/**
 * Creates a completed warehouse goods-issue record for a stored order, marks its inventory as issued, and advances order status.
 *
 * @param {Object} payload - Warehouse issue creation payload.
 * @param {string} payload.orderId - ID of the stored order being issued out of the warehouse.
 * @param {string} [payload.goodsCategoryId] - Optional goods category ID validated against the inventory record.
 * @param {string} payload.warehouseId - ID of the warehouse issuing the order.
 * @param {string} payload.tripId - ID of the trip the order is assigned to.
 * @param {string} payload.issuedBy - User ID of the staff member issuing the goods.
 * @param {number} payload.quantity - Issued quantity (must exactly match the inventory quantity).
 * @param {string} [payload.note] - Optional issue note.
 * @param {Object|null} [currentUser=null] - Authenticated user performing the action (used for warehouse-staff scope checks and notifications).
 *
 * @returns {Promise<Object>} Newly created and populated goods-issue document in `COMPLETED` status.
 *
 * @description
 * Business Logic:
 * - Enforces warehouse scoping for `WAREHOUSE_STAFF` actors (must be assigned to `warehouseId`).
 * - Validates the trip is `planned` or `in_progress`, the order is not `DIRECT` shipping mode, the order status is `stored`, and the order is assigned to `tripId`.
 * - Validates existence of the warehouse, optional `goodsCategoryId`, and `issuedBy` user.
 * - Inside a MongoDB transaction, verifies the order's inventory in `warehouseId` exists, is not deleted, has status `IN_STOCK`, is not `DAMAGED`, matches `quantity`, and (if supplied) matches `goodsCategoryId`.
 * - Generates a unique `IS-` issue code with up to 5 retry attempts.
 * - Resolves the order's target status (`TRANSPORTING` for `TRANSFER` trips; `OUT_FOR_DELIVERY` otherwise).
 *
 * Side Effects:
 * - Runs a MongoDB transaction that creates the `COMPLETED` issue document, marks the inventory record as issued (`inventoryService.markAsIssuedByOrderId`), and creates an `orderTrackingLog` entry (transitioning the order to `targetStatus`).
 * - After commit, sends an order status change notification (`orderNotificationService.notifyOrderStatusChanged`) and a warehouse issue-created notification (`warehouseNotificationService.notifyIssueCreated`).
 *
 * @throws {ApiError} 400 - Invalid trip/order status, `DIRECT` order, order not assigned to `tripId`, missing `issuedBy`, inventory not `IN_STOCK`/damaged, quantity mismatch, or goods category mismatch.
 * @throws {ApiError} 403 - `WAREHOUSE_STAFF` actor is unassigned or does not belong to `warehouseId`.
 * @throws {ApiError} 404 - Trip, order, warehouse, goods category, `issuedBy` user, or inventory record not found.
 * @throws {ApiError} 500 - Failed to generate a unique issue code after 5 attempts.
 */
const create = async (
  { orderId, goodsCategoryId, warehouseId, tripId, issuedBy, quantity, note },
  currentUser = null,
) => {
  if (currentUser && currentUser.role === ROLES.WAREHOUSE_STAFF) {
    if (!currentUser.warehouseId) {
      throw new ApiError(403, ISSUE_MESSAGES.STAFF_NOT_ASSIGNED);
    }
    if (currentUser.warehouseId.toString() !== warehouseId.toString()) {
      throw new ApiError(403, ISSUE_MESSAGES.NOT_AUTHORIZED_WAREHOUSE);
    }
  }

  const trip = await tripService.getById(tripId, true);
  if (trip.status !== "planned" && trip.status !== "in_progress") {
    throw new ApiError(400, ISSUE_MESSAGES.TRIP_STATUS_INVALID(trip.status));
  }

  const order = await orderService.getById(orderId, true);

  if (order.shippingMode === SHIPPING_MODES.DIRECT) {
    throw new ApiError(400, ISSUE_MESSAGES.DIRECT_ORDER_NOT_ALLOWED);
  }

  if (order.status !== "stored") {
    throw new ApiError(
      400,
      ISSUE_MESSAGES.ORDER_STATUS_NOT_STORED(order.status),
    );
  }

  const orderTripId = order.tripId?._id
    ? order.tripId._id.toString()
    : order.tripId?.toString();
  if (!orderTripId) {
    throw new ApiError(400, ISSUE_MESSAGES.ORDER_NOT_ASSIGNED_TRIP);
  }

  if (orderTripId !== tripId.toString()) {
    throw new ApiError(400, ISSUE_MESSAGES.ORDER_ASSIGNED_DIFFERENT_TRIP);
  }

  const warehouse = await warehouseService.getById(warehouseId, true, true);

  if (goodsCategoryId) {
    await goodsCategoryService.getById(goodsCategoryId);
  }

  if (!issuedBy) {
    throw new ApiError(400, ISSUE_MESSAGES.ISSUED_BY_REQUIRED);
  }

  await userService.getById(issuedBy);

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const inventory = await inventoryService.getByWarehouseAndOrder(
      warehouseId,
      orderId,
      session,
    );
    if (!inventory || inventory.deletedAt) {
      throw new ApiError(404, ISSUE_MESSAGES.INVENTORY_NOT_FOUND);
    }

    if (inventory.status !== INVENTORY_STATUSES.IN_STOCK) {
      throw new ApiError(400, ISSUE_MESSAGES.INVENTORY_NOT_IN_STOCK);
    }

    if (inventory.condition === INVENTORY_CONDITIONS.DAMAGED) {
      throw new ApiError(400, ISSUE_MESSAGES.CANNOT_ISSUE_DAMAGED);
    }

    if (inventory.quantity !== quantity) {
      throw new ApiError(400, ISSUE_MESSAGES.QTY_MISMATCH(inventory.quantity));
    }

    const inventoryCategoryId = inventory.goodsCategoryId?._id
      ? inventory.goodsCategoryId._id.toString()
      : inventory.goodsCategoryId?.toString();

    if (
      goodsCategoryId &&
      inventoryCategoryId &&
      goodsCategoryId.toString() !== inventoryCategoryId
    ) {
      throw new ApiError(400, ISSUE_MESSAGES.CATEGORY_MISMATCH);
    }

    const resolvedCategoryId = inventoryCategoryId;

    let issueCode;
    let isUnique = false;
    let attempts = 0;

    while (!isUnique && attempts < 5) {
      issueCode = generateCode("IS-");
      const existing = await issueRepository.findByIssueCode(issueCode);
      if (!existing) {
        isUnique = true;
      }
      attempts += 1;
    }

    if (!isUnique) {
      throw new ApiError(500, ISSUE_MESSAGES.CODE_GEN_FAILED);
    }

    const newIssue = await issueRepository.create(
      {
        issueCode,
        orderId,
        goodsCategoryId: resolvedCategoryId,
        warehouseId,
        tripId,
        issuedBy,
        quantity,
        note,
        status: ISSUE_STATUSES.COMPLETED,
        issuedAt: new Date(),
      },
      session,
    );

    await inventoryService.markAsIssuedByOrderId(orderId, warehouseId, session);

    const targetStatus =
      trip.type === TRIP_TYPES.TRANSFER
        ? ORDER_STATUSES.TRANSPORTING
        : ORDER_STATUSES.OUT_FOR_DELIVERY;

    await orderTrackingLogService.create({
      orderId,
      tripId,
      status: targetStatus,
      notes: `Hàng xuất kho theo phiếu ${issueCode}`,
      changedBy: issuedBy,
      session,
    });

    await session.commitTransaction();

    await orderNotificationService.notifyOrderStatusChanged(
      order,
      order.status,
      targetStatus,
      currentUser,
      {
        notes: `Hàng xuất kho theo phiếu ${issueCode}`,
        eventKey: newIssue?._id ? String(newIssue._id) : null,
      },
    );

    await warehouseNotificationService.notifyIssueCreated({
      issue: newIssue,
      order,
      warehouse,
      actor: currentUser,
    });

    return await issueRepository.findById(newIssue._id);
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Retrieves a paginated list of goods-issue records with dynamic filtering, sorting, and warehouse-staff scoping.
 *
 * @param {Object} [query={}] - Query, filter, pagination, and sort parameters.
 * @param {number|string} [query.page=1] - Page number.
 * @param {number|string} [query.limit=10] - Items per page.
 * @param {string} [query.issueCode] - Partial issue code matched via escaped case-insensitive regex.
 * @param {string} [query.warehouseId] - Warehouse ID filter (ignored/overridden for `WAREHOUSE_STAFF`).
 * @param {string} [query.orderId] - Filter by order ID.
 * @param {string} [query.goodsCategoryId] - Filter by goods category ID.
 * @param {string} [query.tripId] - Filter by trip ID.
 * @param {string} [query.issuedBy] - Filter by issuing user ID.
 * @param {string} [query.status] - Filter by issue status.
 * @param {string|Date} [query.fromDate] - Inclusive start date (normalized to UTC `00:00:00.000`) for `issuedAt`.
 * @param {string|Date} [query.toDate] - Inclusive end date (normalized to UTC `23:59:59.999`) for `issuedAt`.
 * @param {string} [query.sortBy] - Field name to sort by (defaults to `createdAt` descending).
 * @param {string} [query.sortOrder] - Sort direction (`"asc"` for ascending, descending otherwise).
 * @param {Object|null} [currentUser=null] - Authenticated user used to enforce `WAREHOUSE_STAFF` scoping.
 *
 * @returns {Promise<{ data: Array<Object>, pagination: { page: number, limit: number, total: number, totalPages: number } }>} Paginated goods-issue list and metadata.
 *
 * @description
 * Business Logic:
 * - Forces `filter.warehouseId = currentUser.warehouseId` for `WAREHOUSE_STAFF` actors and rejects staff without an assigned warehouse.
 * - Builds optional filters including regex-escaped `issueCode` search and full-UTC-day date boundaries on `issuedAt`.
 * - Fetches matching issue records and total count in parallel.
 *
 * Side Effects:
 * - None (read-only database queries).
 *
 * @throws {ApiError} 403 - `WAREHOUSE_STAFF` actor has no assigned `warehouseId`.
 */
const getAll = async (query = {}, currentUser = null) => {
  const page = parseInt(query.page, 10) || 1;
  const limit = parseInt(query.limit, 10) || 10;
  const skip = (page - 1) * limit;

  const filter = {};

  if (query.issueCode) {
    filter.issueCode = {
      $regex: escapeRegex(query.issueCode.trim()),
      $options: "i",
    };
  }

  const isWarehouseScoped = currentUser?.role === ROLES.WAREHOUSE_STAFF;

  if (isWarehouseScoped) {
    if (!currentUser.warehouseId) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.STAFF_NOT_ASSIGNED);
    }
    filter.warehouseId = currentUser.warehouseId;
  } else if (query.warehouseId) {
    filter.warehouseId = query.warehouseId;
  }

  if (query.orderId) {
    filter.orderId = query.orderId;
  }

  if (query.goodsCategoryId) {
    filter.goodsCategoryId = query.goodsCategoryId;
  }

  if (query.tripId) {
    filter.tripId = query.tripId;
  }

  if (query.issuedBy) {
    filter.issuedBy = query.issuedBy;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.fromDate || query.toDate) {
    filter.issuedAt = {};
    if (query.fromDate) {
      const fromDate = new Date(query.fromDate);
      fromDate.setUTCHours(0, 0, 0, 0);
      filter.issuedAt.$gte = fromDate;
    }

    if (query.toDate) {
      const toDate = new Date(query.toDate);
      toDate.setUTCHours(23, 59, 59, 999);
      filter.issuedAt.$lte = toDate;
    }
  }

  let sort = { createdAt: -1 };
  if (query.sortBy) {
    const order = query.sortOrder === "asc" ? 1 : -1;
    sort = { [query.sortBy]: order };
  }

  const [issues, total] = await Promise.all([
    issueRepository.findAll({ filter, skip, limit, sort }),
    issueRepository.countAll({ filter }),
  ]);

  return {
    data: issues,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getById = async (issueId, currentUser = null) => {
  const issue = await issueRepository.findById(issueId);

  validateIssue(issue);

  checkWarehouseAccess(
    issue.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  return issue;
};

const getByCode = async (issueCode, currentUser = null) => {
  const issue = await issueRepository.findByIssueCode(issueCode);

  validateIssue(issue);

  checkWarehouseAccess(
    issue.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  return issue;
};

const getByOrderId = async (orderId, currentUser = null) => {
  const scopedWarehouseId =
    currentUser?.role === ROLES.WAREHOUSE_STAFF
      ? currentUser.warehouseId
      : null;

  const issue = await issueRepository.findByOrderId(orderId, scopedWarehouseId);

  validateIssue(issue);

  checkWarehouseAccess(
    issue.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  return issue;
};

/**
 * Retrieves paginated goods-issue records associated with a specific trip, enforcing driver and warehouse-staff authorization.
 *
 * @param {string} tripId - ID of the trip whose issues are queried.
 * @param {Object} [options={}] - Pagination and sorting options.
 * @param {number} [options.page=1] - Page number.
 * @param {number} [options.limit=10] - Items per page.
 * @param {Object} [options.sort={ createdAt: -1 }] - MongoDB sort specification.
 * @param {Object|null} [currentUser=null] - Authenticated actor used for driver-assignment and warehouse scoping checks.
 *
 * @returns {Promise<{ data: Array<Object>, pagination: { page: number, limit: number, total: number, totalPages: number } }>} Paginated trip issues and metadata.
 *
 * @description
 * Business Logic:
 * - Verifies that the trip exists via `tripService.getById`.
 * - For `DRIVER` actors, verifies the driver is assigned to the trip (matching either `driverId` or the driver's `userId`).
 * - For `WAREHOUSE_STAFF` actors, requires an assigned `warehouseId` and scopes returned issues to that warehouse.
 * - Fetches trip issues and total count in parallel.
 *
 * Side Effects:
 * - None (read-only database queries).
 *
 * @throws {ApiError} 403 - `DRIVER` is not assigned to the trip, or `WAREHOUSE_STAFF` has no assigned `warehouseId`.
 * @throws {ApiError} 404 - Trip not found.
 */
const getByTripId = async (
  tripId,
  { page = 1, limit = 10, sort = { createdAt: -1 } } = {},
  currentUser = null,
) => {
  const trip = await tripService.getById(tripId, true);

  if (currentUser && currentUser.role === ROLES.DRIVER) {
    const assignedDriverId = trip.driverId?._id
      ? trip.driverId._id.toString()
      : trip.driverId?.toString();

    const driverUserId = trip.driverId?.userId?._id
      ? trip.driverId.userId._id.toString()
      : trip.driverId?.userId?.toString();

    const currentDriverId = currentUser.driverId
      ? currentUser.driverId.toString()
      : null;

    const currentUserId = currentUser.userId
      ? currentUser.userId.toString()
      : null;

    const isAuthorized =
      (currentDriverId && assignedDriverId === currentDriverId) ||
      (currentUserId && driverUserId === currentUserId);

    if (!isAuthorized) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.ACCESS_DENIED);
    }
  }

  const tripIssueFilter = {};
  const isWarehouseScopedTrip = currentUser?.role === ROLES.WAREHOUSE_STAFF;

  if (currentUser && isWarehouseScopedTrip) {
    if (!currentUser.warehouseId) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.STAFF_NOT_ASSIGNED);
    }
    tripIssueFilter.warehouseId = currentUser.warehouseId;
  }

  const skip = (page - 1) * limit;

  const [issues, total] = await Promise.all([
    issueRepository.findByTripId(tripId, {
      skip,
      limit,
      sort,
      filter: tripIssueFilter,
    }),
    issueRepository.countByTripId(tripId, tripIssueFilter),
  ]);

  return {
    data: issues,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

/**
 * Cancels a goods-issue record, restores inventory back to `IN_STOCK`, and reverts the order status to `stored`.
 *
 * @param {string} issueId - ID of the goods-issue record to cancel.
 * @param {Object} [payload={}] - Optional cancellation options.
 * @param {string} [payload.note] - Optional updated note to save on the cancelled issue (falls back to existing note).
 * @param {Object|null} [currentUser=null] - Authenticated user requesting cancellation.
 *
 * @returns {Promise<Object>} Updated goods-issue document in `CANCELLED` status.
 *
 * @description
 * Business Logic:
 * - Loads the issue via `getById` (verifying warehouse access) and rejects if already `CANCELLED`.
 * - For `WAREHOUSE_STAFF` actors, enforces that the user belongs to the issue's warehouse and is the original `issuedBy` user.
 * - Inside a MongoDB transaction, re-validates that the issue is not yet `CANCELLED`, the order is still `out_for_delivery` or `transporting`, the trip is still `planned`, and the inventory record exists and is not deleted.
 * - Uses atomic conditional updates for both issue cancellation (`cancelAtomic`) and inventory restoration (`markAsInStockAtomic`) to guard against concurrent state changes.
 *
 * Side Effects:
 * - Runs a MongoDB transaction that marks the issue as `CANCELLED`, restores the inventory record to `IN_STOCK`, and creates an `orderTrackingLog` entry reverting the order status to `stored`.
 * - After commit, sends a warehouse issue-cancelled notification via `warehouseNotificationService.notifyIssueCancelled`.
 *
 * @throws {ApiError} 400 - Issue is already `CANCELLED`, order is no longer `out_for_delivery`/`transporting`, or trip is no longer `planned`.
 * @throws {ApiError} 403 - Actor lacks warehouse access, or `WAREHOUSE_STAFF` is not the original issuer in the same warehouse.
 * @throws {ApiError} 404 - Issue, warehouse, order, trip, or inventory record not found.
 * @throws {ApiError} 409 - Issue was concurrently modified, or inventory is no longer in issued state.
 */
const cancel = async (issueId, { note } = {}, currentUser = null) => {
  const existingIssue = await getById(issueId, currentUser);

  if (existingIssue.status === ISSUE_STATUSES.CANCELLED) {
    throw new ApiError(400, ISSUE_MESSAGES.ALREADY_CANCELLED);
  }

  const issueWarehouseId = existingIssue.warehouseId?._id
    ? existingIssue.warehouseId._id.toString()
    : existingIssue.warehouseId?.toString();

  const warehouse = await warehouseService.getById(issueWarehouseId, false);

  if (currentUser && currentUser.role === ROLES.WAREHOUSE_STAFF) {
    const currentUserId = getActorUserIdString(currentUser);

    const issuedBy = existingIssue.issuedBy?._id
      ? existingIssue.issuedBy._id.toString()
      : existingIssue.issuedBy?.toString();

    const isStaffWarehouse =
      currentUser.warehouseId &&
      currentUser.warehouseId.toString() === issueWarehouseId;

    const isAuthorized = isStaffWarehouse && currentUserId === issuedBy;

    if (!isAuthorized) {
      throw new ApiError(403, ISSUE_MESSAGES.CANCEL_NOT_AUTHORIZED);
    }
  }

  const orderId = existingIssue.orderId?._id || existingIssue.orderId;
  const tripId = existingIssue.tripId?._id || existingIssue.tripId;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const latestIssue = await issueRepository.findById(issueId, session);
    if (!latestIssue || latestIssue.status === ISSUE_STATUSES.CANCELLED) {
      throw new ApiError(400, ISSUE_MESSAGES.ALREADY_CANCELLED);
    }

    const latestOrder = await orderService.getById(
      orderId,
      true,
      currentUser,
      session,
    );
    if (
      latestOrder.status !== "out_for_delivery" &&
      latestOrder.status !== "transporting"
    ) {
      throw new ApiError(
        400,
        ISSUE_MESSAGES.CANNOT_CANCEL_ORDER_STATUS(latestOrder.status),
      );
    }

    const latestTrip = await tripService.getById(
      tripId,
      true,
      currentUser,
      session,
    );
    if (latestTrip.status !== "planned") {
      throw new ApiError(
        400,
        ISSUE_MESSAGES.CANNOT_CANCEL_TRIP_STATUS(latestTrip.status),
      );
    }

    const inventory = await inventoryService.getByWarehouseAndOrder(
      issueWarehouseId,
      orderId,
      session,
      currentUser,
    );

    if (!inventory || inventory.deletedAt) {
      throw new ApiError(404, ISSUE_MESSAGES.CANCEL_FAILED_INVENTORY_NOT_FOUND);
    }

    const updated = await issueRepository.cancelAtomic(
      issueId,
      { note: note ?? latestIssue.note },
      session,
    );

    if (!updated) {
      throw new ApiError(409, ISSUE_MESSAGES.CANCEL_FAILED_MODIFIED);
    }

    const restoredInventory = await inventoryService.markAsInStockAtomic(
      inventory._id,
      session,
    );

    if (!restoredInventory) {
      throw new ApiError(409, ISSUE_MESSAGES.CANCEL_FAILED_NOT_ISSUED);
    }

    await orderTrackingLogService.create({
      orderId,
      tripId,
      status: "stored",
      notes: `Hủy phiếu xuất kho ${existingIssue.issueCode}`,
      changedBy:
        getActorUserId(currentUser) ||
        existingIssue.issuedBy?._id ||
        existingIssue.issuedBy,
      session,
    });

    await session.commitTransaction();

    await warehouseNotificationService.notifyIssueCancelled({
      issue: updated,
      order: latestOrder,
      warehouse,
      actor: currentUser,
    });

    return updated;
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    session.endSession();
  }
};

const updateNote = async (issueId, { note }, currentUser = null) => {
  const existingIssue = await getById(issueId, currentUser);

  if (existingIssue.status === ISSUE_STATUSES.CANCELLED) {
    throw new ApiError(400, ISSUE_MESSAGES.CANNOT_UPDATE_CANCELLED);
  }

  checkWarehouseAccess(
    existingIssue.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  const updatedIssue = await issueRepository.updateById(
    issueId,
    { note },
    null,
    {
      status: { $ne: ISSUE_STATUSES.CANCELLED },
    },
  );

  validateIssue(updatedIssue);

  return updatedIssue;
};

export default {
  create,
  getAll,
  getById,
  getByCode,
  getByOrderId,
  getByTripId,
  cancel,
  updateNote,
};
