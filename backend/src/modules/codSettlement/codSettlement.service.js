import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import {
  WALLET_TRANSACTION_TYPES,
  WALLET_TRANSACTION_DIRECTIONS,
} from "../../constants/wallet/walletTransactionTypes.js";
import { WALLET_TRANSACTION_STATUSES } from "../../constants/wallet/walletTransactionStatuses.js";
import {
  COD_SETTLEMENT_MESSAGES,
  CUSTOMER_MESSAGES,
  WALLET_TRANSACTION_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { generateCode } from "../../utils/generateCode.js";

import orderService from "../order/order.service.js";
import customerService from "../customer/customer.service.js";
import walletTransactionService from "../walletTransaction/walletTransaction.service.js";

import { SETTLEMENT_STATUSES } from "../../constants/codSettlement/settlementStatuses.js";
import { PAYOUT_METHODS } from "../../constants/codSettlement/payoutMethods.js";

import codSettlementRepository from "./codSettlement.repository.js";
import codSettlementNotificationService from "./codSettlementNotification.service.js";

/**
 * Generates a draft COD settlement for a delivered order and atomically claims the order.
 *
 * @param {Object} payload - Settlement creation payload.
 * @param {string} payload.orderId - ID of the delivered order to settle.
 * @param {string} [payload.payoutMethod=PAYOUT_METHODS.WALLET] - Payout method (`WALLET` or `BANK_TRANSFER`).
 * @param {Object|null} [payload.bankDetails=null] - Bank account details used when `payoutMethod` is `BANK_TRANSFER`.
 * @param {string} [payload.notes=""] - Optional notes for the settlement.
 * @param {Object} actor - Authenticated user performing the action (`userId`, `role`, `warehouseId`, etc.).
 *
 * @returns {Promise<Object>} Newly created COD settlement in `DRAFT` status.
 *
 * @description
 * Business Logic:
 * - Fetches the order and verifies actor access via `orderService.getById`.
 * - Validates that the order is `delivered`, COD was collected, `codAmount > 0`, and the order has not been settled yet (neither `order.codSettled` nor an existing settlement record).
 * - Ensures both collected and remitted COD amounts fully cover `codAmount`, and that the order's shipping fee is fully paid.
 * - Computes `netPayoutAmount` as `Math.min(codAmount, codCollectedAmount, codRemittedAmount)` and generates a unique `SET` settlement code.
 * - Stores `bankDetails` only when `payoutMethod` is `BANK_TRANSFER`.
 *
 * Side Effects:
 * - Runs a MongoDB transaction to insert a new `DRAFT` settlement record and atomically claim the order using snapshot `claimConditions` to guard against concurrent order modifications.
 *
 * @throws {ApiError} 400 - Order is not delivered, COD is not collected/remitted, COD amount is zero, order is already settled, or shipping fee is unpaid.
 * @throws {ApiError} 403 - Actor does not have permission to access the order.
 * @throws {ApiError} 404 - Order not found or soft-deleted.
 * @throws {ApiError} 409 - Order was concurrently modified or claimed by another settlement.
 */
const generateSettlement = async (
  {
    orderId,
    payoutMethod = PAYOUT_METHODS.WALLET,
    bankDetails = null,
    notes = "",
  },
  actor,
) => {
  if (
    payoutMethod === PAYOUT_METHODS.BANK_TRANSFER &&
    (!bankDetails?.bankName?.trim() ||
      !bankDetails?.accountNumber?.trim() ||
      !bankDetails?.accountHolder?.trim())
  ) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.BANK_DETAILS_INCOMPLETE);
  }

  const order = await orderService.getById(orderId, true, actor);

  if (order.status !== ORDER_STATUSES.DELIVERED) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.ORDER_NOT_DELIVERED);
  }

  if (!order.codCollected) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.COD_NOT_COLLECTED);
  }

  if (!order.codAmount || order.codAmount <= 0) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.COD_AMOUNT_ZERO);
  }

  if (order.codSettled === true) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.ORDER_ALREADY_SETTLED);
  }

  const codCollectedAmount = Number(order.codCollectedAmount || 0);
  const codRemittedAmount = Number(order.codRemittedAmount || 0);
  if (
    codCollectedAmount < Number(order.codAmount) ||
    codRemittedAmount < Number(order.codAmount)
  ) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.COD_NOT_FULLY_REMITTED);
  }

  const existingSettlement = await codSettlementRepository.findByOrderId(
    order._id,
  );
  if (existingSettlement) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.ORDER_ALREADY_SETTLED);
  }

  const customerId = order.customerId?._id || order.customerId;

  const codAmount = Number(order.codAmount || 0);
  const shippingFee = Number(order.shippingFee || 0);
  const shippingFeePaidAmount = Number(
    order.shippingFeePaidAmount ?? (order.shippingFeePaid ? shippingFee : 0),
  );
  if (shippingFeePaidAmount < shippingFee) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.SHIPPING_FEE_NOT_PAID);
  }

  const claimConditions = {
    deletedAt: null,
    codSettled: { $ne: true },
    status: ORDER_STATUSES.DELIVERED,
    codCollected: true,
    codCollectedAmount: { $gte: codAmount },
    codRemittedAmount: { $gte: codAmount },
    codAmount: { $gt: 0, $eq: codAmount },
    customerId,
    shippingFee,
    shippingFeePaid:
      order.shippingFeePaid === true ? true : { $in: [null, false] },
    shippingFeePaidAmount:
      order.shippingFeePaidAmount == null
        ? { $in: [null, shippingFeePaidAmount] }
        : shippingFeePaidAmount,
  };
  const netPayoutAmount = Math.min(
    codAmount,
    codCollectedAmount,
    codRemittedAmount,
  );

  const warehouseId = order.warehouseId?._id || order.warehouseId || null;

  let settlementCode;
  let isUnique = false;
  let attempts = 0;

  while (!isUnique && attempts < 5) {
    settlementCode = generateCode("SET");
    const existing = await codSettlementRepository.findByCode(settlementCode);
    if (!existing) {
      isUnique = true;
    }
    attempts += 1;
  }

  if (!isUnique) {
    throw new ApiError(500, COD_SETTLEMENT_MESSAGES.CODE_GEN_FAILED);
  }

  const settlementData = {
    settlementCode,
    orderId: order._id,
    customerId,
    warehouseId,
    codAmount,
    netPayoutAmount,
    payoutMethod,
    bankDetails:
      payoutMethod === PAYOUT_METHODS.BANK_TRANSFER ? bankDetails : null,
    status: SETTLEMENT_STATUSES.DRAFT,
    handledBy: actor.userId,
    notes,
  };

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const settlement = await codSettlementRepository.create(
      settlementData,
      session,
    );

    const claimResult = await orderService.claimForCodSettlement(
      [order._id],
      claimConditions,
      session,
    );

    if (claimResult.modifiedCount !== 1) {
      throw new ApiError(409, COD_SETTLEMENT_MESSAGES.ORDER_CLAIM_CONFLICT);
    }

    await session.commitTransaction();
    return settlement;
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    if (
      (error?.code === 11000 && error?.keyPattern?.orderId) ||
      error?.code === 112
    ) {
      throw new ApiError(409, COD_SETTLEMENT_MESSAGES.ORDER_CLAIM_CONFLICT);
    }
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Confirms a draft COD settlement so it is ready for payout completion.
 *
 * @param {string} settlementId - ID of the settlement to confirm.
 * @param {Object} actor - Authenticated user confirming the settlement.
 *
 * @returns {Promise<Object>} Updated settlement in `CONFIRMED` status.
 *
 * @description
 * Business Logic:
 * - Validates settlement existence and enforces role-based access via `checkSettlementAccess`.
 * - Ensures the settlement is currently in `DRAFT` status.
 * - Uses a conditional update (`status: DRAFT`) to prevent race conditions during status transition.
 *
 * Side Effects:
 * - Updates settlement `status` to `CONFIRMED` and records `handledBy` in the database.
 * - Sends a settlement confirmation notification to the customer.
 *
 * @throws {ApiError} 400 - Settlement is not in `DRAFT` status.
 * @throws {ApiError} 403 - Actor does not have permission to access the settlement.
 * @throws {ApiError} 404 - Settlement (or linked order for dispatcher scope check) not found.
 * @throws {ApiError} 409 - Settlement status was concurrently modified before confirmation.
 */
