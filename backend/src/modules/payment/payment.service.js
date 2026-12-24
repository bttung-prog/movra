import mongoose from "mongoose";

import logger from "../../configs/logger.js";

import { PAYMENT_STATUSES } from "../../constants/payment/paymentStatuses.js";
import {
  PAYMENT_METHODS,
  PAYER_TYPES,
} from "../../constants/payment/paymentMethods.js";
import { PAYMENT_PURPOSES } from "../../constants/payment/paymentPurposes.js";
import { INVOICE_STATUSES } from "../../constants/invoice/invoiceStatuses.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { ROLES } from "../../constants/user/roles.js";
import {
  PAYMENT_MESSAGES,
  INVOICE_MESSAGES,
  ORDER_MESSAGES,
} from "../../constants/messages.js";
import {
  WALLET_TRANSACTION_TYPES,
  WALLET_TRANSACTION_DIRECTIONS,
} from "../../constants/wallet/walletTransactionTypes.js";
import { WALLET_TRANSACTION_STATUSES } from "../../constants/wallet/walletTransactionStatuses.js";

import { ApiError } from "../../utils/ApiError.js";
import { getActorUserId } from "../../utils/actor.util.js";
import { generateCode } from "../../utils/generateCode.js";

import invoiceService from "../invoice/invoice.service.js";
import orderService from "../order/order.service.js";
import tripService from "../trip/trip.service.js";
import customerService from "../customer/customer.service.js";
import walletTransactionService from "../walletTransaction/walletTransaction.service.js";

import paymentRepository from "./payment.repository.js";
import paymentNotificationService from "./paymentNotification.service.js";
import invoiceNotificationService from "../invoice/invoiceNotification.service.js";
import walletNotificationService from "../walletTransaction/walletNotification.service.js";

const assertCustomerOwnsResource = (resourceCustomerId, actor) => {
  if (actor?.role !== ROLES.CUSTOMER) {
    return;
  }

  const ownerId = resourceCustomerId?._id || resourceCustomerId;
  if (
    !actor.customerId ||
    !ownerId ||
    ownerId.toString() !== actor.customerId.toString()
  ) {
    throw new ApiError(403, PAYMENT_MESSAGES.ACCESS_DENIED);
  }
};

const buildVietQrUrl = (amount, paymentCode) => {
  const { VIETQR_BANK_ID, VIETQR_ACCOUNT_NUMBER, VIETQR_ACCOUNT_NAME } =
    process.env;

  if (!VIETQR_BANK_ID || !VIETQR_ACCOUNT_NUMBER) {
    throw new ApiError(500, PAYMENT_MESSAGES.VIETQR_CONFIGURATION_MISSING);
  }

  const template = process.env.VIETQR_TEMPLATE || "compact2";
  const query = new URLSearchParams({
    amount: String(amount),
    addInfo: paymentCode,
  });
  if (VIETQR_ACCOUNT_NAME) {
    query.set("accountName", VIETQR_ACCOUNT_NAME);
  }

  return `https://img.vietqr.io/image/${encodeURIComponent(VIETQR_BANK_ID)}-${encodeURIComponent(VIETQR_ACCOUNT_NUMBER)}-${encodeURIComponent(template)}.png?${query}`;
};

/**
 * Applies all downstream financial effects of a completed payment across the linked invoice, order(s), customer, and wallet inside an active transaction.
 *
 * @param {Object} params - Completed payment synchronization parameters.
 * @param {string|null} [params.invoiceId] - Linked invoice ID (required whenever `orderId` is provided).
 * @param {string|null} [params.orderId] - Linked order ID (optional; inferred from single-order invoice when fully paid).
 * @param {number} params.paymentAmount - Amount paid in this payment.
 * @param {string} params.paymentMethod - Payment method (`WALLET_BALANCE`, `BANK`, `CASH`, etc.).
 * @param {string} params.payerType - Payer type (`CUSTOMER`, `DRIVER`, etc.).
 * @param {string|null} [params.customerId] - Customer ID (inferred from invoice/order if omitted).
 * @param {string|null} [params.paymentId=null] - Payment ID recorded on wallet debit transactions.
 * @param {Object} params.session - Active MongoDB transaction session.
 * @param {Object|null} [params.actor=null] - Optional authenticated actor for invoice/order access validation.
 * @param {boolean} [params.releaseInvoiceReservation=false] - When true, also decrements `invoice.pendingAmount` by `paymentAmount`.
 *
 * @returns {Promise<void>} Resolves once invoice, order(s), customer, and wallet updates complete.
 *
 * @description
 * Business Logic:
 * - Rejects order payments that lack a linked `invoiceId` (`409`).
 * - When `invoiceId` is present, validates order membership, payable invoice status (`ISSUED`, `PARTIALLY_PAID`, `OVERDUE`), and `paymentAmount <= invoice.remainingAmount`, then updates `paidAmount`, `remainingAmount`, `status` (`PAID`/`PARTIALLY_PAID`), and optionally releases `pendingAmount` with optimistic guards.
 * - For multi-order invoices (`invoiceOrderIds.length > 1`), distributes cumulative `paidAmount` across orders via `orderService.applyInvoicePayment`; for single-order invoices, updates the order's `paymentStatus`, `paymentTime`, and (for `CUSTOMER` payers) `paymentMethod`, `shippingFeePaidAmount`, and `shippingFeePaid`.
 * - For `WALLET_BALANCE` payments, verifies and atomically debits `customer.walletBalance` (`walletBalance >= paymentAmount`), updates `lastPurchaseDate`, and records a `PAYMENT`/`DEBIT` wallet transaction; for other methods, updates `lastPurchaseDate`.
 *
 * Side Effects:
 * - Updates invoice payment progress, linked order(s), customer (`lastPurchaseDate` and optionally `walletBalance`), and inserts a `walletTransaction` record in the database within `session`.
 *
 * @throws {ApiError} 400 - Customer has insufficient `walletBalance` for a `WALLET_BALANCE` payment.
 * @throws {ApiError} 403 - Actor lacks access to the invoice or order.
 * @throws {ApiError} 404 - Invoice, order, or customer not found.
 * @throws {ApiError} 409 - Missing `invoiceId` for an order payment, order/invoice mismatch, invoice unpayable, or concurrent invoice/order state conflict.
 */
