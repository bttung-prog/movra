import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { RECEIPT_STATUSES } from "../../constants/receipt/receiptStatuses.js";
import { SHIPPING_MODES } from "../../constants/pricing/shippingModes.js";
import {
  INVENTORY_STATUSES,
  INVENTORY_CONDITIONS,
} from "../../constants/inventory/inventoryStatuses.js";
import {
  RECEIPT_MESSAGES,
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

import orderService from "../order/order.service.js";
import orderTrackingLogService from "../order/orderTrackingLog.service.js";
import orderNotificationService from "../order/orderNotification.service.js";
import warehouseNotificationService from "../warehouse/warehouseNotification.service.js";
import goodsCategoryService from "../goodsCategory/goodsCategory.service.js";
import warehouseService from "../warehouse/warehouse.service.js";
import userService from "../user/user.service.js";
import inventoryService from "../inventory/inventory.service.js";
import tripService from "../trip/trip.service.js";

import receiptRepository from "./receipt.repository.js";

const validateReceipt = (receipt) => {
  if (!receipt) {
    throw new ApiError(404, RECEIPT_MESSAGES.NOT_FOUND);
  }
};

/**
 * Creates a completed warehouse goods-receipt record for a picked-up or transferring order, adds it to inventory, and updates order status to `stored`.
 *
 * @param {Object} payload - Goods-receipt creation payload.
 * @param {string} payload.orderId - ID of the order being received into the warehouse.
 * @param {string} [payload.goodsCategoryId] - Optional goods category ID validated against the order's `goodCategory`.
 * @param {string} payload.warehouseId - ID of the receiving warehouse.
 * @param {string} payload.receivedBy - User ID of the staff member receiving the goods.
 * @param {number} payload.quantity - Received quantity (must match `order.quantity` when set).
 * @param {string} [payload.condition=INVENTORY_CONDITIONS.GOOD] - Initial condition of the received goods.
 * @param {string} [payload.location="RECEIVING_AREA"] - Initial warehouse storage location for inventory.
 * @param {Date|string} [payload.receivedAt] - Receipt timestamp (defaults to current timestamp).
 * @param {string} [payload.note=""] - Optional receipt note.
 * @param {Object|null} [currentUser=null] - Authenticated actor used for `WAREHOUSE_STAFF` scoping and notifications.
 * @param {Object|null} [session=null] - Optional MongoDB session; starts an internal transaction when null.
 *
 * @returns {Promise<Object>} Newly created and populated goods-receipt document in `COMPLETED` status.
 *
 * @description
 * Business Logic:
 * - Restricts `WAREHOUSE_STAFF` actors to their assigned `warehouseId`.
 * - Validates the order is not `DIRECT` shipping mode and is in `PICKED_UP` or `TRANSPORTING` status.
 * - For `TRANSPORTING` orders, rejects receiving back into the same warehouse and verifies `warehouseId` matches the expected destination warehouse (from order or route).
 * - Validates `quantity`, `goodsCategoryId`, `receivedBy`, active `warehouse`, and ensures the order is not already `IN_STOCK` in the same or another warehouse.
 * - Generates a unique `RC-` receipt code with up to 5 retry attempts (`500` if exhausted).
 * - Inside a MongoDB transaction (internal or caller-provided), records `previousWarehouseId`/`previousOrderStatus`, creates `COMPLETED` receipt and `IN_STOCK` inventory, transitions order to `stored` with `clearTrip: true` and optimistic guards (`expectedStatus`, `expectedWarehouseId`), and syncs the previous trip's `totalOrder`.
 * - Maps MongoDB duplicate-key errors (`code === 11000`) to `409`.
 *
 * Side Effects:
 * - Inserts a `receipt` document, inserts an `IN_STOCK` `inventory` record, creates an `orderTrackingLog` (moving order to `stored`, updating `warehouseId`, clearing `tripId`), and syncs `trip.totalOrder` within the transaction.
 * - When managing an internal transaction, dispatches `orderNotificationService.notifyWarehouseHandoff` and `warehouseNotificationService.notifyReceiptCreated` via `Promise.allSettled` after commit.
 *
 * @throws {ApiError} 400 - `DIRECT` order, invalid order status, same-warehouse transfer, destination warehouse mismatch, quantity/category mismatch, missing category or `receivedBy`, or order already in stock.
 * @throws {ApiError} 403 - `WAREHOUSE_STAFF` actor is unassigned or does not belong to `warehouseId`.
 * @throws {ApiError} 404 - Order, `receivedBy` user, goods category, or warehouse not found.
 * @throws {ApiError} 409 - Order status/warehouse changed concurrently or duplicate-key conflict while processing receipt.
 * @throws {ApiError} 500 - Failed to generate a unique receipt code after 5 attempts.
 */
const create = async (
  {
    orderId,
    goodsCategoryId,
    warehouseId,
    receivedBy,
    quantity,
    condition = INVENTORY_CONDITIONS.GOOD,
    location = "RECEIVING_AREA",
    receivedAt,
    note = "",
  },
  currentUser = null,
  session = null,
) => {
  if (currentUser && currentUser.role === ROLES.WAREHOUSE_STAFF) {
    if (!currentUser.warehouseId) {
      throw new ApiError(403, RECEIPT_MESSAGES.STAFF_NOT_ASSIGNED);
    }
    if (currentUser.warehouseId.toString() !== warehouseId.toString()) {
      throw new ApiError(403, RECEIPT_MESSAGES.NOT_AUTHORIZED_WAREHOUSE);
    }
  }

  const order = await orderService.getById(orderId, true);

  if (order.shippingMode === SHIPPING_MODES.DIRECT) {
    throw new ApiError(400, RECEIPT_MESSAGES.DIRECT_ORDER_NOT_ALLOWED);
  }

  const previousWarehouseId = order.warehouseId || null;
  const previousWarehouseIdString = previousWarehouseId?.toString();
  const receivableStatuses = [
    ORDER_STATUSES.PICKED_UP,
    ORDER_STATUSES.TRANSPORTING,
  ];
  if (!receivableStatuses.includes(order.status)) {
    throw new ApiError(
      400,
      RECEIPT_MESSAGES.ORDER_STATUS_INVALID(order.status),
    );
  }

  if (order.status === ORDER_STATUSES.TRANSPORTING) {
    if (
      previousWarehouseIdString &&
      previousWarehouseIdString === warehouseId.toString()
    ) {
      throw new ApiError(400, RECEIPT_MESSAGES.SAME_WAREHOUSE_TRANSFER);
    }

    const expectedDestinationWarehouseId =
      order.destinationWarehouseId?._id ||
      order.destinationWarehouseId ||
      order.routeId?.destinationWarehouseId?._id ||
      order.routeId?.destinationWarehouseId;

    if (
      expectedDestinationWarehouseId &&
      expectedDestinationWarehouseId.toString() !== warehouseId.toString()
    ) {
      throw new ApiError(400, RECEIPT_MESSAGES.DESTINATION_WAREHOUSE_MISMATCH);
    }
  }

  if (order.quantity && quantity !== order.quantity) {
    throw new ApiError(
      400,
      RECEIPT_MESSAGES.QTY_MISMATCH(quantity, order.quantity),
    );
  }

  const orderCategoryId = order.goodCategory?._id?.toString();

  if (
    goodsCategoryId &&
    orderCategoryId &&
    goodsCategoryId.toString() !== orderCategoryId
  ) {
    throw new ApiError(400, RECEIPT_MESSAGES.CATEGORY_MISMATCH);
  }

  const resolvedCategoryId = orderCategoryId;
  if (!resolvedCategoryId) {
    throw new ApiError(400, RECEIPT_MESSAGES.CATEGORY_REQUIRED);
  }

  if (!receivedBy) {
    throw new ApiError(400, RECEIPT_MESSAGES.RECEIVED_BY_REQUIRED);
  }

  await userService.getById(receivedBy);
  await goodsCategoryService.getById(resolvedCategoryId);
  const warehouse = await warehouseService.getById(warehouseId, true, true);

  const inStockElsewhere = await inventoryService.getInStockByOrderId(orderId);
  if (inStockElsewhere) {
    const stockWarehouseId = inStockElsewhere.warehouseId?._id?.toString();

    if (stockWarehouseId === warehouseId.toString()) {
      throw new ApiError(400, RECEIPT_MESSAGES.ORDER_ALREADY_IN_STOCK);
    } else {
      throw new ApiError(400, RECEIPT_MESSAGES.ORDER_IN_ANOTHER_WAREHOUSE);
    }
  }

  let receiptCode;
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 5) {
    receiptCode = generateCode("RC-");
    const existing = await receiptRepository.findByReceiptCode(receiptCode);
    if (!existing) {
      isUnique = true;
    }
    attempts += 1;
  }

  if (!isUnique) {
    throw new ApiError(500, RECEIPT_MESSAGES.CODE_GEN_FAILED);
  }

  const isInternalSession = !session;
  const dbSession = session || (await mongoose.startSession());
  if (isInternalSession) {
    dbSession.startTransaction();
  }

  try {
    const newReceipt = await receiptRepository.create(
      {
        receiptCode,
        orderId,
        goodsCategoryId: resolvedCategoryId,
        warehouseId,
        previousWarehouseId,
        previousOrderStatus: order.status,
        receivedBy,
        quantity,
        condition,
        receivedAt: receivedAt || new Date(),
        status: RECEIPT_STATUSES.COMPLETED,
        note,
      },
      dbSession,
    );

    await inventoryService.create(
      {
        warehouseId,
        orderId,
        goodsCategoryId: resolvedCategoryId,
        quantity,
        location,
        condition,
        status: INVENTORY_STATUSES.IN_STOCK,
      },
      dbSession,
    );

    await orderTrackingLogService.create({
      orderId,
      tripId: order.tripId?._id || order.tripId,
      status: "stored",
      notes:
        previousWarehouseIdString &&
        previousWarehouseIdString !== warehouseId.toString()
          ? `Chuyển kho từ ${previousWarehouseId} đến ${warehouse.warehouseName} theo phiếu ${receiptCode}`
          : `Hàng đã nhập kho ${warehouse.warehouseName} theo phiếu ${receiptCode}`,
      changedBy: receivedBy,
      warehouseId,
      expectedStatus: order.status,
      expectedWarehouseId: previousWarehouseId,
      clearTrip: true,
      session: dbSession,
    });

    const pickupTripId = order.tripId?._id || order.tripId;
    if (pickupTripId) {
      await tripService.syncTotalOrder(pickupTripId, dbSession);
    }

    if (isInternalSession) {
      await dbSession.commitTransaction();

      await Promise.allSettled([
        orderNotificationService.notifyWarehouseHandoff({
          order,
          fromWarehouseId: previousWarehouseId,
          toWarehouseId: warehouseId,
          receiptId: newReceipt._id,
          actor: currentUser,
        }),
        warehouseNotificationService.notifyReceiptCreated({
          receipt: newReceipt,
          order,
          warehouse,
          actor: currentUser,
        }),
      ]);
    }
    return await receiptRepository.findById(newReceipt._id);
  } catch (error) {
    if (isInternalSession && dbSession.inTransaction()) {
      await dbSession.abortTransaction();
    }
    if (error.code === 11000) {
      throw new ApiError(409, RECEIPT_MESSAGES.ORDER_PROCESSING);
    }
    throw error;
  } finally {
    if (isInternalSession) {
      dbSession.endSession();
    }
  }
};