const confirmSettlement = async (settlementId, actor) => {
  const settlement = await codSettlementRepository.findById(settlementId);
  if (!settlement) {
    throw new ApiError(404, COD_SETTLEMENT_MESSAGES.NOT_FOUND);
  }
  await checkSettlementAccess(settlement, actor);

  if (settlement.status !== SETTLEMENT_STATUSES.DRAFT) {
    throw new ApiError(
      400,
      COD_SETTLEMENT_MESSAGES.CONFIRM_ONLY_DRAFT(settlement.status),
    );
  }

  const updatedSettlement = await codSettlementRepository.updateById(
    settlementId,
    {
      status: SETTLEMENT_STATUSES.CONFIRMED,
      handledBy: actor.userId,
    },
    null,
    { status: { $in: [SETTLEMENT_STATUSES.DRAFT] } },
  );

  if (!updatedSettlement) {
    throw new ApiError(409, COD_SETTLEMENT_MESSAGES.STATUS_CHANGED);
  }

  await codSettlementNotificationService.notifySettlementConfirmed({
    settlement: updatedSettlement,
  });

  return updatedSettlement;
};

/**
 * Completes a confirmed COD settlement and executes payout processing.
 *
 * @param {string} settlementId - ID of the settlement to complete.
 * @param {Object} payload - Completion details.
 * @param {string} [payload.notes=""] - Optional completion notes appended to existing settlement notes.
 * @param {string} [payload.bankTransferReference] - Bank transfer reference number (required for `BANK_TRANSFER`).
 * @param {Object} actor - Authenticated user completing the settlement.
 *
 * @returns {Promise<Object>} Updated settlement in `COMPLETED` status.
 *
 * @description
 * Business Logic:
 * - Validates settlement existence, actor access, and that current status is `CONFIRMED`.
 * - For `BANK_TRANSFER` payouts, requires a non-empty `bankTransferReference` and complete `bankDetails` (`bankName`, `accountNumber`, `accountHolder`).
 * - Applies a conditional update (`status: CONFIRMED`) to guard against concurrent status changes and records `settledAt`, `handledBy`, trimmed transfer reference, and merged notes.
 * - For `WALLET` payouts with `netPayoutAmount > 0`, calculates before/after balances and credits the customer's wallet.
 *
 * Side Effects:
 * - Runs a MongoDB transaction to update the settlement to `COMPLETED`, increment the customer's `walletBalance` (for wallet payouts), and record a `COD_PAYOUT` credit wallet transaction.
 * - Sends a settlement completion notification to the customer after the transaction commits.
 *
 * @throws {ApiError} 400 - Settlement is not `CONFIRMED`, bank transfer reference is missing, or bank details are incomplete.
 * @throws {ApiError} 403 - Actor does not have permission to access the settlement.
 * @throws {ApiError} 404 - Settlement, customer, or linked order (for dispatcher check) not found.
 * @throws {ApiError} 409 - Settlement status was concurrently modified.
 */
