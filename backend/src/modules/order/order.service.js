import mongoose from "mongoose";

import { PAYMENT_METHODS } from "../../constants/paymentMethods.js";
import {
  WALLET_TRANSACTION_TYPES,
  WALLET_TRANSACTION_DIRECTIONS,
} from "../../constants/walletTransactionTypes.js";
import { WALLET_TRANSACTION_STATUSES } from "../../constants/walletTransactionStatuses.js";
import { ROLES } from "../../constants/roles.js";
import { TRIP_TYPES } from "../../constants/tripTypes.js";
import {
  CANCELLABLE_ORDER_STATUSES,
  ORDER_STATUSES,
  SETTLEMENT_SENSITIVE_ORDER_FIELDS,
} from "../../constants/orderStatuses.js";
import {
  ORDER_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";
import { SERVICE_TYPES } from "../../constants/serviceTypes.js";
import { SHIPPING_MODES } from "../../constants/shippingModes.js";
import { PAYMENT_STATUSES } from "../../constants/paymentStatuses.js";
import { PAYMENT_TERMS } from "../../constants/paymentTerms.js";

import { ApiError } from "../../utils/ApiError.js";
import { generateCode } from "../../utils/generateCode.js";
import { calculateVolumeCm3 } from "../../utils/volume.util.js";
import logger from "../../configs/logger.js";

import customerService from "../customer/customer.service.js";
import customerCreditService from "../customer/customerCredit.service.js";
import goodsCategoryService from "../goodsCategory/goodsCategory.service.js";
import routeService from "../route/route.service.js";
import tripService from "../trip/trip.service.js";
import userService from "../user/user.service.js";
import pricingService from "../pricing/pricing.service.js";
import routingHelper from "../route/routing.helper.js";
import notificationService from "../notification/notification.service.js";
import walletTransactionService from "../walletTransaction/walletTransaction.service.js";
import warehouseService from "../warehouse/warehouse.service.js";

import orderRepository from "./order.repository.js";
import orderTrackingLogRepository from "./orderTrackingLog.repository.js";
import orderAccess from "./order.access.js";
import orderNotificationService from "./orderNotification.service.js";

const getIdsByWarehouseId = async (warehouseId) => {
  return orderRepository.findIdsByWarehouseId(warehouseId);
};

const countAccessibleOrdersByWarehouse = async (orderIds, warehouseId) => {
  return orderRepository.countAccessibleOrdersByWarehouse(
    orderIds,
    warehouseId,
  );
};

// ==========================================
// ORDER SERVICES
// ==========================================

/**
 * Creates a new shipping order with routing resolution, fee pricing, credit verification, and initial tracking log.
 *
 * @param {Object} payload - Order creation payload.
 * @param {string} payload.customerId - ID of the customer placing the order.
 * @param {string} payload.senderName - Sender contact name.
 * @param {string} payload.senderPhone - Sender contact phone number.
 * @param {string} payload.senderAddress - Pickup address text.
 * @param {Object} [payload.pickupLocation] - Pickup GeoJSON/coordinate location.
 * @param {string} payload.recipientName - Recipient contact name.
 * @param {string} payload.recipientPhone - Recipient contact phone number.
 * @param {string} payload.recipientAddress - Delivery address text.
 * @param {Object} [payload.deliveryLocation] - Delivery GeoJSON/coordinate location.
 * @param {string} payload.goodCategory - Goods category ID.
 * @param {number} payload.weight - Unit weight of the package.
 * @param {number} [payload.length] - Package length in cm.
 * @param {number} [payload.width] - Package width in cm.
 * @param {number} [payload.height] - Package height in cm.
 * @param {number} payload.quantity - Number of items/packages.
 * @param {number} [payload.codAmount=0] - Cash-on-delivery amount to collect from the recipient.
 * @param {string} [payload.routeId] - Optional route ID (resolved/validated via `routingHelper`).
 * @param {string} [payload.type=SERVICE_TYPES.STANDARD] - Service level (`STANDARD`, `EXPRESS`, etc.).
 * @param {string} [payload.shippingMode=SHIPPING_MODES.CONSOLIDATED] - Shipping mode (`CONSOLIDATED` or `DIRECT`).
 * @param {string} [payload.notes] - Optional order notes.
 * @param {string} [payload.createdBy] - Optional user ID of the creator.
 * @param {string|null} [payload.warehouseId=null] - Optional origin warehouse ID.
 * @param {Object|null} [session=null] - Optional MongoDB session; starts an internal transaction when null.
 * @param {Object|null} [user=null] - Optional authenticated actor used for routing/warehouse validation.
 *
 * @returns {Promise<Object>} Newly created order document in `CREATED` status.
 *
 * @description
 * Business Logic:
 * - Validates `createdBy` (if provided), `goodCategory`, and `customerId`, reading the customer's `defaultPaymentTerms` and `contractDiscountRate`.
 * - Resolves origin/destination warehouses, route, shipping mode, and distances via `routingHelper.resolveOrderRouting`.
 * - Generates a unique `ORD-` code with up to 5 retry attempts (`500` if exhausted).
 * - Calculates package volume (`cm³`) and shipping fee via `pricingService.calculateFee`, applying contract discounts and verifying a non-negative finite fee.
 * - For deferred payment terms (`paymentTerms !== IMMEDIATE`), verifies available customer credit via `customerCreditService.assertCreditAvailable`.
 * - Sets `totalAmount = effectiveShippingFee + codAmount`, `status = CREATED`, and `paymentStatus = PENDING`.
 *
 * Side Effects:
 * - Inside either the caller's `session` or an internal MongoDB transaction, inserts the `order` document and an initial `CREATED` `orderTrackingLog` entry.
 * - Sends an order-created notification to the customer's user account via `notificationService.create` (errors are caught and logged via `logger.error`).
 *
 * @throws {ApiError} 400 - Missing `customerId` or invalid routing/pricing inputs.
 * @throws {ApiError} 403 - Actor lacks access to the requested warehouse/route.
 * @throws {ApiError} 404 - Creator user, goods category, customer, warehouse, or route not found.
 * @throws {ApiError} 409 - Customer lacks approved credit limit or available credit for deferred payment terms.
 * @throws {ApiError} 500 - Failed to generate a unique order code after 5 attempts, or pricing returned an invalid shipping fee.
 */
const create = async (
  {
    customerId,
    senderName,
    senderPhone,
    senderAddress,
    pickupLocation,
    recipientName,
    recipientPhone,
    recipientAddress,
    deliveryLocation,
    goodCategory,
    weight,
    length,
    width,
    height,
    quantity,
    codAmount = 0,
    routeId,
    type = SERVICE_TYPES.STANDARD,
    shippingMode = SHIPPING_MODES.CONSOLIDATED,
    notes,
    createdBy,
    warehouseId = null,
  },
  session = null,
  user = null,
) => {
  if (createdBy) {
    await userService.getById(createdBy);
  }

  await goodsCategoryService.getById(goodCategory);

  if (!customerId) {
    throw new ApiError(400, ORDER_MESSAGES.CUSTOMER_REQUIRED);
  }
  const customer = await customerService.getById(customerId);
  const paymentTerms = customer.defaultPaymentTerms || PAYMENT_TERMS.IMMEDIATE;
  const contractDiscountRate = Number(customer.contractDiscountRate || 0);

  const routing = await routingHelper.resolveOrderRouting({
    shippingMode,
    pickupLocation,
    deliveryLocation,
    warehouseId,
    routeId,
    user,
    requireWarehouse: true,
  });

  warehouseId = routing.warehouseId;
  routeId = routing.routeId;
  const {
    destinationWarehouseId,
    pickupDistanceKm,
    deliveryDistanceKm,
    totalDistanceKm,
  } = routing;

  let orderCode;
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 5) {
    orderCode = generateCode("ORD-");
    const existing = await orderRepository.findByCode(orderCode);
    if (!existing) {
      isUnique = true;
    }
    attempts += 1;
  }

  if (!isUnique) {
    throw new ApiError(500, ORDER_MESSAGES.CODE_GEN_FAILED);
  }

  const volume = calculateVolumeCm3(length, width, height);

  const feeResult = await pricingService.calculateFee({
    serviceType: type,
    shippingMode: routing.shippingMode,
    weight,
    length,
    width,
    height,
    quantity,
    ...(totalDistanceKm !== undefined ? { distance: totalDistanceKm } : {}),
    routeId,
    goodsCategoryId: goodCategory,
    contractDiscountRate,
  });
  const effectiveShippingFee = Number(feeResult.totalShippingFee);
  if (!Number.isFinite(effectiveShippingFee) || effectiveShippingFee < 0) {
    throw new ApiError(500, ORDER_MESSAGES.INVALID_SHIPPING_FEE);
  }

  const shippingFeeBeforeDiscount = Number(
    feeResult.shippingFeeBeforeDiscount ?? effectiveShippingFee,
  );
  const discountAmount = Number(feeResult.discountAmount ?? 0);
  const discountRateApplied = Number(
    feeResult.discountRate ?? contractDiscountRate,
  );

  if (paymentTerms !== PAYMENT_TERMS.IMMEDIATE) {
    await customerCreditService.assertCreditAvailable({
      customer,
      paymentTerms,
      additionalAmount: effectiveShippingFee,
    });
  }

  const calculatedTotal = effectiveShippingFee + Number(codAmount || 0);

  const isInternalSession = !session;
  const dbSession = session || (await mongoose.startSession());
  if (isInternalSession) {
    dbSession.startTransaction();
  }

  try {
    const newOrder = await orderRepository.create(
      {
        orderCode,
        customerId,
        senderName,
        senderPhone,
        senderAddress,
        pickupLocation,
        pickupDistanceKm,
        recipientName,
        recipientPhone,
        recipientAddress,
        deliveryLocation,
        deliveryDistanceKm,
        totalDistanceKm,
        goodCategory,
        weight,
        length,
        width,
        height,
        volume,
        quantity,
        codAmount,
        shippingFee: effectiveShippingFee,
        shippingFeeBeforeDiscount,
        discountRateApplied,
        discountAmount,
        shippingFeePaid: false,
        shippingFeePaidAmount: 0,
        totalAmount: calculatedTotal,
        routeId,
        warehouseId,
        destinationWarehouseId,
        type,
        shippingMode: routing.shippingMode,
        paymentTerms,
        paymentMethod: null,
        paymentStatus: PAYMENT_STATUSES.PENDING,
        paymentTime: null,
        notes,
        status: ORDER_STATUSES.CREATED,
        deliveryAttempts: 0,
      },
      dbSession,
    );

    await orderTrackingLogRepository.create(
      {
        orderId: newOrder._id,
        status: ORDER_STATUSES.CREATED,
        notes: "Order created successfully",
        changedBy: createdBy,
      },
      dbSession,
    );

    if (isInternalSession) {
      await dbSession.commitTransaction();
    }

    try {
      await notificationService.create({
        userId: customer.userId._id || customer.userId,
        title: "Tạo đơn hàng thành công",
        message: `Đơn hàng #${newOrder.orderCode} của bạn đã được tạo thành công trên hệ thống.`,
        type: "ORDER_UPDATE",
        data: {
          orderId: newOrder._id,
          orderCode: newOrder.orderCode,
        },
      });
    } catch (error) {
      logger.error("Failed to create order notification", {
        orderId: newOrder._id,
        error: error.message,
      });
    }

    return newOrder;
  } catch (error) {
    if (isInternalSession) {
      await dbSession.abortTransaction();
    }
    throw error;
  } finally {
    if (isInternalSession) {
      dbSession.endSession();
    }
  }
};