const syncCompletedPaymentEffects = async ({
  invoiceId,
  orderId,
  paymentAmount,
  paymentMethod,
  payerType,
  customerId,
  paymentId = null,
  session,
  actor = null,
  releaseInvoiceReservation = false,
}) => {
  let targetCustomerId = customerId;
  let invoicePaidAmount = null;
  let invoiceIsPaid = null;
  let invoiceOrderIds = [];

  if (orderId && !invoiceId) {
    throw new ApiError(409, PAYMENT_MESSAGES.ORDER_INVOICE_REQUIRED);
  }

  if (invoiceId) {
    const invoice = await invoiceService.getById(invoiceId, actor, session);
    invoiceOrderIds = invoiceService.getInvoiceOrderIds(invoice);
    if (
      orderId &&
      !invoiceOrderIds.some(
        (invoiceOrderId) => invoiceOrderId.toString() === orderId.toString(),
      )
    ) {
      throw new ApiError(409, INVOICE_MESSAGES.ORDER_MISMATCH);
    }

    if (
      ![
        INVOICE_STATUSES.ISSUED,
        INVOICE_STATUSES.PARTIALLY_PAID,
        INVOICE_STATUSES.OVERDUE,
      ].includes(invoice.status)
    ) {
      throw new ApiError(
        409,
        INVOICE_MESSAGES.CANNOT_PAY_UNISSUED(invoice.status),
      );
    }

    if (paymentAmount > invoice.remainingAmount) {
      throw new ApiError(
        409,
        PAYMENT_MESSAGES.EXCEEDS_REMAINING_AMOUNT(invoice.remainingAmount),
      );
    }

    targetCustomerId =
      targetCustomerId || invoice.customerId?._id || invoice.customerId;
    const newPaidAmount = (invoice.paidAmount || 0) + paymentAmount;
    invoicePaidAmount = newPaidAmount;
    const newRemainingAmount = invoice.remainingAmount - paymentAmount;
    const newStatus =
      newRemainingAmount === 0
        ? INVOICE_STATUSES.PAID
        : INVOICE_STATUSES.PARTIALLY_PAID;
    invoiceIsPaid = newStatus === INVOICE_STATUSES.PAID;

    const updatedInvoice = await invoiceService.updatePaymentProgress(
      invoiceId,
      {
        paidAmount: newPaidAmount,
        remainingAmount: newRemainingAmount,
        status: newStatus,
        ...(releaseInvoiceReservation
          ? { $inc: { pendingAmount: -paymentAmount } }
          : {}),
      },
      session,
      {
        status: {
          $in: [
            INVOICE_STATUSES.ISSUED,
            INVOICE_STATUSES.PARTIALLY_PAID,
            INVOICE_STATUSES.OVERDUE,
          ],
        },
        paidAmount: invoice.paidAmount || 0,
        remainingAmount: { $gte: paymentAmount },
        ...(releaseInvoiceReservation
          ? { pendingAmount: { $gte: paymentAmount } }
          : {}),
      },
    );
    if (!updatedInvoice) {
      throw new ApiError(
        409,
        PAYMENT_MESSAGES.EXCEEDS_REMAINING_AMOUNT(invoice.remainingAmount),
      );
    }

    const targetOrderId = invoiceOrderIds[0] || null;
    if (!orderId && targetOrderId && newStatus === INVOICE_STATUSES.PAID) {
      orderId = targetOrderId;
    }
  }

  if (invoiceOrderIds.length > 1) {
    await orderService.applyInvoicePayment({
      orderIds: invoiceOrderIds,
      paidAmount: invoicePaidAmount,
      paymentMethod: payerType === PAYER_TYPES.CUSTOMER ? paymentMethod : null,
      paymentTime: new Date(),
      session,
    });
  }

  let order = null;
  if (invoiceOrderIds.length <= 1 && orderId) {
    order = await orderService.getById(orderId, true, actor, session);
    if (order) {
      targetCustomerId =
        targetCustomerId || order.customerId?._id || order.customerId;
      const updateData = {
        paymentStatus:
          invoiceIsPaid === false
            ? PAYMENT_STATUSES.PENDING
            : PAYMENT_STATUSES.COMPLETED,
        paymentTime: new Date(),
      };

      if (payerType === PAYER_TYPES.CUSTOMER) {
        updateData.paymentMethod = paymentMethod;
        const shippingFee = Number(order.shippingFee || 0);
        updateData.shippingFeePaidAmount = Math.min(
          shippingFee,
          Math.max(0, invoicePaidAmount ?? 0),
        );
        updateData.shippingFeePaid =
          updateData.shippingFeePaidAmount >= shippingFee;
      }

      await orderService.updateById({
        orderId,
        updateData,
        session,
        user: actor,
      });
    }
  }

  if (targetCustomerId) {
    const customer = await customerService.getById(targetCustomerId, session);

    const customerUpdate = {
      lastPurchaseDate: new Date(),
    };

    if (paymentMethod === PAYMENT_METHODS.WALLET_BALANCE) {
      const balanceBefore = Number(customer.walletBalance || 0);
      if (balanceBefore < paymentAmount) {
        throw new ApiError(400, PAYMENT_MESSAGES.INSUFFICIENT_WALLET_BALANCE);
      }
      const balanceAfter = balanceBefore - paymentAmount;

      const updatedCustomer = await customerService.updateById(
        targetCustomerId,
        {
          ...customerUpdate,
          $inc: { walletBalance: -paymentAmount },
        },
        session,
        { walletBalance: { $gte: paymentAmount } },
      );
      if (!updatedCustomer) {
        throw new ApiError(400, PAYMENT_MESSAGES.INSUFFICIENT_WALLET_BALANCE);
      }

      await walletTransactionService.recordTransaction(
        {
          transactionCode: generateCode("WTRX"),
          customerId: targetCustomerId,
          type: WALLET_TRANSACTION_TYPES.PAYMENT,
          direction: WALLET_TRANSACTION_DIRECTIONS.DEBIT,
          amount: paymentAmount,
          balanceBefore,
          balanceAfter,
          paymentId,
          orderId: orderId || null,
          status: WALLET_TRANSACTION_STATUSES.SUCCESS,
          notes:
            `Thanh toán ${invoiceId ? `hóa đơn ${invoiceId}` : `đơn hàng ${orderId || ""}`}`.trim(),
        },
        session,
      );
      return;
    }

    await customerService.updateById(targetCustomerId, customerUpdate, session);
  }
};

const notifyInvoicePaymentState = async ({
  invoiceId,
  actor = null,
  paymentId = null,
}) => {
  if (!invoiceId) return false;

  const invoice = await invoiceService.getById(invoiceId);
  if (invoice.status === INVOICE_STATUSES.PAID) {
    await invoiceNotificationService.notifyInvoicePaid({
      invoice,
      actor,
      paymentId,
    });
    return true;
  }

  if (invoice.status === INVOICE_STATUSES.PARTIALLY_PAID) {
    await invoiceNotificationService.notifyInvoicePartiallyPaid({
      invoice,
      actor,
      paymentId,
    });
    return true;
  }

  return false;
};

/**
 * Creates a customer or staff payment record, optionally issuing a draft invoice, reserving pending balance, or completing immediately.
 *
 * @param {Object} payload - Payment creation payload.
 * @param {string} [payload.invoiceId] - Target invoice ID (if omitted while `orderId` is given, resolves the order's active invoice).
 * @param {string} [payload.orderId] - Optional linked order ID.
 * @param {string} [payload.payerType=PAYER_TYPES.CUSTOMER] - Payer type (customers are restricted to `PAYER_TYPES.CUSTOMER`).
 * @param {number} payload.paymentAmount - Amount to pay.
 * @param {string} payload.paymentMethod - Payment method (`WALLET_BALANCE`, `BANK`, `CASH`, etc.).
 * @param {string} [payload.transactionReference] - Optional external bank/gateway reference.
 * @param {string} [payload.proofUrl] - Optional payment proof image/file URL.
 * @param {string} [payload.notes=""] - Optional payment notes.
 * @param {boolean} [payload.isImmediateVerify=false] - Allows `ADMIN`/`ACCOUNTANT` actors to mark the payment `COMPLETED` immediately.
 * @param {Object} actor - Authenticated actor creating the payment.
 *
 * @returns {Promise<Object>} Newly created payment document (`COMPLETED` or `PENDING`).
 *
 * @description
 * Business Logic:
 * - Restricts `CUSTOMER` actors to `PAYER_TYPES.CUSTOMER` and enforces resource ownership on linked invoices and orders.
 * - Resolves `linkedInvoiceId` from `orderId` if omitted; validates invoice is payable (`DRAFT`/`ISSUED`/`PARTIALLY_PAID`/`OVERDUE`, not `PAID`/`CANCELLED`), `paymentAmount <= remainingAmount - pendingAmount`, and `orderId` belongs to the invoice.
 * - Rejects `cancelled` orders for customer payments and pre-checks `customer.walletBalance` for `WALLET_BALANCE`.
 * - Determines immediate completion (`WALLET_BALANCE`, or `ADMIN`/`ACCOUNTANT` with `isImmediateVerify`), generates a `PAY` code, and builds a VietQR URL for customer `BANK` payments.
 * - Inside a MongoDB transaction: auto-issues `DRAFT` invoices, reserves `invoice.pendingAmount` for `PENDING` invoice payments (`409` on conflict), creates the payment, and runs `syncCompletedPaymentEffects` if `COMPLETED`.
 * - Catches and logs post-commit notification errors so notification failures do not fail the payment.
 *
 * Side Effects:
 * - Runs a MongoDB transaction inserting the `payment` document and (as applicable) issuing a `DRAFT` invoice, reserving `invoice.pendingAmount`, or applying full completed-payment updates via `syncCompletedPaymentEffects`.
 * - After commit, sends pending, invoice-payment-state, or payment-completed notifications (errors logged via `logger.error`).
 *
 * @throws {ApiError} 400 - Missing active invoice for order, invoice already paid/cancelled/unpayable, amount exceeds available remaining balance, order/invoice mismatch, cancelled order, missing customer for wallet, or insufficient wallet balance.
 * @throws {ApiError} 403 - Customer used non-customer `payerType` or does not own the invoice/order.
 * @throws {ApiError} 404 - Invoice, order, or customer not found.
 * @throws {ApiError} 409 - Concurrent reservation/payment exceeded available invoice balance or invoice/order state changed.
 * @throws {ApiError} 500 - Missing VietQR environment configuration for customer `BANK` payments.
 */