const completeSettlement = async (
  settlementId,
  { notes = "", bankTransferReference },
  actor,
) => {
  const settlement = await codSettlementRepository.findById(settlementId);
  if (!settlement) {
    throw new ApiError(404, COD_SETTLEMENT_MESSAGES.NOT_FOUND);
  }
  await checkSettlementAccess(settlement, actor);

  if (settlement.status !== SETTLEMENT_STATUSES.CONFIRMED) {
    throw new ApiError(
      400,
      COD_SETTLEMENT_MESSAGES.COMPLETE_INVALID_STATUS(settlement.status),
    );
  }

  if (
    settlement.payoutMethod === PAYOUT_METHODS.BANK_TRANSFER &&
    !bankTransferReference?.trim()
  ) {
    throw new ApiError(
      400,
      COD_SETTLEMENT_MESSAGES.BANK_TRANSFER_REFERENCE_REQUIRED,
    );
  }

  if (
    settlement.payoutMethod === PAYOUT_METHODS.BANK_TRANSFER &&
    (!settlement.bankDetails?.bankName ||
      !settlement.bankDetails?.accountNumber ||
      !settlement.bankDetails?.accountHolder)
  ) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.BANK_DETAILS_INCOMPLETE);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  let updatedSettlement;
  try {
    updatedSettlement = await codSettlementRepository.updateById(
      settlementId,
      {
        status: SETTLEMENT_STATUSES.COMPLETED,
        settledAt: new Date(),
        handledBy: actor.userId,
        bankTransferReference:
          settlement.payoutMethod === PAYOUT_METHODS.BANK_TRANSFER
            ? bankTransferReference.trim()
            : null,
        notes: notes
          ? [settlement.notes, COD_SETTLEMENT_MESSAGES.COMPLETION_NOTE(notes)]
              .filter(Boolean)
              .join(" | ")
          : settlement.notes,
      },
      session,
      { status: { $in: [SETTLEMENT_STATUSES.CONFIRMED] } },
    );

    if (!updatedSettlement) {
      throw new ApiError(409, COD_SETTLEMENT_MESSAGES.STATUS_CHANGED);
    }

    if (
      settlement.payoutMethod === PAYOUT_METHODS.WALLET &&
      settlement.netPayoutAmount > 0
    ) {
      const customerId = settlement.customerId?._id || settlement.customerId;
      const updatedCustomer = await customerService.adjustWalletBalance(
        customerId,
        settlement.netPayoutAmount,
        session,
      );

      if (!updatedCustomer) {
        throw new ApiError(404, CUSTOMER_MESSAGES.NOT_FOUND);
      }

      const balanceAfter = Number(updatedCustomer.walletBalance || 0);
      const balanceBefore = balanceAfter - settlement.netPayoutAmount;

      await walletTransactionService.recordTransaction(
        {
          customerId: updatedCustomer._id,
          type: WALLET_TRANSACTION_TYPES.COD_PAYOUT,
          direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
          amount: settlement.netPayoutAmount,
          balanceBefore,
          balanceAfter,
          settlementId: settlement._id,
          orderId: settlement.orderId?._id || settlement.orderId,
          reason: COD_SETTLEMENT_MESSAGES.WALLET_PAYOUT_REASON,
          handledBy: actor.userId,
          status: WALLET_TRANSACTION_STATUSES.SUCCESS,
          notes: COD_SETTLEMENT_MESSAGES.WALLET_PAYOUT_REASON,
        },
        session,
      );
    }

    await session.commitTransaction();
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    if (error?.code === 112) {
      throw new ApiError(409, WALLET_TRANSACTION_MESSAGES.BALANCE_CHANGED);
    }
    throw error;
  } finally {
    session.endSession();
  }

  await codSettlementNotificationService.notifySettlementCompleted({
    settlement: updatedSettlement,
    notes,
  });

  return updatedSettlement;
};