/**
 * Retrieves a paginated list of goods-receipt records with dynamic filtering, sorting, and warehouse-staff scoping.
 *
 * @param {Object} [query={}] - Query, filter, pagination, and sort parameters.
 * @param {number|string} [query.page=1] - Page number.
 * @param {number|string} [query.limit=10] - Items per page.
 * @param {string} [query.receiptCode] - Partial receipt code matched via escaped case-insensitive regex.
 * @param {string} [query.warehouseId] - Warehouse ID filter (overridden for `WAREHOUSE_STAFF`).
 * @param {string} [query.orderId] - Filter by order ID.
 * @param {string} [query.goodsCategoryId] - Filter by goods category ID.
 * @param {string} [query.receivedBy] - Filter by receiving user ID.
 * @param {string} [query.status] - Filter by receipt status.
 * @param {string} [query.condition] - Filter by goods condition.
 * @param {string|Date} [query.fromDate] - Inclusive start date (UTC `00:00:00.000`) for `receivedAt`.
 * @param {string|Date} [query.toDate] - Inclusive end date (UTC `23:59:59.999`) for `receivedAt`.
 * @param {string} [query.sortBy] - Field name to sort by (defaults to `createdAt` descending).
 * @param {string} [query.sortOrder] - Sort direction (`"asc"` for ascending, descending otherwise).
 * @param {Object|null} [currentUser=null] - Authenticated user used to enforce `WAREHOUSE_STAFF` scoping.
 *
 * @returns {Promise<{ data: Array<Object>, pagination: { page: number, limit: number, total: number, totalPages: number } }>} Paginated goods-receipt list and metadata.
 *
 * @description
 * Business Logic:
 * - Forces `filter.warehouseId = currentUser.warehouseId` for `WAREHOUSE_STAFF` actors and rejects staff without an assigned warehouse.
 * - Builds optional filters including escaped regex `receiptCode` search and full-UTC-day date range on `receivedAt`.
 * - Queries receipt records and total count in parallel.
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

  if (query.receiptCode) {
    filter.receiptCode = {
      $regex: escapeRegex(query.receiptCode.trim()),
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

  if (query.receivedBy) {
    filter.receivedBy = query.receivedBy;
  }

  if (query.status) {
    filter.status = query.status;
  }

  if (query.condition) {
    filter.condition = query.condition;
  }

  if (query.fromDate || query.toDate) {
    filter.receivedAt = {};
    if (query.fromDate) {
      const fromDate = new Date(query.fromDate);
      fromDate.setUTCHours(0, 0, 0, 0);
      filter.receivedAt.$gte = fromDate;
    }

    if (query.toDate) {
      const toDate = new Date(query.toDate);
      toDate.setUTCHours(23, 59, 59, 999);
      filter.receivedAt.$lte = toDate;
    }
  }

  let sort = { createdAt: -1 };
  if (query.sortBy) {
    const order = query.sortOrder === "asc" ? 1 : -1;
    sort = { [query.sortBy]: order };
  }

  const [receipts, total] = await Promise.all([
    receiptRepository.findAll({ filter, skip, limit, sort }),
    receiptRepository.countAll({ filter }),
  ]);

  return {
    data: receipts,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const getById = async (receiptId, currentUser = null) => {
  const receipt = await receiptRepository.findById(receiptId);

  validateReceipt(receipt);

  checkWarehouseAccess(
    receipt.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  return receipt;
};

const getByOrderId = async (orderId, currentUser = null) => {
  const scopedWarehouseId =
    currentUser?.role === ROLES.WAREHOUSE_STAFF
      ? currentUser.warehouseId
      : null;

  const receipt = await receiptRepository.findByOrderId(
    orderId,
    scopedWarehouseId,
  );

  validateReceipt(receipt);

  checkWarehouseAccess(
    receipt.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  return receipt;
};

/**
 * Cancels a goods-receipt record, removes its `IN_STOCK` inventory entry, and restores the order's previous status and warehouse.
 *
 * @param {string} receiptId - ID of the goods-receipt record to cancel.
 * @param {Object} [payload={}] - Optional cancellation payload.
 * @param {string} [payload.note] - Optional updated note saved on the cancelled receipt (keeps existing note if omitted).
 * @param {Object|null} [currentUser=null] - Authenticated user requesting cancellation.
 *
 * @returns {Promise<Object>} Updated goods-receipt document in `CANCELLED` status.
 *
 * @description
 * Business Logic:
 * - Loads the receipt via `getById` (checking warehouse access) and rejects if already `CANCELLED`.
 * - For `WAREHOUSE_STAFF` actors, requires the user to belong to the receipt's warehouse AND be the original `receivedBy` user.
 * - Inside a MongoDB transaction, atomically cancels the receipt (`cancelAtomic` -> `409` on concurrent change) and soft-deletes the corresponding `IN_STOCK` inventory (`400` if no longer in stock).
 * - Resolves `restoredStatus` from `existingReceipt.previousOrderStatus`, falling back to the most recent non-`stored` order tracking log (`409` if none exists).
 * - Appends an `orderTrackingLog` reverting the order to `restoredStatus` and `previousWarehouseId` with optimistic `expectedStatus: "stored"` and `expectedWarehouseId`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the receipt to `CANCELLED`, soft-deleting the `IN_STOCK` inventory record, and creating an `orderTrackingLog` reverting the order's status and warehouse.
 * - After commit, dispatches `warehouseNotificationService.notifyReceiptCancelled`.
 *
 * @throws {ApiError} 400 - Receipt is already `CANCELLED` or inventory is no longer `IN_STOCK`.
 * @throws {ApiError} 403 - Actor lacks warehouse access, or `WAREHOUSE_STAFF` is not the original receiver in the same warehouse.
 * @throws {ApiError} 404 - Receipt, warehouse, or order not found.
 * @throws {ApiError} 409 - Receipt was concurrently modified, previous order status cannot be determined, or order state/warehouse changed concurrently.
 */