const create = async (payload, actor) => {
  const {
    invoiceId,
    orderId: inputOrderId,
    payerType: requestedPayerType = PAYER_TYPES.CUSTOMER,
    paymentAmount,
    paymentMethod,
    transactionReference,
    proofUrl,
    notes = "",
    isImmediateVerify = false,
  } = payload;
  if (
    actor?.role === ROLES.CUSTOMER &&
    requestedPayerType !== PAYER_TYPES.CUSTOMER
  ) {
    throw new ApiError(403, PAYMENT_MESSAGES.CUSTOMER_PAYER_TYPE_ONLY);
  }
  const payerType =
    actor?.role === ROLES.CUSTOMER ? PAYER_TYPES.CUSTOMER : requestedPayerType;

  let invoice = null;
  let finalOrderId = inputOrderId;
  let linkedInvoiceId = invoiceId;
  let customerId = null;
  let availableInvoiceAmount = null;

  if (!linkedInvoiceId && finalOrderId) {
    const activeInvoice = await invoiceService.getByOrderId(
      finalOrderId,
      actor,
    );
    if (!activeInvoice) {
      await orderService.getById(finalOrderId, true, actor);
      throw new ApiError(400, PAYMENT_MESSAGES.ORDER_INVOICE_REQUIRED);
    }
    linkedInvoiceId = activeInvoice._id;
  }

  if (linkedInvoiceId) {
    invoice = await invoiceService.getById(linkedInvoiceId, actor);
    if (!invoice) {
      throw new ApiError(404, INVOICE_MESSAGES.NOT_FOUND);
    }
    assertCustomerOwnsResource(invoice.customerId, actor);

    if (
      invoice.status === INVOICE_STATUSES.PAID ||
      invoice.remainingAmount <= 0
    ) {
      throw new ApiError(400, INVOICE_MESSAGES.ALREADY_PAID);
    }

    if (invoice.status === INVOICE_STATUSES.CANCELLED) {
      throw new ApiError(400, INVOICE_MESSAGES.CANNOT_PAY_CANCELLED);
    }

    if (
      ![
        INVOICE_STATUSES.DRAFT,
        INVOICE_STATUSES.ISSUED,
        INVOICE_STATUSES.PARTIALLY_PAID,
        INVOICE_STATUSES.OVERDUE,
      ].includes(invoice.status)
    ) {
      throw new ApiError(
        400,
        INVOICE_MESSAGES.CANNOT_PAY_UNISSUED(invoice.status),
      );
    }

    availableInvoiceAmount =
      invoice.remainingAmount - Number(invoice.pendingAmount || 0);
    if (paymentAmount > availableInvoiceAmount) {
      throw new ApiError(
        400,
        PAYMENT_MESSAGES.EXCEEDS_REMAINING_AMOUNT(availableInvoiceAmount),
      );
    }

    const invoiceOrderIds = invoiceService.getInvoiceOrderIds(invoice);
    if (
      finalOrderId &&
      !invoiceOrderIds.some(
        (invoiceOrderId) =>
          invoiceOrderId.toString() === finalOrderId.toString(),
      )
    ) {
      throw new ApiError(400, INVOICE_MESSAGES.ORDER_MISMATCH);
    }

    finalOrderId = finalOrderId || invoiceOrderIds[0] || null;
    customerId = invoice.customerId?._id || invoice.customerId;
  }

  if (
    finalOrderId &&
    (actor?.role === ROLES.CUSTOMER ||
      payerType === PAYER_TYPES.CUSTOMER ||
      !customerId)
  ) {
    const order = await orderService.getById(finalOrderId, true, actor);
    assertCustomerOwnsResource(order.customerId, actor);

    if (payerType === PAYER_TYPES.CUSTOMER) {
      if (order.status === "cancelled") {
        throw new ApiError(
          400,
          ORDER_MESSAGES.CANCELLED_ORDER_CANNOT_BE_BILLED,
        );
      }

      customerId = customerId || order.customerId?._id || order.customerId;
    } else if (!customerId) {
      customerId = order.customerId?._id || order.customerId;
    }
  }

  customerId = customerId || actor?.customerId || null;

  if (paymentMethod === PAYMENT_METHODS.WALLET_BALANCE) {
    if (!customerId) {
      throw new ApiError(400, PAYMENT_MESSAGES.CUSTOMER_REQUIRED_FOR_WALLET);
    }

    const customer = await customerService.getById(customerId);
    if (customer.walletBalance < paymentAmount) {
      throw new ApiError(400, PAYMENT_MESSAGES.INSUFFICIENT_WALLET_BALANCE);
    }
  }

  const isStaff = [ROLES.ADMIN, ROLES.ACCOUNTANT].includes(actor?.role);
  const shouldCompleteImmediately =
    paymentMethod === PAYMENT_METHODS.WALLET_BALANCE ||
    (isStaff && Boolean(isImmediateVerify));
  const initialStatus = shouldCompleteImmediately
    ? PAYMENT_STATUSES.COMPLETED
    : PAYMENT_STATUSES.PENDING;

  const paymentCode = generateCode("PAY");
  const qrCodeUrl =
    paymentMethod === PAYMENT_METHODS.BANK && payerType === PAYER_TYPES.CUSTOMER
      ? buildVietQrUrl(paymentAmount, paymentCode)
      : null;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const paymentData = {
      paymentCode,
      invoiceId: linkedInvoiceId || null,
      orderId: finalOrderId || null,
      customerId: customerId || null,
      payerType,
      paymentDate: new Date(),
      paymentAmount,
      paymentMethod,
      qrCodeUrl,
      paymentStatus: initialStatus,
      invoiceAmountReserved:
        Boolean(linkedInvoiceId) && initialStatus === PAYMENT_STATUSES.PENDING,
      transactionReference: transactionReference || null,
      handledBy: shouldCompleteImmediately ? getActorUserId(actor) : null,
      proofUrl: proofUrl || null,
      notes,
    };

    if (invoice?.status === INVOICE_STATUSES.DRAFT) {
      await invoiceService.issueInvoice(linkedInvoiceId, null, session);
    }

    if (paymentData.invoiceAmountReserved) {
      const reservedInvoice = await invoiceService.reservePendingPayment(
        linkedInvoiceId,
        paymentAmount,
        session,
      );
      if (!reservedInvoice) {
        throw new ApiError(
          409,
          PAYMENT_MESSAGES.EXCEEDS_REMAINING_AMOUNT(
            availableInvoiceAmount ?? 0,
          ),
        );
      }
    }

    const newPayment = await paymentRepository.create(paymentData, session);

    if (initialStatus === PAYMENT_STATUSES.COMPLETED) {
      await syncCompletedPaymentEffects({
        invoiceId: linkedInvoiceId,
        orderId: finalOrderId,
        paymentAmount,
        paymentMethod,
        payerType,
        customerId,
        paymentId: newPayment._id,
        session,
        actor,
      });
    }

    await session.commitTransaction();

    try {
      const notificationPayment =
        (await paymentRepository.findById(newPayment._id)) || newPayment;

      if (initialStatus === PAYMENT_STATUSES.PENDING) {
        await paymentNotificationService.notifyPaymentPending({
          payment: notificationPayment,
          actor,
          includeAccountants: actor?.role === ROLES.CUSTOMER,
        });
      } else {
        const invoiceNotified = await notifyInvoicePaymentState({
          invoiceId: linkedInvoiceId,
          actor,
          paymentId: newPayment._id,
        });

        if (!invoiceNotified) {
          await paymentNotificationService.notifyPaymentCompleted({
            payment: notificationPayment,
          });
        }
      }
    } catch (error) {
      logger.error("Failed to create payment notification", {
        paymentId: newPayment._id,
        error: error.message,
      });
    }

    return newPayment;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Creates a `PENDING` customer wallet top-up payment while enforcing unique transaction references per payment method.
 *
 * @param {Object} paymentData - Top-up payment fields (must include `paymentMethod`, `transactionReference`, `customerId`, `paymentAmount`, etc.).
 * @param {Object|null} [session=null] - Optional MongoDB session for running inside a caller-managed transaction.
 *
 * @returns {Promise<Object>} Newly created `PENDING` `WALLET_TOP_UP` payment document.
 *
 * @description
 * Business Logic:
 * - Trims and validates that `transactionReference` is non-empty.
 * - Checks for an existing top-up with the same `paymentMethod` and `transactionReference` to prevent duplicate credits.
 * - Enforces `payerType: CUSTOMER`, `purpose: WALLET_TOP_UP`, and `paymentStatus: PENDING`.
 * - Maps MongoDB duplicate-key errors (`code === 11000` on `transactionReference`) to `409`.
 *
 * Side Effects:
 * - Inserts a `PENDING` `payment` document in the database (within `session` if provided).
 *
 * @throws {ApiError} 400 - Missing or blank `transactionReference`.
 * @throws {ApiError} 409 - Duplicate top-up `transactionReference` already exists.
 */
const createWalletTopUp = async (paymentData, session = null) => {
  const transactionReference =
    paymentData.transactionReference?.trim() || paymentData.paymentCode?.trim();
  if (!transactionReference) {
    throw new ApiError(400, PAYMENT_MESSAGES.INVALID_TOPUP_REFERENCE);
  }

  const duplicateReference = await paymentRepository.findTopUpByReference(
    paymentData.paymentMethod,
    transactionReference,
  );
  if (duplicateReference) {
    throw new ApiError(409, PAYMENT_MESSAGES.DUPLICATE_TOPUP_REFERENCE);
  }

  const qrCodeUrl =
    paymentData.qrCodeUrl ??
    (paymentData.paymentMethod === PAYMENT_METHODS.BANK &&
    paymentData.paymentCode
      ? buildVietQrUrl(paymentData.paymentAmount, paymentData.paymentCode)
      : null);

  try {
    return await paymentRepository.create(
      {
        ...paymentData,
        transactionReference,
        qrCodeUrl,
        payerType: PAYER_TYPES.CUSTOMER,
        purpose: PAYMENT_PURPOSES.WALLET_TOP_UP,
        paymentStatus: PAYMENT_STATUSES.PENDING,
      },
      session,
    );
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.transactionReference) {
      throw new ApiError(409, PAYMENT_MESSAGES.DUPLICATE_TOPUP_REFERENCE);
    }
    throw error;
  }
};