/**
 * Cancels a draft or confirmed COD settlement and releases its linked order for future settlement.
 *
 * @param {string} settlementId - ID of the settlement to cancel.
 * @param {string} reason - Reason for cancellation, appended to settlement notes.
 * @param {Object} actor - Authenticated user cancelling the settlement.
 *
 * @returns {Promise<Object>} Updated settlement in `CANCELLED` status.
 *
 * @description
 * Business Logic:
 * - Validates settlement existence and enforces actor access via `checkSettlementAccess`.
 * - Rejects cancellation if the settlement is already `COMPLETED` or `CANCELLED`.
 * - Performs a conditional update (`status` in `DRAFT` or `CONFIRMED`) to guard against concurrent state changes.
 *
 * Side Effects:
 * - Runs a MongoDB transaction to update the settlement to `CANCELLED` (recording `handledBy` and cancellation reason) and release the COD settlement claim on the associated order.
 * - Sends a settlement cancellation notification to the customer after the transaction commits.
 *
 * @throws {ApiError} 400 - Settlement is already `COMPLETED` or `CANCELLED`.
 * @throws {ApiError} 403 - Actor does not have permission to access the settlement.
 * @throws {ApiError} 404 - Settlement (or linked order for dispatcher scope check) not found.
 * @throws {ApiError} 409 - Settlement status was concurrently modified.
 */