const cancel = async (receiptId, { note } = {}, currentUser = null) => {
  const existingReceipt = await getById(receiptId, currentUser);

  if (existingReceipt.status === RECEIPT_STATUSES.CANCELLED) {
    throw new ApiError(400, RECEIPT_MESSAGES.ALREADY_CANCELLED);
  }

  const receiptWarehouseId = existingReceipt.warehouseId?._id?.toString();

  const warehouse = await warehouseService.getById(receiptWarehouseId, false);

  if (currentUser && currentUser.role === ROLES.WAREHOUSE_STAFF) {
    const currentUserId = getActorUserIdString(currentUser);

    const createdBy = existingReceipt.receivedBy?._id?.toString();

    const isStaffWarehouse =
      currentUser.warehouseId &&
      currentUser.warehouseId.toString() === receiptWarehouseId;

    const isAuthorized = isStaffWarehouse && currentUserId === createdBy;

    if (!isAuthorized) {
      throw new ApiError(403, RECEIPT_MESSAGES.CANCEL_NOT_AUTHORIZED);
    }
  }

  const rawOrderId = existingReceipt.orderId?._id?.toString();

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const updated = await receiptRepository.cancelAtomic(
      receiptId,
      {
        note: note !== undefined ? note : existingReceipt.note,
      },
      session,
    );

    if (!updated) {
      throw new ApiError(409, RECEIPT_MESSAGES.CANCEL_FAILED_MODIFIED);
    }

    const deletedInventory =
      await inventoryService.softDeleteInStockByWarehouseAndOrder(
        receiptWarehouseId,
        rawOrderId,
        session,
        currentUser,
      );

    if (!deletedInventory) {
      throw new ApiError(400, RECEIPT_MESSAGES.CANNOT_CANCEL_NOT_IN_STOCK);
    }

    let restoredStatus = existingReceipt.previousOrderStatus;
    if (!restoredStatus) {
      const logsResult = await orderTrackingLogService.getByOrderId({
        orderId: rawOrderId,
        limit: 5,
      });

      const previousLog = logsResult?.data?.find((l) => l.status !== "stored");
      if (!previousLog) {
        throw new ApiError(409, RECEIPT_MESSAGES.CANNOT_RESTORE_ORDER_STATUS);
      }

      restoredStatus = previousLog.status;
    }

    await orderTrackingLogService.create({
      orderId: rawOrderId,
      status: restoredStatus,
      notes: `Hủy phiếu nhập kho ${existingReceipt.receiptCode}`,
      changedBy:
        getActorUserId(currentUser) ||
        existingReceipt.receivedBy?._id ||
        existingReceipt.receivedBy,
      ...(existingReceipt.previousWarehouseId !== undefined
        ? {
            warehouseId:
              existingReceipt.previousWarehouseId?._id ||
              existingReceipt.previousWarehouseId,
          }
        : {}),
      expectedStatus: "stored",
      expectedWarehouseId: receiptWarehouseId,
      session,
    });

    await session.commitTransaction();

    await warehouseNotificationService.notifyReceiptCancelled({
      receipt: updated,
      order: null,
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

/**
 * Updates editable fields (`note`, `condition`) on an active goods-receipt record, or delegates to `cancel` when status is set to `CANCELLED`.
 *
 * @param {string} receiptId - ID of the goods-receipt record to update.
 * @param {Object} updateData - Requested updates (`note`, `condition`, or `status: CANCELLED`).
 * @param {Object|null} [currentUser=null] - Authenticated actor performing the update.
 *
 * @returns {Promise<Object>} Updated goods-receipt document.
 *
 * @description
 * Business Logic:
 * - Loads the receipt via `getById`, rejects updates on already-`CANCELLED` receipts, and delegates to `cancel` if `updateData.status === RECEIPT_STATUSES.CANCELLED`.
 * - Whitelists only `note` and `condition` for direct edits.
 * - Inside a MongoDB transaction, updates the receipt and, when `condition` is changed for a linked order, verifies the inventory record is still `IN_STOCK` before syncing its condition via `inventoryService.updateConditionById`.
 * - Sends a condition-updated notification only if `condition` was updated and differs from `existingReceipt.condition`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the `receipt` document and (when `condition` is supplied) updating the `inventory` record's condition.
 * - After commit, sends `warehouseNotificationService.notifyReceiptConditionUpdated` when the goods condition changed.
 *
 * @throws {ApiError} 400 - Receipt is already `CANCELLED` or inventory is no longer `IN_STOCK` when modifying `condition`.
 * @throws {ApiError} 403 - Actor lacks access to the receipt's warehouse.
 * @throws {ApiError} 404 - Receipt or warehouse not found.
 */
const updateById = async (receiptId, updateData, currentUser = null) => {
  const existingReceipt = await getById(receiptId, currentUser);

  if (existingReceipt.status === RECEIPT_STATUSES.CANCELLED) {
    throw new ApiError(400, RECEIPT_MESSAGES.CANNOT_UPDATE_CANCELLED);
  }

  if (updateData.status === RECEIPT_STATUSES.CANCELLED) {
    return cancel(receiptId, updateData, currentUser);
  }

  checkWarehouseAccess(
    existingReceipt.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  const allowedUpdates = {};
  if (updateData.note !== undefined) allowedUpdates.note = updateData.note;

  if (updateData.condition !== undefined) {
    allowedUpdates.condition = updateData.condition;
  }

  const receiptWarehouseId = existingReceipt.warehouseId?._id?.toString();

  const rawOrderId = existingReceipt.orderId?._id?.toString();
  const warehouse = allowedUpdates.condition
    ? await warehouseService.getById(receiptWarehouseId, false)
    : null;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const updated = await receiptRepository.updateById(
      receiptId,
      allowedUpdates,
      session,
    );

    if (allowedUpdates.condition && rawOrderId) {
      const currentInventory = await inventoryService.getByWarehouseAndOrder(
        receiptWarehouseId,
        rawOrderId,
        session,
      );

      if (
        !currentInventory ||
        currentInventory.status !== INVENTORY_STATUSES.IN_STOCK
      ) {
        throw new ApiError(400, RECEIPT_MESSAGES.CANNOT_MODIFY_NOT_IN_STOCK);
      }

      await inventoryService.updateConditionById(
        currentInventory._id,
        allowedUpdates.condition,
        currentUser,
        session,
      );
    }

    await session.commitTransaction();

    if (
      allowedUpdates.condition &&
      updated?.condition !== existingReceipt.condition
    ) {
      await warehouseNotificationService.notifyReceiptConditionUpdated({
        receipt: updated,
        order: null,
        warehouse,
        previousCondition: existingReceipt.condition,
        condition: updated.condition,
        notes: updated.note || "",
        actor: currentUser,
      });
    }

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

const getByCode = async (receiptCode, currentUser = null) => {
  const receipt = await receiptRepository.findByReceiptCode(receiptCode);

  validateReceipt(receipt);

  checkWarehouseAccess(
    receipt.warehouseId,
    currentUser,
    WAREHOUSE_MESSAGES.ACCESS_DENIED,
  );

  return receipt;
};

export default {
  create,
  getAll,
  getById,
  getByCode,
  getByOrderId,
  cancel,
  updateById,
};