/**
 * Creates a `PENDING` driver COD remittance payment covering one or more delivered orders awaiting remittance.
 *
 * @param {Object} payload - Driver remittance payload.
 * @param {string} [payload.tripId] - Optional trip ID all remitted orders must belong to.
 * @param {Array<string>} [payload.orderIds=[]] - Unique IDs of delivered COD orders being remitted.
 * @param {number} payload.paymentAmount - Total remitted amount (must exactly equal the sum of remaining unremitted COD across `orderIds`).
 * @param {string} payload.paymentMethod - Remittance payment method (`CASH`, `BANK`, etc.).
 * @param {string} [payload.transactionReference] - Optional transfer reference.
 * @param {string} [payload.proofUrl] - Optional remittance proof URL.
 * @param {string} [payload.notes=""] - Optional remittance notes.
 * @param {Object} driverUser - Driver actor submitting the remittance (`driverId`, `userId`).
 * @param {Object|null} [actor=null] - Optional actor forwarded to `tripService.getById` for access checks.
 *
 * @returns {Promise<Object>} Newly created `PENDING` driver remittance payment document.
 *
 * @description
 * Business Logic:
 * - Validates optional `tripId`, rejects duplicate `orderIds`, and loads all target orders (`404` if any are missing).
 * - For each order, verifies it is `DELIVERED`, not `codSettled` (`409`), assigned to `driverUser.driverId` (`403`), belongs to `tripId` (if supplied), has `codAmount > 0`, and has unremitted COD remaining.
 * - Accumulates `expectedRemittanceAmount = sum(codAmount - codRemittedAmount)` and requires `Number(paymentAmount) === expectedRemittanceAmount`.
 * - Rejects if any order in `orderIds` is already included in another `PENDING` remittance (`409`).
 *
 * Side Effects:
 * - Inserts a `PENDING` `DRIVER` `payment` document with per-order `codOrders` breakdown in the database.
 * - Sends a driver remittance notification via `paymentNotificationService.notifyDriverRemittanceCreated`.
 *
 * @throws {ApiError} 400 - Duplicate order IDs, order not delivered, order/trip mismatch, order has no COD, COD already fully remitted, or `paymentAmount` does not match expected remittance total.
 * @throws {ApiError} 403 - Driver is not assigned to one of the COD orders (or lacks trip access).
 * @throws {ApiError} 404 - Trip or one or more orders not found.
 * @throws {ApiError} 409 - An order is already COD-settled or already has a pending remittance payment.
 */