const cancelSettlement = async (settlementId, reason, actor) => {
  const settlement = await codSettlementRepository.findById(settlementId);
  if (!settlement) {
    throw new ApiError(404, COD_SETTLEMENT_MESSAGES.NOT_FOUND);
  }
  await checkSettlementAccess(settlement, actor);

  if (settlement.status === SETTLEMENT_STATUSES.COMPLETED) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.CANNOT_CANCEL_COMPLETED);
  }

  if (settlement.status === SETTLEMENT_STATUSES.CANCELLED) {
    throw new ApiError(400, COD_SETTLEMENT_MESSAGES.ALREADY_CANCELLED);
  }

  const settlementOrderId = settlement.orderId?._id || settlement.orderId;

  const session = await mongoose.startSession();
  session.startTransaction();

  let updatedSettlement;
  try {
    updatedSettlement = await codSettlementRepository.updateById(
      settlementId,
      {
        status: SETTLEMENT_STATUSES.CANCELLED,
        handledBy: actor.userId,
        notes: [settlement.notes, COD_SETTLEMENT_MESSAGES.CANCEL_REASON(reason)]
          .filter(Boolean)
          .join(" | "),
      },
      session,
      {
        status: {
          $in: [SETTLEMENT_STATUSES.DRAFT, SETTLEMENT_STATUSES.CONFIRMED],
        },
      },
    );

    if (!updatedSettlement) {
      throw new ApiError(409, COD_SETTLEMENT_MESSAGES.STATUS_CHANGED);
    }

    if (settlementOrderId) {
      await orderService.releaseCodSettlement([settlementOrderId], session);
    }
    await session.commitTransaction();
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    session.endSession();
  }

  await codSettlementNotificationService.notifySettlementCancelled({
    settlement: updatedSettlement,
    notes: reason || "",
  });

  return updatedSettlement;
};

/**
 * Retrieves a paginated list of COD settlements scoped to the actor's permissions.
 *
 * @param {Object} [options={}] - Query and pagination options.
 * @param {Object} [options.filter={}] - Base MongoDB filter criteria.
 * @param {number|string} [options.page=1] - Page number (normalized to >= 1).
 * @param {number|string} [options.limit=10] - Items per page (normalized to >= 1).
 * @param {Object} [options.sort={ createdAt: -1 }] - MongoDB sort specification.
 * @param {Object|null} [options.actor=null] - Authenticated user used to apply role-based scoping.
 *
 * @returns {Promise<{ settlements: Array<Object>, pagination: { page: number, limit: number, total: number, totalPages: number } }>} Paginated settlements and metadata.
 *
 * @description
 * Business Logic:
 * - Normalizes `page` and `limit` into positive integers and calculates `skip`.
 * - When `actor.role` is `DISPATCHER`, restricts results to settlements belonging to `actor.warehouseId`.
 * - Executes data retrieval and total count queries in parallel.
 *
 * Side Effects:
 * - None (read-only database queries).
 */