const getAll = async ({
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  const queryFilter = await orderAccess.scopeOrderFilter(
    { deletedAt: null, ...filter },
    user,
  );

  const [orders, total] = await Promise.all([
    orderRepository.findAll({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    orderRepository.countAll({ filter: queryFilter }),
  ]);

  return {
    data: orders,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getMyOrders = async ({
  userId,
  customerId,
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
} = {}) => {
  let effectiveCustomerId = customerId;
  if (!effectiveCustomerId && userId) {
    const customer = await customerService.getByUserId(userId);
    effectiveCustomerId = customer?._id;
  }

  return getAll({
    filter: {
      ...filter,
      customerId: effectiveCustomerId,
    },
    page,
    limit,
    sort,
  });
};

const getById = async (
  orderId,
  requireNotDeleted = true,
  user = null,
  session = null,
) => {
  const order = await orderRepository.findById(orderId, session);

  const validatedOrder = orderAccess.validateOrder(order, requireNotDeleted);
  orderAccess.checkOrderOwnership(validatedOrder, user);
  await orderAccess.assertOrderWarehouseAccess(validatedOrder, user);

  return validatedOrder;
};

const getByCode = async (orderCode, user = null) => {
  const order = await orderRepository.findByCode(orderCode);

  const validatedOrder = orderAccess.validateOrder(order, true);
  orderAccess.checkOrderOwnership(validatedOrder, user);
  await orderAccess.assertOrderWarehouseAccess(validatedOrder, user);

  return validatedOrder;
};

/**
 * Updates an order while enforcing role restrictions, terminal-status locks, COD financial locks, and route/warehouse integrity.
 *
 * @param {Object} params - Update parameters.
 * @param {string} params.orderId - ID of the order to update.
 * @param {Object} params.updateData - Partial order fields to update.
 * @param {Object|null} [params.session=null] - Optional MongoDB session (suppresses status-change notification when present).
 * @param {Object} [params.conditions={}] - Additional MongoDB precondition filters merged into the update query.
 * @param {Object|null} [params.user=null] - Authenticated actor used for access checks and notifications.
 *
 * @returns {Promise<Object|null>} Updated order document.
 *
 * @description
 * Business Logic:
 * - Loads the order with ownership and warehouse checks via `getById`.
 * - Blocks `DISPATCHER` actors from modifying `warehouseId`, and blocks direct `tripId` edits (must go through trip assignment).
 * - Prevents modifying core shipment fields (`goodCategory`, `weight`, `volume`, `quantity`, `routeId`, `tripId`, addresses, `type`) once the order is `DELIVERED`, `RETURNED`, or `CANCELLED`.
 * - Enforces COD financial locks: `codAmount` cannot change after COD collection/remittance, `customerId` cannot change after COD collection/settlement, and `SETTLEMENT_SENSITIVE_ORDER_FIELDS` cannot change once `codSettled` is true.
 * - Validates referenced `warehouseId`, `customerId`, `goodCategory`, `routeId`, and consistency between assigned `trip` (route for `TRANSFER`, warehouse alignment).
 * - Recomputes `totalAmount = shippingFee + codAmount` and applies atomic DB preconditions for financial locks (`409` on concurrent COD collection/settlement).
 *
 * Side Effects:
 * - Updates the order document in the database (within `session` if provided).
 * - When outside a `session` and `updateData.status` changed the order status, dispatches `orderNotificationService.notifyOrderStatusChanged`.
 *
 * @throws {ApiError} 400 - Direct `tripId` change attempted, core fields modified on terminal status, or route/warehouse mismatches the assigned trip.
 * @throws {ApiError} 403 - Actor lacks access to the order, or `DISPATCHER` attempts to change `warehouseId`.
 * @throws {ApiError} 404 - Order, warehouse, customer, goods category, route, or trip not found.
 * @throws {ApiError} 409 - COD amount, customer, or settlement-sensitive financial fields are locked or changed concurrently.
 */
const updateById = async ({
  orderId,
  updateData,
  session = null,
  conditions = {},
  user = null,
}) => {
  const existingOrder = await getById(orderId, true, user, session);

  if (user?.role === ROLES.DISPATCHER && updateData.warehouseId !== undefined) {
    throw new ApiError(403, WAREHOUSE_MESSAGES.ACCESS_DENIED);
  }

  if (updateData.warehouseId) {
    await warehouseService.getById(updateData.warehouseId, true, true);
  }

  if (updateData.tripId !== undefined) {
    throw new ApiError(
      400,
      ORDER_MESSAGES.ORDER_TRIP_CHANGE_REQUIRES_ASSIGNMENT,
    );
  }

  const restrictedStatuses = [
    ORDER_STATUSES.DELIVERED,
    ORDER_STATUSES.RETURNED,
    ORDER_STATUSES.CANCELLED,
  ];
  if (restrictedStatuses.includes(existingOrder.status)) {
    const coreFields = [
      "goodCategory",
      "weight",
      "volume",
      "quantity",
      "routeId",
      "tripId",
      "senderAddress",
      "recipientAddress",
      "type",
    ];

    const hasCoreUpdate = coreFields.some(
      (field) => updateData[field] !== undefined,
    );
    if (hasCoreUpdate) {
      throw new ApiError(
        400,
        ORDER_MESSAGES.CANNOT_MODIFY_CORE(existingOrder.status),
      );
    }
  }

  const hasSettlementSensitiveUpdate = SETTLEMENT_SENSITIVE_ORDER_FIELDS.some(
    (field) => updateData[field] !== undefined,
  );
  const hasCodAmountChange =
    updateData.codAmount !== undefined &&
    Number(updateData.codAmount) !== Number(existingOrder.codAmount || 0);
  const currentCustomerId =
    existingOrder.customerId?._id || existingOrder.customerId;
  const requestedCustomerId =
    updateData.customerId?._id || updateData.customerId;
  const hasCustomerChange =
    requestedCustomerId !== undefined &&
    requestedCustomerId.toString() !== currentCustomerId.toString();
  const hasCodCollection =
    Number(existingOrder.codCollectedAmount || 0) > 0 ||
    Number(existingOrder.codRemittedAmount || 0) > 0;

  if (hasCodAmountChange && hasCodCollection) {
    throw new ApiError(409, ORDER_MESSAGES.COD_AMOUNT_LOCKED_AFTER_COLLECTION);
  }
  if (hasCustomerChange && (hasCodCollection || existingOrder.codSettled)) {
    throw new ApiError(409, ORDER_MESSAGES.CUSTOMER_LOCKED_AFTER_COD);
  }

  if (existingOrder.codSettled && hasSettlementSensitiveUpdate) {
    throw new ApiError(409, ORDER_MESSAGES.CANNOT_MODIFY_SETTLED_FINANCIALS);
  }

  if (updateData.customerId) {
    await customerService.getById(updateData.customerId);
  }

  if (updateData.goodCategory) {
    await goodsCategoryService.getById(updateData.goodCategory);
  }

  const effectiveTripId =
    updateData.tripId !== undefined
      ? updateData.tripId
      : existingOrder.tripId?._id || existingOrder.tripId;
  const effectiveRouteId =
    updateData.routeId !== undefined
      ? updateData.routeId
      : existingOrder.routeId?._id || existingOrder.routeId;
  let effectiveWarehouseId =
    updateData.warehouseId !== undefined
      ? updateData.warehouseId
      : existingOrder.warehouseId?._id || existingOrder.warehouseId;

  if (effectiveRouteId) {
    await routeService.getById(effectiveRouteId);
  }

  if (effectiveTripId) {
    const trip = await tripService.getById(effectiveTripId, true, user);
    const tripRouteId = trip.routeId?._id || trip.routeId;
    const tripWarehouseId =
      trip.warehouseId ||
      trip.driverId?.warehouseId?._id ||
      trip.driverId?.warehouseId;
    if (
      trip.type === TRIP_TYPES.TRANSFER &&
      effectiveRouteId?.toString() !== tripRouteId?.toString()
    ) {
      throw new ApiError(400, ORDER_MESSAGES.ROUTE_TRIP_MISMATCH);
    }
    if (
      effectiveWarehouseId &&
      tripWarehouseId?.toString() !== effectiveWarehouseId.toString()
    ) {
      throw new ApiError(400, WAREHOUSE_MESSAGES.ACCESS_DENIED);
    }
    effectiveWarehouseId = effectiveWarehouseId || tripWarehouseId;
  }

  const payload = { ...updateData };
  if (effectiveWarehouseId) {
    payload.warehouseId = effectiveWarehouseId;
  }

  const effectiveShippingFee =
    payload.shippingFee !== undefined
      ? payload.shippingFee
      : existingOrder.shippingFee;

  const effectiveCodAmount =
    payload.codAmount !== undefined
      ? payload.codAmount
      : existingOrder.codAmount;

  payload.totalAmount =
    Number(effectiveShippingFee || 0) + Number(effectiveCodAmount || 0);

  const updatedOrder = await orderRepository.updateById(
    orderId,
    payload,
    session,
    {
      ...conditions,
      ...(hasSettlementSensitiveUpdate ? { codSettled: { $ne: true } } : {}),
      ...(hasCodAmountChange || hasCustomerChange
        ? {
            codCollectedAmount: { $in: [null, 0] },
            codRemittedAmount: { $in: [null, 0] },
          }
        : {}),
    },
  );

  if (!updatedOrder && hasCodAmountChange) {
    throw new ApiError(409, ORDER_MESSAGES.COD_AMOUNT_LOCKED_AFTER_COLLECTION);
  }
  if (!updatedOrder && hasCustomerChange) {
    throw new ApiError(409, ORDER_MESSAGES.CUSTOMER_LOCKED_AFTER_COD);
  }

  if (!updatedOrder && hasSettlementSensitiveUpdate) {
    throw new ApiError(409, ORDER_MESSAGES.CANNOT_MODIFY_SETTLED_FINANCIALS);
  }

  if (
    !session &&
    updatedOrder &&
    updateData.status &&
    updateData.status !== existingOrder.status
  ) {
    const notificationReason =
      typeof updateData.notes === "string" ? updateData.notes : "";

    await orderNotificationService.notifyOrderStatusChanged(
      updatedOrder,
      existingOrder.status,
      updateData.status,
      user,
      {
        notes: notificationReason,
      },
    );
  }

  return updatedOrder;
};

const recordFailureAttempt = ({
  orderId,
  notes,
  session = null,
  allowReturned = true,
}) => {
  return orderRepository.recordFailureAttempt(
    orderId,
    notes,
    session,
    allowReturned,
  );
};

/**
 * Marks an in-transit order as `DELIVERED`, records POD and COD collection, updates customer spend, and notifies the customer.
 *
 * @param {Object} payload - Delivery completion payload.
 * @param {string} payload.orderId - ID of the order being delivered.
 * @param {string} [payload.tripId] - Optional trip ID (must match the order's assigned trip if provided).
 * @param {number} [payload.latitude] - Optional delivery GPS latitude.
 * @param {number} [payload.longitude] - Optional delivery GPS longitude.
 * @param {string} [payload.address] - Optional delivery location address.
 * @param {string} [payload.notes="Delivered successfully"] - Delivery notes.
 * @param {string|null} [payload.podImageUrl=null] - Proof-of-delivery image URL.
 * @param {string|null} [payload.recipientReceivedName=null] - Name of the person who received the package.
 * @param {number} [payload.codCollectedAmount] - COD amount collected on delivery (required and must equal `order.codAmount` when uncollected COD > 0).
 * @param {string} [payload.deliveredBy] - User ID recording the delivery.
 * @param {Object|null} [payload.user=null] - Authenticated actor used for order/trip access and driver assignment checks.
 *
 * @returns {Promise<{ order: Object, trackingLog: Object }>} Updated delivered order and created `DELIVERED` tracking log.
 *
 * @description
 * Business Logic:
 * - Verifies order access and requires the order to be in a deliverable status (`DELIVERY_SCHEDULED`, `TRANSPORTING`, `OUT_FOR_DELIVERY`, or `PICKED_UP`).
 * - Validates `deliveredBy` user, `tripId` match, and that a `DRIVER` actor is assigned to the order's trip.
 * - When `order.codAmount > 0` and not already fully collected, requires `codCollectedAmount` to be provided and strictly equal to `order.codAmount`.
 * - Inside a MongoDB transaction, applies an optimistic conditional update (`status` deliverable, `deletedAt: null`, matching `tripId`) to prevent concurrent delivery/reassignment (`409`).
 *
 * Side Effects:
 * - Runs a MongoDB transaction that updates the order (`status: DELIVERED`, `deliveredAt`, POD, COD collection fields), increments customer `totalSpent` and updates `lastPurchaseDate`, and inserts a `DELIVERED` `orderTrackingLog`.
 * - After commit, sends both a delivery-success notification and a feedback-request notification to the customer via `notificationService.createMany` (errors caught and logged via `logger.error`).
 *
 * @throws {ApiError} 400 - Order is not in a deliverable status, `tripId` mismatches assigned trip, or COD collected amount is missing/invalid.
 * @throws {ApiError} 403 - Actor lacks access, or `DRIVER` is not assigned to the order's trip.
 * @throws {ApiError} 404 - Order, `deliveredBy` user, or assigned trip not found.
 * @throws {ApiError} 409 - Order status or trip assignment changed concurrently before delivery update applied.
 */
const markAsDelivered = async ({
  orderId,
  tripId,
  latitude,
  longitude,
  address,
  notes = "Delivered successfully",
  podImageUrl = null,
  recipientReceivedName = null,
  codCollectedAmount = undefined,
  deliveredBy,
  user = null,
}) => {
  const order = await getById(orderId, true, user);

  const deliverableStatuses = [
    ORDER_STATUSES.DELIVERY_SCHEDULED,
    ORDER_STATUSES.TRANSPORTING,
    ORDER_STATUSES.OUT_FOR_DELIVERY,
    ORDER_STATUSES.PICKED_UP,
  ];

  if (!deliverableStatuses.includes(order.status)) {
    throw new ApiError(400, ORDER_MESSAGES.CANNOT_MARK_DELIVERED(order.status));
  }

  if (deliveredBy) {
    await userService.getById(deliveredBy);
  }

  const assignedTripId = order.tripId?._id || order.tripId;
  if (
    tripId &&
    (!assignedTripId || tripId.toString() !== assignedTripId.toString())
  ) {
    throw new ApiError(400, ORDER_MESSAGES.ORDER_ALREADY_ASSIGNED);
  }
  if (user?.role === ROLES.DRIVER && !assignedTripId) {
    throw new ApiError(403, ORDER_MESSAGES.NOT_DRIVER_OF_TRIP);
  }

  if (assignedTripId) {
    const trip = await tripService.getById(assignedTripId, false, user);
    if (trip) {
      orderAccess.assertDriverAssignedToTrip(trip, user);
    }
  }

  const codAmount = Number(order.codAmount || 0);
  const alreadyCollected =
    order.codCollected && Number(order.codCollectedAmount || 0) >= codAmount;
  if (codAmount > 0 && !alreadyCollected) {
    if (codCollectedAmount === undefined || codCollectedAmount === null) {
      throw new ApiError(400, ORDER_MESSAGES.COD_COLLECTION_REQUIRED);
    }
    const numericCodCollected = Number(codCollectedAmount);
    if (
      !Number.isFinite(numericCodCollected) ||
      numericCodCollected !== codAmount
    ) {
      throw new ApiError(400, ORDER_MESSAGES.INVALID_COD_COLLECTED_AMOUNT);
    }
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const now = new Date();

    const updatedOrder = await orderRepository.updateById(
      orderId,
      {
        status: ORDER_STATUSES.DELIVERED,
        deliveredAt: now,
        podImageUrl: podImageUrl || order.podImageUrl,
        recipientReceivedName:
          recipientReceivedName || order.recipientReceivedName,
        notes: notes || order.notes,
        ...(codAmount > 0 && !alreadyCollected
          ? {
              codCollectedAmount: Number(codCollectedAmount),
              codCollected: true,
            }
          : {}),
      },
      session,
      {
        status: {
          $in: [
            ORDER_STATUSES.DELIVERY_SCHEDULED,
            ORDER_STATUSES.TRANSPORTING,
            ORDER_STATUSES.OUT_FOR_DELIVERY,
            ORDER_STATUSES.PICKED_UP,
          ],
        },
        deletedAt: null,
        ...(assignedTripId ? { tripId: assignedTripId } : {}),
      },
    );
    if (!updatedOrder) {
      throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
    }

    const customerId = order.customerId?._id || order.customerId;
    if (customerId) {
      await customerService.updateById(
        customerId,
        {
          $inc: { totalSpent: Number(order.shippingFee || 0) },
          lastPurchaseDate: now,
        },
        session,
      );
    }

    const trackingLog = await orderTrackingLogRepository.create(
      {
        orderId,
        tripId: assignedTripId,
        status: ORDER_STATUSES.DELIVERED,
        latitude,
        longitude,
        address,
        notes,
        changedBy: deliveredBy,
      },
      session,
    );

    await session.commitTransaction();

    const customerUserId =
      order.customerId?.userId?._id || order.customerId?.userId;

    if (customerUserId) {
      try {
        await notificationService.createMany([
          {
            userId: customerUserId,
            title: "Giao hàng thành công",
            message: `Đơn hàng #${order.orderCode} đã được giao thành công. Người nhận: ${recipientReceivedName || order.recipientName}`,
            type: "ORDER_UPDATE",
            data: {
              orderId: order._id,
              orderCode: order.orderCode,
            },
          },
          {
            userId: customerUserId,
            title: "Đánh giá dịch vụ giao hàng",
            message: `Đơn hàng #${order.orderCode} đã hoàn tất. Bạn có hài lòng với chuyến giao hàng này không? Vui lòng gửi đánh giá để giúp chúng tôi nâng cao chất lượng dịch vụ!`,
            type: "FEEDBACK_REQUEST",
            data: {
              orderId: order._id,
              orderCode: order.orderCode,
              tripId: assignedTripId,
            },
          },
        ]);
      } catch (error) {
        logger.error("Failed to create delivery notification", {
          orderId: order._id,
          error: error.message,
        });
      }
    }

    return {
      order: updatedOrder,
      trackingLog,
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

const getRefundableShippingFee = (order) => {
  if (order.paymentMethod !== PAYMENT_METHODS.WALLET_BALANCE) {
    return 0;
  }

  const paidAmount = Number(
    order.shippingFeePaidAmount ??
      (order.shippingFeePaid ? order.shippingFee : 0),
  );
  return Math.max(0, Math.min(paidAmount, Number(order.shippingFee || 0)));
};

/**
 * Refunds a wallet-paid shipping fee back to the customer's wallet balance and records a credit transaction.
 *
 * @param {Object} order - Order document containing `_id`, `orderCode`, and `customerId`.
 * @param {number} amount - Refund amount to credit (no-ops when `<= 0`).
 * @param {Object} session - Active MongoDB transaction session.
 * @param {string} reason - Short Vietnamese reason appended to the wallet transaction note (e.g., `"hủy đơn"`, `"xóa đơn hàng"`).
 *
 * @returns {Promise<void>} Resolves once the wallet balance is credited and the transaction is recorded.
 *
 * @description
 * Business Logic:
 * - Exits early if `amount <= 0`.
 * - Loads the customer within `session`, computes `balanceBefore` and `balanceAfter = balanceBefore + amount`, increments `walletBalance`, and logs a `REFUND` `CREDIT` transaction with `SUCCESS` status.
 *
 * Side Effects:
 * - Increments `customer.walletBalance` and inserts a `walletTransaction` record in the database within `session`.
 *
 * @throws {ApiError} 404 - Customer not found.
 * @throws {ApiError} 409 - Customer financial state update failed concurrently.
 */
const refundShippingFeeToWallet = async (order, amount, session, reason) => {
  if (amount <= 0) {
    return;
  }

  const customerId = order.customerId?._id || order.customerId;
  const customer = await customerService.getById(customerId, session);
  const balanceBefore = Number(customer.walletBalance || 0);
  const balanceAfter = balanceBefore + amount;

  const customerUpdate = {
    $inc: {
      walletBalance: amount,
    },
  };
  const occConditions = {};

  const updatedCustomer = await customerService.updateById(
    customerId,
    customerUpdate,
    session,
    occConditions,
  );
  if (!updatedCustomer) {
    throw new ApiError(409, ORDER_MESSAGES.CUSTOMER_FINANCIAL_STATE_CHANGED);
  }

  await walletTransactionService.recordTransaction(
    {
      customerId,
      type: WALLET_TRANSACTION_TYPES.REFUND,
      direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
      amount,
      balanceBefore,
      balanceAfter,
      orderId: order._id,
      status: WALLET_TRANSACTION_STATUSES.SUCCESS,
      notes: `Hoàn phí vận chuyển đơn hàng ${order.orderCode}: ${reason}`,
    },
    session,
  );
};

/**
 * Cancels an eligible order, refunds any wallet-paid shipping fee, syncs trip count, and notifies stakeholders.
 *
 * @param {Object} payload - Order cancellation payload.
 * @param {string} payload.orderId - ID of the order to cancel.
 * @param {string} [payload.reason] - Cancellation reason stored in notes and notifications.
 * @param {string} [payload.cancelledBy] - Optional user ID of the actor cancelling the order.
 * @param {Object|null} [payload.user=null] - Authenticated actor used for access checks and notifications.
 *
 * @returns {Promise<{ order: Object, trackingLog: Object }>} Updated cancelled order and created `CANCELLED` tracking log.
 *
 * @description
 * Business Logic:
 * - Verifies order access, ensures `order.status` is in `CANCELLABLE_ORDER_STATUSES`, and validates `cancelledBy` user if provided.
 * - Calculates any refundable wallet-paid shipping fee via `getRefundableShippingFee`.
 * - Inside a MongoDB transaction, conditionally transitions the order to `CANCELLED` and clears `tripId` (guarded by `CANCELLABLE_ORDER_STATUSES` and `deletedAt: null`), refunds the shipping fee to the customer wallet, resets `shippingFeePaid`/`shippingFeePaidAmount` if refunded, logs a `CANCELLED` tracking entry, and syncs the previous trip's `totalOrder`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the order, crediting the customer's wallet & recording a `REFUND` wallet transaction (when applicable), creating an `orderTrackingLog`, and updating the assigned trip's `totalOrder`.
 * - After commit, sends an order status change notification via `orderNotificationService.notifyOrderStatusChanged`.
 *
 * @throws {ApiError} 400 - Order status is not cancellable.
 * @throws {ApiError} 403 - Actor lacks access to the order.
 * @throws {ApiError} 404 - Order, `cancelledBy` user, or customer (during refund) not found.
 * @throws {ApiError} 409 - Order status/state or customer financial state changed concurrently.
 */
const cancelOrder = async ({ orderId, reason, cancelledBy, user = null }) => {
  const order = await getById(orderId, true, user);

  if (!CANCELLABLE_ORDER_STATUSES.includes(order.status)) {
    throw new ApiError(400, ORDER_MESSAGES.CANNOT_CANCEL_STATUS(order.status));
  }

  if (cancelledBy) {
    await userService.getById(cancelledBy);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const assignedTripId = order.tripId?._id || order.tripId;
    const shippingFeeRefund = getRefundableShippingFee(order);
    let updatedOrder = await orderRepository.updateById(
      orderId,
      {
        status: ORDER_STATUSES.CANCELLED,
        tripId: null,
        notes: reason || order.notes,
      },
      session,
      { status: { $in: CANCELLABLE_ORDER_STATUSES }, deletedAt: null },
    );
    if (!updatedOrder) {
      throw new ApiError(409, ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED);
    }

    await refundShippingFeeToWallet(
      order,
      shippingFeeRefund,
      session,
      "hủy đơn",
    );
    if (shippingFeeRefund > 0) {
      updatedOrder = await orderRepository.updateById(
        orderId,
        { shippingFeePaid: false, shippingFeePaidAmount: 0 },
        session,
      );
    }

    const trackingLog = await orderTrackingLogRepository.create(
      {
        orderId,
        tripId: assignedTripId,
        status: ORDER_STATUSES.CANCELLED,
        notes: reason || "Order cancelled",
        changedBy: cancelledBy,
      },
      session,
    );

    if (assignedTripId) {
      await tripService.syncTotalOrder(assignedTripId, session);
    }

    await session.commitTransaction();

    await orderNotificationService.notifyOrderStatusChanged(
      updatedOrder,
      order.status,
      ORDER_STATUSES.CANCELLED,
      user,
      {
        notes: reason || "",
        eventKey: trackingLog?._id ? String(trackingLog._id) : null,
      },
    );

    return {
      order: updatedOrder,
      trackingLog,
    };
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Soft-deletes a `CREATED` order, syncs its trip order count if assigned, and refunds any wallet-paid shipping fee.
 *
 * @param {Object} params - Soft-delete parameters.
 * @param {string} params.orderId - ID of the order to soft-delete.
 * @param {Object|null} [params.session=null] - Optional MongoDB session; starts an internal transaction when null.
 * @param {Object|null} [params.user=null] - Authenticated actor used for order access checks.
 *
 * @returns {Promise<Object>} Soft-deleted order document with `deletedAt` set.
 *
 * @description
 * Business Logic:
 * - Loads the order with access checks and permits deletion only when `order.status === CREATED`.
 * - Computes any refundable wallet-paid shipping fee via `getRefundableShippingFee`.
 * - Uses a conditional update requiring `status: CREATED` and `deletedAt: null` (`409` if changed concurrently), sets `deletedAt`, and resets `shippingFeePaid`/`shippingFeePaidAmount` when a refund applies.
 * - Syncs `totalOrder` on the assigned trip (if any) and refunds the shipping fee to the customer's wallet within the same transaction.
 *
 * Side Effects:
 * - Inside either `session` or an internal MongoDB transaction, soft-deletes the order, updates `trip.totalOrder` (if assigned), credits `customer.walletBalance`, and inserts a `REFUND` wallet transaction (when applicable).
 *
 * @throws {ApiError} 400 - Order is not in `CREATED` status.
 * @throws {ApiError} 403 - Actor lacks access to the order.
 * @throws {ApiError} 404 - Order or customer (during refund) not found.
 * @throws {ApiError} 409 - Order status/deletion state or customer financial state changed concurrently.
 */
const deleteById = async ({ orderId, session = null, user = null }) => {
  const order = await getById(orderId, true, user, session);

  if (order.status !== ORDER_STATUSES.CREATED) {
    throw new ApiError(400, ORDER_MESSAGES.CANNOT_DELETE_STATUS(order.status));
  }

  const shippingFeeRefund = getRefundableShippingFee(order);
  const isInternalSession = !session;
  const dbSession = session || (await mongoose.startSession());
  if (isInternalSession) {
    dbSession.startTransaction();
  }

  try {
    const deletedOrder = await orderRepository.updateById(
      orderId,
      {
        deletedAt: new Date(),
        ...(shippingFeeRefund > 0
          ? { shippingFeePaid: false, shippingFeePaidAmount: 0 }
          : {}),
      },
      dbSession,
      { status: ORDER_STATUSES.CREATED, deletedAt: null },
    );
    if (!deletedOrder) {
      throw new ApiError(409, ORDER_MESSAGES.CANCEL_STATUS_CHANGED);
    }

    const assignedTripId = order.tripId?._id || order.tripId;
    if (assignedTripId) {
      await tripService.syncTotalOrder(assignedTripId, dbSession);
    }

    await refundShippingFeeToWallet(
      order,
      shippingFeeRefund,
      dbSession,
      "xóa đơn hàng",
    );

    if (isInternalSession) {
      await dbSession.commitTransaction();
    }

    return deletedOrder;
  } catch (error) {
    if (isInternalSession) {
      await dbSession.abortTransaction();
    }
    throw error;
  } finally {
    if (isInternalSession) {
      dbSession.endSession();
    }
  }
};

const countAll = async ({ filter = {}, user = null } = {}) => {
  const queryFilter = await orderAccess.scopeOrderFilter(
    { deletedAt: null, ...filter },
    user,
  );
  return orderRepository.countAll({ filter: queryFilter });
};

const getStatsByStatus = async ({ filter = {}, user } = {}) => {
  const queryFilter = await orderAccess.scopeOrderFilter(
    { deletedAt: null, ...filter },
    user,
  );
  return orderRepository.countByStatus(queryFilter);
};

const getRecentTrends = async ({ days = 7, warehouseId = null } = {}) => {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (days - 1));
  startDate.setHours(0, 0, 0, 0);
  return orderRepository.getRecentOrderTrends(startDate, warehouseId);
};

const claimForCodSettlement = (orderIds, conditions, session = null) => {
  return orderRepository.claimForCodSettlement(orderIds, conditions, session);
};

const releaseCodSettlement = (orderIds, session = null) => {
  return orderRepository.releaseCodSettlement(orderIds, session);
};

const markOrderAsFeedbacked = (orderId, session = null) => {
  return orderRepository.updateById(orderId, { isFeedbacked: true }, session);
};

const getByIds = async (orderIds = [], session = null) => {
  if (!Array.isArray(orderIds) || orderIds.length === 0) {
    return [];
  }

  return orderRepository.findByIds(orderIds, session);
};

const getOrdersForRemittance = async (orderIds = [], session = null) => {
  if (!Array.isArray(orderIds) || orderIds.length === 0) {
    return [];
  }

  return orderRepository.findOrdersForRemittance(orderIds, session);
};

const bulkUpdateOrders = async (operations = [], session = null) => {
  if (!Array.isArray(operations) || operations.length === 0) {
    return { matchedCount: 0, modifiedCount: 0 };
  }

  return orderRepository.bulkWrite(operations, session);
};

const getBillableOrdersForInvoice = async ({
  customerId,
  fromDate,
  toDate,
  excludeOrderIds = [],
}) => {
  if (!customerId || !fromDate || !toDate) {
    throw new ApiError(400, ORDER_MESSAGES.CUSTOMER_REQUIRED);
  }

  return orderRepository.findBillableByCustomer({
    customerId,
    fromDate,
    toDate,
    excludeOrderIds,
  });
};

/**
 * Allocates an invoice's paid amount across its linked orders in deterministic FIFO order and updates each order's payment status.
 *
 * @param {Object} payload - Invoice payment allocation payload.
 * @param {Array<string>} [payload.orderIds=[]] - IDs of orders linked to the invoice.
 * @param {number} [payload.paidAmount=0] - Cumulative amount paid on the invoice to distribute across orders.
 * @param {string|null} [payload.paymentMethod=null] - Optional payment method to record on each order.
 * @param {Date} [payload.paymentTime=new Date()] - Optional payment timestamp to record on each order.
 * @param {Object|null} [payload.session=null] - Optional MongoDB session for running inside the payment transaction.
 *
 * @returns {Promise<number>} Number of orders updated with allocated payment amounts.
 *
 * @description
 * Business Logic:
 * - Fetches all orders for `orderIds` and sorts them deterministically by `createdAt` ascending, breaking ties by `_id` string order.
 * - Distributes `paidAmount` sequentially (`allocation = Math.min(order.shippingFee, remainingPaidAmount)`), marking each order `shippingFeePaid: true` and `paymentStatus: COMPLETED` once fully covered (or `PENDING` otherwise).
 * - Applies all updates in a single `bulkWrite` and verifies every order matched (`409` on mismatch).
 *
 * Side Effects:
 * - Bulk-updates `shippingFeePaidAmount`, `shippingFeePaid`, `paymentStatus`, and optional `paymentMethod`/`paymentTime` on linked orders in the database (within `session` if provided).
 *
 * @throws {ApiError} 409 - One or more orders failed to match during bulk payment allocation.
 */
const applyInvoicePayment = async ({
  orderIds = [],
  paidAmount = 0,
  paymentMethod = null,
  paymentTime = new Date(),
  session = null,
}) => {
  const orders = await getByIds(orderIds, session);
  const sortedOrders = [...orders].sort((first, second) => {
    const firstTime = new Date(first.createdAt || 0).getTime();
    const secondTime = new Date(second.createdAt || 0).getTime();

    if (firstTime !== secondTime) {
      return firstTime - secondTime;
    }

    return String(first._id).localeCompare(String(second._id));
  });

  let remainingPaidAmount = Math.max(0, Number(paidAmount) || 0);
  let hasSettledGuard = false;

  const bulkOps = sortedOrders.map((order) => {
    const shippingFee = Number(order.shippingFee || 0);
    const previousPaidAmount = Number(
      order.shippingFeePaidAmount ?? (order.shippingFeePaid ? shippingFee : 0),
    );
    const wasFullyPaid =
      Boolean(order.shippingFeePaid) || previousPaidAmount >= shippingFee;
    const allocation = Math.min(shippingFee, remainingPaidAmount);
    remainingPaidAmount -= allocation;
    const isFullyPaid = allocation >= shippingFee;
    const isReducingPayment =
      allocation < previousPaidAmount || (wasFullyPaid && !isFullyPaid);

    if (order.codSettled && isReducingPayment) {
      throw new ApiError(409, ORDER_MESSAGES.CANNOT_MODIFY_SETTLED_FINANCIALS);
    }

    if (isReducingPayment) {
      hasSettledGuard = true;
    }

    return {
      updateOne: {
        filter: {
          _id: order._id,
          ...(isReducingPayment ? { codSettled: { $ne: true } } : {}),
        },
        update: {
          $set: {
            shippingFeePaidAmount: allocation,
            shippingFeePaid: isFullyPaid,
            paymentStatus: isFullyPaid
              ? PAYMENT_STATUSES.COMPLETED
              : PAYMENT_STATUSES.PENDING,
            ...(paymentMethod ? { paymentMethod } : {}),
            ...(paymentTime ? { paymentTime } : {}),
          },
        },
      },
    };
  });

  if (bulkOps.length > 0) {
    const result = await orderRepository.bulkWrite(bulkOps, session);
    if (result.matchedCount !== bulkOps.length) {
      throw new ApiError(
        409,
        hasSettledGuard
          ? ORDER_MESSAGES.CANNOT_MODIFY_SETTLED_FINANCIALS
          : ORDER_MESSAGES.ORDER_ASSIGNMENT_CHANGED,
      );
    }
  }

  return sortedOrders.length;
};

export default {
  create,
  getAll,
  getMyOrders,
  getById,
  getByIds,
  getOrdersForRemittance,
  bulkUpdateOrders,
  getByCode,
  updateById,
  deleteById,
  cancelOrder,
  markAsDelivered,
  recordFailureAttempt,
  countAll,
  getStatsByStatus,
  getRecentTrends,
  getIdsByWarehouseId,
  countAccessibleOrdersByWarehouse,
  markOrderAsFeedbacked,
  claimForCodSettlement,
  releaseCodSettlement,
  applyInvoicePayment,
  getBillableOrdersForInvoice,
};