const createDriverRemittance = async (payload, driverUser, actor = null) => {
  const {
    tripId,
    orderIds = [],
    paymentAmount,
    paymentMethod,
    transactionReference,
    proofUrl,
    notes = "",
  } = payload;

  const paymentCode = generateCode("PAY");

  if (tripId) {
    await tripService.getById(tripId, true, actor);
  }

  const uniqueOrderIds = Array.from(
    new Set(orderIds.map((id) => id?.toString())),
  );
  if (uniqueOrderIds.length !== orderIds.length) {
    throw new ApiError(400, PAYMENT_MESSAGES.DUPLICATE_COD_ORDER);
  }

  const orderDocs = await orderService.getOrdersForRemittance(uniqueOrderIds);

  if (orderDocs.length !== uniqueOrderIds.length) {
    throw new ApiError(404, ORDER_MESSAGES.NOT_FOUND);
  }

  const codOrders = [];
  let expectedRemittanceAmount = 0;

  for (const orderDoc of orderDocs) {
    if (orderDoc.status !== ORDER_STATUSES.DELIVERED) {
      throw new ApiError(400, PAYMENT_MESSAGES.COD_ORDER_NOT_DELIVERED);
    }
    if (orderDoc.codSettled) {
      throw new ApiError(409, PAYMENT_MESSAGES.COD_ALREADY_SETTLED);
    }

    const assignedDriverId =
      orderDoc.tripId?.driverId?._id || orderDoc.tripId?.driverId;
    if (
      driverUser?.driverId &&
      assignedDriverId?.toString() !== driverUser.driverId.toString()
    ) {
      throw new ApiError(
        403,
        PAYMENT_MESSAGES.DRIVER_NOT_ASSIGNED_TO_COD_ORDER,
      );
    }

    const orderTripId = orderDoc.tripId?._id || orderDoc.tripId;
    if (tripId && orderTripId?.toString() !== tripId.toString()) {
      throw new ApiError(400, PAYMENT_MESSAGES.COD_ORDER_TRIP_MISMATCH);
    }

    const expectedCod = Number(orderDoc.codAmount || 0);
    if (expectedCod <= 0) {
      throw new ApiError(400, PAYMENT_MESSAGES.ORDER_HAS_NO_COD);
    }
    const remittedSoFar = Number(orderDoc.codRemittedAmount || 0);
    if (remittedSoFar >= expectedCod) {
      throw new ApiError(400, PAYMENT_MESSAGES.COD_ALREADY_REMITTED);
    }

    const availableToRemit = expectedCod - remittedSoFar;
    expectedRemittanceAmount += availableToRemit;
    codOrders.push({
      orderId: orderDoc._id,
      expectedCod,
      collectedAmount: 0,
      remittedAmount: availableToRemit,
      shortfallAmount: 0,
    });
  }

  if (Number(paymentAmount) !== expectedRemittanceAmount) {
    throw new ApiError(
      400,
      PAYMENT_MESSAGES.REMITTANCE_AMOUNT_MISMATCH(expectedRemittanceAmount),
    );
  }

  const pendingRemittance =
    await paymentRepository.findPendingRemittanceByOrderIds(uniqueOrderIds);
  if (pendingRemittance) {
    throw new ApiError(
      409,
      PAYMENT_MESSAGES.PENDING_REMITTANCE_EXISTS(pendingRemittance.paymentCode),
    );
  }

  const discrepancyAmount = 0;

  const paymentData = {
    paymentCode,
    tripId: tripId || null,
    orderId: codOrders.length === 1 ? codOrders[0].orderId : null,
    codOrders,
    discrepancyAmount,
    driverId: driverUser?.driverId || null,
    payerType: PAYER_TYPES.DRIVER,
    paymentDate: new Date(),
    paymentAmount,
    paymentMethod,
    paymentStatus: PAYMENT_STATUSES.PENDING,
    transactionReference: transactionReference || null,
    handledBy: null,
    proofUrl: proofUrl || null,
    notes: notes || `Tài xế nộp tiền COD/cước theo chuyến ${tripId || ""}`,
  };

  const payment = await paymentRepository.create(paymentData);

  await paymentNotificationService.notifyDriverRemittanceCreated({
    payment,
    actor: driverUser,
  });

  return payment;
};

/**
 * Verifies (approves or rejects) a `PENDING` payment and atomically applies all corresponding wallet, invoice, or COD remittance effects.
 *
 * @param {string} paymentId - ID of the pending payment to verify.
 * @param {Object} payload - Verification decision payload.
 * @param {string} payload.status - Target verification outcome (`PAYMENT_STATUSES.COMPLETED` or `PAYMENT_STATUSES.FAILED`).
 * @param {string} [payload.notes=""] - Optional verification or rejection notes appended to the payment.
 * @param {Object} verifierUser - Authenticated staff user verifying the payment (`userId`, `role`).
 *
 * @returns {Promise<Object>} Updated payment document (`COMPLETED` or `FAILED`).
 *
 * @description
 * Business Logic:
 * - Validates payment existence and requires current `paymentStatus` to be `PENDING`.
 * - Rejection path (`FAILED`): marks payment `FAILED` with a `PENDING` precondition (`409` on race); if `invoiceAmountReserved` was true, wraps payment update and `invoiceService.releasePendingPayment` in a MongoDB transaction.
 * - Approval path (`COMPLETED`): runs a MongoDB transaction updating payment to `COMPLETED` (`invoiceAmountReserved: false`) and branches by payment type:
 *   1. `WALLET_TOP_UP`: credits `customer.walletBalance` and records a `TOP_UP`/`CREDIT` wallet transaction.
 *   2. Non-`DRIVER` regular payment: delegates invoice/order/customer/wallet updates to `syncCompletedPaymentEffects` (releasing reservation if reserved).
 *   3. `DRIVER` remittance or payments with `codOrders`: validates each order is `DELIVERED`, not `codSettled`, and cumulative `collectedAfter <= codAmount` and `remittedAfter <= collectedAfter`, then bulk-updates orders with optimistic COD-amount guards (`409` on conflict).
 *
 * Side Effects:
 * - Updates the `payment` document and (depending on path) releases invoice reservation, updates invoice/order/customer/wallet balances, records `walletTransaction`, or bulk-updates order COD remittance fields inside a MongoDB transaction.
 * - After commit, sends top-up, invoice-payment-state, payment-verified, or payment-rejected notifications.
 *
 * @throws {ApiError} 400 - Payment is not `PENDING` (or insufficient wallet balance during sync).
 * @throws {ApiError} 404 - Payment, customer, invoice, or COD order not found.
 * @throws {ApiError} 409 - Payment was already verified concurrently, invoice reservation release failed, order not delivered, or order COD amounts/settlement state changed concurrently.
 */