const getAll = async ({
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
  actor = null,
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  let queryFilter = filter;
  if (actor?.role === ROLES.DISPATCHER) {
    if (!actor.warehouseId) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.DISPATCHER_NOT_ASSIGNED);
    }
    queryFilter = { $and: [filter, { warehouseId: actor.warehouseId }] };
  }

  const [settlements, total] = await Promise.all([
    codSettlementRepository.findAll({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    codSettlementRepository.countAll({ filter: queryFilter }),
  ]);

  return {
    settlements,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getMySettlements = async ({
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

  if (!effectiveCustomerId) {
    throw new ApiError(403, COD_SETTLEMENT_MESSAGES.ACCESS_DENIED);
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

/**
 * Verifies whether the given actor is authorized to access a COD settlement.
 *
 * @param {Object} settlement - COD settlement document (populated or unpopulated `customerId` and `orderId`).
 * @param {Object|null} actor - Authenticated user requesting access.
 *
 * @returns {Promise<void>} Resolves when access is permitted.
 *
 * @description
 * Business Logic:
 * - For `CUSTOMER` actors, verifies `actor.customerId` matches the settlement's `customerId`.
 * - For `DISPATCHER` actors, verifies the settlement references a valid `orderId` and delegates warehouse-scope verification to `orderService.getById`.
 * - Other roles pass without additional checks.
 *
 * Side Effects:
 * - None (read-only order lookup for dispatcher verification).
 *
 * @throws {ApiError} 403 - Customer does not own the settlement, or dispatcher lacks access to the settlement's order/warehouse.
 * @throws {ApiError} 404 - Linked order not found when validating dispatcher access.
 */
const checkSettlementAccess = async (settlement, actor) => {
  if (actor?.role === ROLES.CUSTOMER) {
    const sCustomerId = (
      settlement.customerId?._id || settlement.customerId
    )?.toString();
    if (
      !actor.customerId ||
      !sCustomerId ||
      sCustomerId !== actor.customerId.toString()
    ) {
      throw new ApiError(403, COD_SETTLEMENT_MESSAGES.ACCESS_DENIED);
    }
  }

  if (actor?.role === ROLES.DISPATCHER) {
    if (!actor.warehouseId) {
      throw new ApiError(403, WAREHOUSE_MESSAGES.DISPATCHER_NOT_ASSIGNED);
    }

    const settlementWarehouseId =
      settlement.warehouseId?._id || settlement.warehouseId;
    if (settlementWarehouseId) {
      if (settlementWarehouseId.toString() !== actor.warehouseId.toString()) {
        throw new ApiError(403, COD_SETTLEMENT_MESSAGES.ACCESS_DENIED);
      }
      return;
    }

    const orderId = settlement.orderId?._id || settlement.orderId;
    if (!orderId) {
      throw new ApiError(403, COD_SETTLEMENT_MESSAGES.ACCESS_DENIED);
    }
    await orderService.getById(orderId, true, actor);
  }
};

const getById = async (settlementId, actor = null) => {
  const settlement = await codSettlementRepository.findById(settlementId);
  if (!settlement) {
    throw new ApiError(404, COD_SETTLEMENT_MESSAGES.NOT_FOUND);
  }

  await checkSettlementAccess(settlement, actor);

  return settlement;
};

const getByCode = async (code, actor = null) => {
  const settlement = await codSettlementRepository.findByCode(code);
  if (!settlement) {
    throw new ApiError(404, COD_SETTLEMENT_MESSAGES.NOT_FOUND);
  }

  await checkSettlementAccess(settlement, actor);

  return settlement;
};

export default {
  generateSettlement,
  confirmSettlement,
  completeSettlement,
  cancelSettlement,
  getAll,
  getMySettlements,
  getById,
  getByCode,
};