const verify = async (paymentId, payload, verifierUser) => {
  const { status, notes = "" } = payload;

  const payment = await paymentRepository.findById(paymentId);
  if (!payment) {
    throw new ApiError(404, PAYMENT_MESSAGES.NOT_FOUND);
  }
  if (payment.paymentStatus !== PAYMENT_STATUSES.PENDING) {
    throw new ApiError(400, PAYMENT_MESSAGES.ALREADY_VERIFIED);
  }

  if (status === PAYMENT_STATUSES.FAILED) {
    if (payment.invoiceAmountReserved) {
      const session = await mongoose.startSession();
      session.startTransaction();

      try {
        const updatedPayment = await paymentRepository.updateById(
          paymentId,
          {
            paymentStatus: PAYMENT_STATUSES.FAILED,
            invoiceAmountReserved: false,
            handledBy: verifierUser.userId,
            notes: payment.notes
              ? `${payment.notes} | Từ chối: ${notes}`
              : `Từ chối: ${notes}`,
          },
          session,
          {
            paymentStatus: PAYMENT_STATUSES.PENDING,
            invoiceAmountReserved: true,
          },
        );
        if (!updatedPayment) {
          throw new ApiError(409, PAYMENT_MESSAGES.ALREADY_VERIFIED);
        }

        const invoiceId = payment.invoiceId?._id || payment.invoiceId;
        const releasedInvoice = await invoiceService.releasePendingPayment(
          invoiceId,
          payment.paymentAmount,
          session,
        );
        if (!releasedInvoice) {
          throw new ApiError(409, PAYMENT_MESSAGES.ALREADY_VERIFIED);
        }

        await session.commitTransaction();

        if (payment.purpose === PAYMENT_PURPOSES.WALLET_TOP_UP) {
          await walletNotificationService.notifyTopUpRejected({
            payment: updatedPayment,
            customer: payment.customerId || null,
            notes,
          });
        } else {
          await paymentNotificationService.notifyPaymentRejected({
            payment: updatedPayment,
            notes,
          });
        }

        return updatedPayment;
      } catch (error) {
        await session.abortTransaction();
        throw error;
      } finally {
        session.endSession();
      }
    }

    const updatedPayment = await paymentRepository.updateById(
      paymentId,
      {
        paymentStatus: PAYMENT_STATUSES.FAILED,
        handledBy: verifierUser.userId,
        notes: payment.notes
          ? `${payment.notes} | Từ chối: ${notes}`
          : `Từ chối: ${notes}`,
      },
      null,
      { paymentStatus: PAYMENT_STATUSES.PENDING },
    );
    if (!updatedPayment) {
      throw new ApiError(409, PAYMENT_MESSAGES.ALREADY_VERIFIED);
    }

    if (payment.purpose === PAYMENT_PURPOSES.WALLET_TOP_UP) {
      await walletNotificationService.notifyTopUpRejected({
        payment: updatedPayment,
        customer: payment.customerId || null,
        notes,
      });
    } else {
      await paymentNotificationService.notifyPaymentRejected({
        payment: updatedPayment,
        notes,
      });
    }

    return updatedPayment;
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  let walletTopUpVerification = null;

  try {
    const updatedPayment = await paymentRepository.updateById(
      paymentId,
      {
        paymentStatus: PAYMENT_STATUSES.COMPLETED,
        invoiceAmountReserved: false,
        handledBy: verifierUser.userId,
        notes: notes
          ? `${payment.notes || ""} | Duyệt: ${notes}`
          : payment.notes,
      },
      session,
      { paymentStatus: PAYMENT_STATUSES.PENDING },
    );
    if (!updatedPayment) {
      throw new ApiError(409, PAYMENT_MESSAGES.ALREADY_VERIFIED);
    }

    if (payment.purpose === PAYMENT_PURPOSES.WALLET_TOP_UP) {
      const customerId = payment.customerId?._id || payment.customerId;
      const customer = await customerService.getById(customerId, session);
      const balanceBefore = Number(customer.walletBalance || 0);
      const balanceAfter = balanceBefore + Number(payment.paymentAmount);

      await customerService.updateById(
        customerId,
        { $inc: { walletBalance: payment.paymentAmount } },
        session,
      );

      const walletTransaction =
        await walletTransactionService.recordTransaction(
          {
            customerId,
            type: WALLET_TRANSACTION_TYPES.TOP_UP,
            direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
            amount: payment.paymentAmount,
            balanceBefore,
            balanceAfter,
            paymentId: payment._id,
            handledBy: verifierUser.userId,
            status: WALLET_TRANSACTION_STATUSES.SUCCESS,
            notes: `Nạp tiền ví theo giao dịch ${payment.paymentCode}`,
          },
          session,
        );

      walletTopUpVerification = {
        customer,
        walletTransaction,
        balanceBefore,
        balanceAfter,
      };
    } else if (payment.payerType !== PAYER_TYPES.DRIVER) {
      await syncCompletedPaymentEffects({
        invoiceId: payment.invoiceId?._id || payment.invoiceId,
        orderId: payment.orderId?._id || payment.orderId,
        paymentAmount: payment.paymentAmount,
        paymentMethod: payment.paymentMethod,
        payerType: payment.payerType,
        customerId: payment.customerId?._id || payment.customerId || null,
        paymentId: payment._id,
        session,
        actor: verifierUser,
        releaseInvoiceReservation: Boolean(payment.invoiceAmountReserved),
      });
    }

    if (
      payment.payerType === PAYER_TYPES.DRIVER ||
      (payment.codOrders && payment.codOrders.length > 0)
    ) {
      const orderIdsToUpdate = (payment.codOrders || [])
        .map((item) => (item.orderId?._id || item.orderId)?.toString())
        .filter(Boolean);

      if (payment.orderId) {
        const singleOid = (payment.orderId?._id || payment.orderId)?.toString();
        if (singleOid && !orderIdsToUpdate.includes(singleOid)) {
          orderIdsToUpdate.push(singleOid);
        }
      }

      if (orderIdsToUpdate.length > 0) {
        const orders = await orderService.getOrdersForRemittance(
          orderIdsToUpdate,
          session,
        );
        const orderMap = new Map(orders.map((o) => [o._id.toString(), o]));
        const bulkOps = [];

        for (const codOrder of payment.codOrders || []) {
          const oid = (codOrder.orderId?._id || codOrder.orderId)?.toString();
          const order = orderMap.get(oid);
          if (!order) {
            throw new ApiError(404, ORDER_MESSAGES.NOT_FOUND);
          }

          if (order.status !== ORDER_STATUSES.DELIVERED) {
            throw new ApiError(409, PAYMENT_MESSAGES.ORDER_NOT_DELIVERED);
          }

          const codAmount = Number(order.codAmount || 0);
          const collectedBefore = Number(order.codCollectedAmount || 0);
          const remittedBefore = Number(order.codRemittedAmount || 0);
          const collectedAfter =
            collectedBefore + Number(codOrder.collectedAmount || 0);
          const remittedAfter =
            remittedBefore + Number(codOrder.remittedAmount || 0);

          if (collectedAfter > codAmount || remittedAfter > collectedAfter) {
            throw new ApiError(409, PAYMENT_MESSAGES.COD_AMOUNT_CHANGED);
          }

          const isCodCollected = collectedAfter >= codAmount;
          const updateSet = {
            codCollectedAmount: collectedAfter,
            codRemittedAmount: remittedAfter,
            codCollected: isCodCollected,
          };

          bulkOps.push({
            updateOne: {
              filter: {
                _id: order._id,
                codSettled: { $ne: true },
                codCollectedAmount:
                  order.codCollectedAmount == null
                    ? { $in: [null, 0] }
                    : collectedBefore,
                codRemittedAmount:
                  order.codRemittedAmount == null
                    ? { $in: [null, 0] }
                    : remittedBefore,
              },
              update: { $set: updateSet },
            },
          });
        }

        if (bulkOps.length > 0) {
          const result = await orderService.bulkUpdateOrders(bulkOps, session);
          if (result.matchedCount !== bulkOps.length) {
            throw new ApiError(409, PAYMENT_MESSAGES.COD_AMOUNT_CHANGED);
          }
        }
      }
    }

    await session.commitTransaction();

    if (walletTopUpVerification) {
      await walletNotificationService.notifyTopUpCompleted({
        payment: updatedPayment,
        customer: walletTopUpVerification.customer,
        walletTransaction: walletTopUpVerification.walletTransaction,
        balanceBefore: walletTopUpVerification.balanceBefore,
        balanceAfter: walletTopUpVerification.balanceAfter,
      });
    } else if (payment.purpose !== PAYMENT_PURPOSES.WALLET_TOP_UP) {
      const invoiceNotified = await notifyInvoicePaymentState({
        invoiceId: payment.invoiceId?._id || payment.invoiceId,
        actor: verifierUser,
        paymentId: payment._id,
      });

      if (!invoiceNotified) {
        await paymentNotificationService.notifyPaymentVerified({
          payment: updatedPayment,
          notes,
        });
      }
    }

    return updatedPayment;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

/**
 * Refunds all or part of a `COMPLETED` or `PARTIALLY_REFUNDED` payment and reverses its invoice, order, spending, and wallet impacts atomically.
 *
 * @param {string} paymentId - ID of the payment to refund.
 * @param {Object} payload - Refund details.
 * @param {string} [payload.reason] - Reason for the refund recorded in `refundDetails`, `refundHistory`, wallet notes, and notifications.
 * @param {number} [payload.refundAmount] - Amount to refund (defaults to the full remaining refundable amount).
 * @param {Object} actor - Authenticated staff user executing the refund (`userId`).
 *
 * @returns {Promise<Object>} Updated payment document (`REFUNDED` or `PARTIALLY_REFUNDED`).
 *
 * @description
 * Business Logic:
 * - Verifies the payment exists and, inside a MongoDB transaction, requires `paymentStatus` to be `COMPLETED` or `PARTIALLY_REFUNDED` and `0 < effectiveRefundAmount <= paymentAmount - refundedAmount`.
 * - Updates payment status (`REFUNDED` if fully refunded, else `PARTIALLY_REFUNDED`), sets `refundDetails`, increments `refundedAmount`, and appends `refundHistory` with optimistic concurrency conditions (`409` on race).
 * - If linked to an invoice, reduces `invoice.paidAmount`, increases `remainingAmount`, reverts invoice status to `ISSUED`/`PARTIALLY_PAID`, and re-allocates or reverts linked order(s)' shipping-fee payment state; if linked directly to a customer order without an invoice, decrements `shippingFeePaidAmount` and sets `paymentStatus: PENDING`.
 * - For `WALLET_TOP_UP` (or unlinked customer top-up), atomically debits `customer.walletBalance` (`400` if insufficient) and logs a `REFUND`/`DEBIT` wallet transaction.
 * - For non-top-up payments, reverses `customer.totalSpent` only when the linked order is `DELIVERED` (or unlinked legacy payment); if paid via `WALLET_BALANCE`, also credits `customer.walletBalance` and logs a `REFUND`/`CREDIT` wallet transaction (`409` on concurrent customer state change).
 *
 * Side Effects:
 * - Runs a MongoDB transaction updating the `payment`, linked `invoice` and `order`(s), `customer` (`walletBalance`/`totalSpent`), and inserting a `REFUND` `walletTransaction` when wallet funds move.
 * - After commit, sends either `walletNotificationService.notifyTopUpRefunded` or `paymentNotificationService.notifyRefundCompleted`.
 *
 * @throws {ApiError} 400 - Payment status is not refundable, `refundAmount` is non-positive or exceeds remaining refundable balance, or customer has insufficient wallet balance to reverse a top-up.
 * @throws {ApiError} 404 - Payment, invoice, order, or customer not found.
 * @throws {ApiError} 409 - Refund state, customer financial state, or order state changed concurrently, or top-up payment lacks `customerId`.
 */
const refund = async (paymentId, payload, actor) => {
  const { reason, refundAmount } = payload;

  let walletTopUpRefundContext = null;

  const existingPayment = await paymentRepository.findById(paymentId);
  if (!existingPayment) {
    throw new ApiError(404, PAYMENT_MESSAGES.NOT_FOUND);
  }

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const payment = await paymentRepository.findById(paymentId, session);
    if (
      ![
        PAYMENT_STATUSES.COMPLETED,
        PAYMENT_STATUSES.PARTIALLY_REFUNDED,
      ].includes(payment.paymentStatus)
    ) {
      throw new ApiError(
        400,
        PAYMENT_MESSAGES.CANNOT_REFUND_STATUS(payment.paymentStatus),
      );
    }

    const previousRefundedAmount = Number(payment.refundedAmount || 0);
    const remainingRefundableAmount = Math.max(
      0,
      Number(payment.paymentAmount) - previousRefundedAmount,
    );
    const effectiveRefundAmount =
      refundAmount === undefined
        ? remainingRefundableAmount
        : Number(refundAmount);
    if (!Number.isFinite(effectiveRefundAmount) || effectiveRefundAmount <= 0) {
      throw new ApiError(400, PAYMENT_MESSAGES.REFUND_EXCEEDS_REMAINING);
    }
    if (effectiveRefundAmount > remainingRefundableAmount) {
      throw new ApiError(400, PAYMENT_MESSAGES.REFUND_EXCEEDS_REMAINING);
    }

    const refundedAmount = previousRefundedAmount + effectiveRefundAmount;
    const nextPaymentStatus =
      refundedAmount >= Number(payment.paymentAmount)
        ? PAYMENT_STATUSES.REFUNDED
        : PAYMENT_STATUSES.PARTIALLY_REFUNDED;
    const refundedAt = new Date();
    const refundEntry = {
      amount: effectiveRefundAmount,
      reason,
      refundedAt,
      refundedBy: actor.userId,
    };
    const refundConditions = {
      paymentStatus: {
        $in: [PAYMENT_STATUSES.COMPLETED, PAYMENT_STATUSES.PARTIALLY_REFUNDED],
      },
      ...(previousRefundedAmount === 0
        ? {
            $or: [
              { refundedAmount: 0 },
              { refundedAmount: { $exists: false } },
            ],
          }
        : { refundedAmount: previousRefundedAmount }),
    };

    const updatedPayment = await paymentRepository.updateById(
      paymentId,
      {
        $set: {
          paymentStatus: nextPaymentStatus,
          refundDetails: {
            amount: effectiveRefundAmount,
            refundReason: reason,
            refundedAt,
            refundedBy: actor.userId,
          },
        },
        $inc: { refundedAmount: effectiveRefundAmount },
        $push: { refundHistory: refundEntry },
      },
      session,
      refundConditions,
    );
    if (!updatedPayment) {
      throw new ApiError(409, PAYMENT_MESSAGES.REFUND_STATE_CHANGED);
    }

    const invoiceId = payment.invoiceId?._id || payment.invoiceId;
    if (invoiceId) {
      const invoice = await invoiceService.getById(invoiceId);
      if (invoice) {
        const newPaidAmount = Math.max(
          0,
          (invoice.paidAmount || 0) - effectiveRefundAmount,
        );
        const newRemainingAmount = Math.min(
          invoice.totalAmount,
          invoice.totalAmount - newPaidAmount,
        );
        const newStatus =
          newPaidAmount === 0
            ? INVOICE_STATUSES.ISSUED
            : INVOICE_STATUSES.PARTIALLY_PAID;

        await invoiceService.updatePaymentProgress(
          invoiceId,
          {
            paidAmount: newPaidAmount,
            remainingAmount: newRemainingAmount,
            status: newStatus,
          },
          session,
        );

        const targetOrderIds = invoiceService.getInvoiceOrderIds(invoice);
        if (targetOrderIds.length > 1) {
          await orderService.applyInvoicePayment({
            orderIds: targetOrderIds,
            paidAmount: newPaidAmount,
            paymentTime: new Date(),
            session,
          });
        } else if (targetOrderIds.length === 1) {
          const targetOrderId = targetOrderIds[0];
          const order = await orderService.getById(targetOrderId);
          const shippingFee = Number(order.shippingFee || 0);
          const shippingFeePaidAmount = Math.min(
            shippingFee,
            Math.max(0, newPaidAmount),
          );

          await orderService.updateById({
            orderId: targetOrderId,
            updateData: {
              paymentStatus: PAYMENT_STATUSES.PENDING,
              shippingFeePaidAmount,
              shippingFeePaid: shippingFeePaidAmount >= shippingFee,
            },
            session,
          });
        }
      }
    }

    if (
      !invoiceId &&
      payment.orderId &&
      payment.payerType === PAYER_TYPES.CUSTOMER
    ) {
      const orderId = payment.orderId?._id || payment.orderId;
      const order = await orderService.getById(orderId);
      const shippingFee = Number(order.shippingFee || 0);
      const previousShippingFeePaidAmount = Number(
        order.shippingFeePaidAmount ??
          (order.shippingFeePaid ? shippingFee : 0),
      );
      const shippingFeePaidAmount = Math.max(
        0,
        previousShippingFeePaidAmount - effectiveRefundAmount,
      );

      await orderService.updateById({
        orderId,
        updateData: {
          paymentStatus: PAYMENT_STATUSES.PENDING,
          shippingFeePaidAmount,
          shippingFeePaid: shippingFeePaidAmount >= shippingFee,
        },
        session,
      });
    }

    const customerId = payment.customerId?._id || payment.customerId;
    const isWalletTopUp =
      payment.purpose === PAYMENT_PURPOSES.WALLET_TOP_UP ||
      (!payment.invoiceId &&
        !payment.orderId &&
        customerId &&
        payment.payerType === PAYER_TYPES.CUSTOMER);
    if (isWalletTopUp && !customerId) {
      throw new ApiError(409, PAYMENT_MESSAGES.CUSTOMER_REQUIRED_FOR_WALLET);
    }
    if (customerId && isWalletTopUp) {
      const customer = await customerService.getById(customerId, session);
      const balanceBefore = Number(customer.walletBalance || 0);
      const debitedCustomer = await customerService.debitWallet(
        customerId,
        effectiveRefundAmount,
        session,
      );
      if (!debitedCustomer) {
        throw new ApiError(400, PAYMENT_MESSAGES.INSUFFICIENT_WALLET_BALANCE);
      }
      const balanceAfter = Number(debitedCustomer.walletBalance || 0);

      const walletTransaction =
        await walletTransactionService.recordTransaction(
          {
            transactionCode: generateCode("WTRX"),
            customerId,
            type: WALLET_TRANSACTION_TYPES.REFUND,
            direction: WALLET_TRANSACTION_DIRECTIONS.DEBIT,
            amount: effectiveRefundAmount,
            balanceBefore,
            balanceAfter,
            paymentId,
            status: WALLET_TRANSACTION_STATUSES.SUCCESS,
            notes:
              `Thu hồi tiền nạp ví ${payment.paymentCode}: ${reason || ""}`.trim(),
          },
          session,
        );

      walletTopUpRefundContext = {
        customer,
        walletTransaction,
        balanceBefore,
        balanceAfter,
      };
    } else if (customerId && !isWalletTopUp) {
      const customer = await customerService.getById(customerId, session);

      // Spending totals are recognized at delivery, so only reverse them when
      // the refunded payment belongs to a delivered order (or to a legacy
      // payment that is not linked to an order).
      let paymentOrder = null;
      if (payment.orderId) {
        paymentOrder = await orderService.getById(
          payment.orderId?._id || payment.orderId,
          true,
          null,
          session,
        );
      }
      const shouldReverseSpending =
        !paymentOrder || paymentOrder.status === ORDER_STATUSES.DELIVERED;

      let spentToReverse = 0;
      if (shouldReverseSpending) {
        const currentSpent = Math.max(0, Number(customer.totalSpent || 0));
        spentToReverse = Math.min(currentSpent, effectiveRefundAmount);
      }

      const customerUpdate = {
        $inc: {},
      };
      if (spentToReverse > 0) {
        customerUpdate.$inc.totalSpent = -spentToReverse;
      }

      const occConditions = {};
      if (spentToReverse > 0) {
        occConditions.totalSpent = { $gte: spentToReverse };
      }

      if (payment.paymentMethod === PAYMENT_METHODS.WALLET_BALANCE) {
        const balanceBefore = Number(customer.walletBalance || 0);
        const balanceAfter = balanceBefore + effectiveRefundAmount;
        customerUpdate.$inc.walletBalance = effectiveRefundAmount;

        const updatedCustomer = await customerService.updateById(
          customerId,
          customerUpdate,
          session,
          occConditions,
        );
        if (!updatedCustomer) {
          throw new ApiError(409, PAYMENT_MESSAGES.REFUND_STATE_CHANGED);
        }

        await walletTransactionService.recordTransaction(
          {
            transactionCode: generateCode("WTRX"),
            customerId,
            type: WALLET_TRANSACTION_TYPES.REFUND,
            direction: WALLET_TRANSACTION_DIRECTIONS.CREDIT,
            amount: effectiveRefundAmount,
            balanceBefore,
            balanceAfter,
            paymentId,
            orderId: payment.orderId?._id || payment.orderId || null,
            status: WALLET_TRANSACTION_STATUSES.SUCCESS,
            notes:
              `Hoàn tiền thanh toán mã ${payment.paymentCode}: ${reason || ""}`.trim(),
          },
          session,
        );
      } else if (Object.keys(customerUpdate.$inc).length > 0) {
        const updatedCustomer = await customerService.updateById(
          customerId,
          customerUpdate,
          session,
          occConditions,
        );
        if (!updatedCustomer) {
          throw new ApiError(409, PAYMENT_MESSAGES.REFUND_STATE_CHANGED);
        }
      }
    }

    await session.commitTransaction();

    if (walletTopUpRefundContext) {
      await walletNotificationService.notifyTopUpRefunded({
        payment: updatedPayment,
        customer: walletTopUpRefundContext.customer,
        walletTransaction: walletTopUpRefundContext.walletTransaction,
        amount: effectiveRefundAmount,
        balanceBefore: walletTopUpRefundContext.balanceBefore,
        balanceAfter: walletTopUpRefundContext.balanceAfter,
        notes: reason || "",
      });
    } else if (payment.purpose !== PAYMENT_PURPOSES.WALLET_TOP_UP) {
      await paymentNotificationService.notifyRefundCompleted({
        payment: updatedPayment,
        refundAmount: effectiveRefundAmount,
        notes: reason || "",
      });
    }

    return updatedPayment;
  } catch (error) {
    await session.abortTransaction();
    throw error;
  } finally {
    session.endSession();
  }
};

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

  const queryFilter = filter;

  const [payments, total] = await Promise.all([
    paymentRepository.findAll({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    paymentRepository.countAll({ filter: queryFilter }),
  ]);

  return {
    data: payments,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getById = async (id, actor = null) => {
  const payment = await paymentRepository.findById(id);
  if (!payment) {
    throw new ApiError(404, PAYMENT_MESSAGES.NOT_FOUND);
  }

  if (actor?.role === ROLES.CUSTOMER) {
    const paymentCustomerId = (
      payment.customerId?._id || payment.customerId
    )?.toString();

    if (
      !actor.customerId ||
      paymentCustomerId !== actor.customerId.toString()
    ) {
      throw new ApiError(403, PAYMENT_MESSAGES.ACCESS_DENIED);
    }
  }

  if (actor?.role === ROLES.DRIVER) {
    const paymentDriverId = (
      payment.driverId?._id || payment.driverId
    )?.toString();
    if (!actor.driverId || paymentDriverId !== actor.driverId.toString()) {
      throw new ApiError(403, PAYMENT_MESSAGES.ACCESS_DENIED);
    }
  }

  return payment;
};

const getByCode = async (paymentCode, actor = null) => {
  const payment = await paymentRepository.findByCode(paymentCode);
  if (!payment) {
    throw new ApiError(404, PAYMENT_MESSAGES.NOT_FOUND);
  }

  if (actor?.role === ROLES.CUSTOMER) {
    const paymentCustomerId = (
      payment.customerId?._id || payment.customerId
    )?.toString();

    if (
      !actor.customerId ||
      paymentCustomerId !== actor.customerId.toString()
    ) {
      throw new ApiError(403, PAYMENT_MESSAGES.ACCESS_DENIED);
    }
  }

  if (actor?.role === ROLES.DRIVER) {
    const paymentDriverId = (
      payment.driverId?._id || payment.driverId
    )?.toString();
    if (!actor.driverId || paymentDriverId !== actor.driverId.toString()) {
      throw new ApiError(403, PAYMENT_MESSAGES.ACCESS_DENIED);
    }
  }

  return payment;
};

const getStats = async (filter = {}) => {
  return paymentRepository.getStats(filter);
};

export default {
  create,
  createWalletTopUp,
  createDriverRemittance,
  verify,
  refund,
  getAll,
  getById,
  getByCode,
  getStats,
};
