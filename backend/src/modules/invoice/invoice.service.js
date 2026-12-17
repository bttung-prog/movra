import logger from "../../configs/logger.js";

import { INVOICE_STATUSES } from "../../constants/invoice/invoiceStatuses.js";
import { PAYMENT_TERMS } from "../../constants/payment/paymentTerms.js";
import { ROLES } from "../../constants/user/roles.js";
import { DEFAULT_VAT_RATE } from "../../constants/pricing/vat.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { INVOICE_MESSAGES, ORDER_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import { generateCode } from "../../utils/generateCode.js";

import orderService from "../order/order.service.js";
import customerService from "../customer/customer.service.js";
import notificationService from "../notification/notification.service.js";

import invoiceRepository from "./invoice.repository.js";
import invoiceNotificationService from "./invoiceNotification.service.js";

const calculateDueDate = (paymentTerms) => {
  const date = new Date();
  switch (paymentTerms) {
    case PAYMENT_TERMS.NET_15:
      date.setDate(date.getDate() + 15);
      break;
    case PAYMENT_TERMS.NET_30:
      date.setDate(date.getDate() + 30);
      break;
    case PAYMENT_TERMS.IMMEDIATE:
    default:
      date.setDate(date.getDate() + 3);
      break;
  }
  return date;
};

const validateInvoiceItems = (items) => {
  return items.map((item) => {
    const amount = item.quantity * item.unitPrice;
    if (!Number.isSafeInteger(amount) || item.amount !== amount) {
      throw new ApiError(400, INVOICE_MESSAGES.ITEM_AMOUNT_MISMATCH);
    }
    return { ...item, amount };
  });
};

const sumInvoiceItems = (items) => {
  const subTotal = items.reduce((total, item) => total + item.amount, 0);
  if (!Number.isSafeInteger(subTotal)) {
    throw new ApiError(400, INVOICE_MESSAGES.AMOUNT_OUT_OF_RANGE);
  }
  return subTotal;
};

const getInvoiceOrderIds = (invoice) => {
  const orderIds = [];
  const seen = new Set();

  const addOrderId = (value) => {
    const id = value?._id || value;
    if (!id) return;

    const key = String(id);
    if (seen.has(key)) return;

    seen.add(key);
    orderIds.push(id);
  };

  for (const id of invoice?.orderIds || []) {
    addOrderId(id);
  }

  return orderIds;
};

/**
 * Creates a new draft invoice from a single order, a list of orders, a customer billing period, or manual line items.
 *
 * @param {Object} payload - Invoice creation payload.
 * @param {string} [payload.orderId] - Single order ID to bill.
 * @param {Array<string>} [payload.orderIds] - Explicit list of order IDs to consolidate into one invoice.
 * @param {{ fromDate: string|Date, toDate: string|Date }} [payload.billingPeriod] - Date range used to auto-select billable orders for `customerId`.
 * @param {string} [payload.customerId] - Customer ID (required for `billingPeriod` or manual invoices; inferred from orders otherwise).
 * @param {number} [payload.subTotal] - Optional subtotal (must match sum of `items` when items exist).
 * @param {number} [payload.tax] - Optional explicit tax amount (defaults to `Math.round(subTotal * vatRate / 100)`).
 * @param {number} [payload.vatRate=DEFAULT_VAT_RATE] - VAT percentage rate.
 * @param {number} [payload.discount=0] - Discount amount deducted from `subTotal + tax`.
 * @param {string|Date} [payload.dueDate] - Optional due date (defaults to date calculated from `paymentTerms`).
 * @param {string} [payload.paymentTerms=PAYMENT_TERMS.IMMEDIATE] - Payment terms (`IMMEDIATE`, `NET_15`, `NET_30`).
 * @param {Array<{ description: string, quantity: number, unitPrice: number, amount: number }>} [payload.items] - Optional explicit line items (auto-generated from target orders' shipping fees if omitted).
 * @param {string} [payload.notes=""] - Optional invoice notes.
 * @param {string|null} [payload.issuedBy=null] - User ID of the issuer.
 * @param {Object|null} [session=null] - Optional MongoDB session for running inside a caller-managed transaction.
 * @param {Object|null} [actor=null] - Optional authenticated actor used for order access validation.
 *
 * @returns {Promise<Object>} Newly created invoice document in `DRAFT` status.
 *
 * @description
 * Business Logic:
 * - Resolves target orders via one of three modes: `orderId`, `orderIds` (all IDs must exist), or `billingPeriod` (excludes orders already linked to active invoices).
 * - Validates every target order is not deleted, not `CANCELLED`, does not have `shippingFeePaid`, and belongs to the same customer.
 * - Ensures none of the target orders already belong to an active invoice, and auto-builds shipping-fee line items when `items` is empty.
 * - Validates customer existence and copies company billing metadata (`companyName`, `taxCode`, `companyAddress`).
 * - Validates item math (`quantity * unitPrice === amount`), reconciles `subTotal`, calculates VAT `tax`, verifies `discount <= subTotal + tax`, and checks safe-integer bounds for `totalAmount`.
 * - Generates a unique `INV` code and initializes `paidAmount: 0`, `remainingAmount: totalAmount`, and `status: DRAFT`.
 * - Maps MongoDB duplicate-key errors (`code === 11000`) on `orderIds`/`orderId` to a `409` conflict.
 *
 * Side Effects:
 * - Inserts a new `DRAFT` invoice document in the database (within `session` if provided).
 *
 * @throws {ApiError} 400 - Missing/invalid orders or customer, no eligible orders in billing period, order deleted/cancelled/already paid, customer mismatch, active invoice already exists, invalid item/subtotal/discount math, or total out of safe integer range.
 * @throws {ApiError} 403 - Actor lacks access to the specified `orderId`.
 * @throws {ApiError} 404 - Single `orderId` or resolved customer not found.
 * @throws {ApiError} 409 - Concurrent invoice creation violated the unique index on `orderIds`/`orderId`.
 */
const create = async (payload, session = null, actor = null) => {
  const {
    orderId,
    orderIds: inputOrderIds,
    billingPeriod,
    customerId,
    subTotal: inputSubTotal,
    tax: inputTax,
    vatRate: inputVatRate,
    discount = 0,
    dueDate: inputDueDate,
    paymentTerms = PAYMENT_TERMS.IMMEDIATE,
    items: inputItems,
    notes = "",
    issuedBy = null,
  } = payload;

  let finalCustomerId = customerId;
  let finalItems = inputItems || [];
  let targetOrders = [];

  if (orderId) {
    targetOrders = [await orderService.getById(orderId, true, actor)];
  } else if (inputOrderIds?.length > 0) {
    targetOrders = await orderService.getByIds(inputOrderIds);
    if (targetOrders.length !== new Set(inputOrderIds.map(String)).size) {
      throw new ApiError(400, ORDER_MESSAGES.ORDERS_NOT_FOUND);
    }
  } else if (billingPeriod) {
    if (!customerId) {
      throw new ApiError(400, INVOICE_MESSAGES.CUSTOMER_REQUIRED);
    }

    const activeOrderIds = await getActiveOrderIdsByCustomer(customerId);
    targetOrders = await orderService.getBillableOrdersForInvoice({
      customerId,
      fromDate: billingPeriod.fromDate,
      toDate: billingPeriod.toDate,
      excludeOrderIds: activeOrderIds,
    });

    if (targetOrders.length === 0) {
      throw new ApiError(400, INVOICE_MESSAGES.NO_ELIGIBLE_ORDERS);
    }
  }

  const finalOrderIds = [];
  const seenOrderIds = new Set();

  for (const order of targetOrders) {
    if (order.deletedAt) {
      throw new ApiError(400, ORDER_MESSAGES.ALREADY_DELETED);
    }

    if (order.status === ORDER_STATUSES.CANCELLED) {
      throw new ApiError(400, ORDER_MESSAGES.CANCELLED_ORDER_CANNOT_BE_BILLED);
    }

    if (order.shippingFeePaid) {
      throw new ApiError(400, ORDER_MESSAGES.SHIPPING_FEE_ALREADY_PAID);
    }

    const orderCustomerId = order.customerId?._id || order.customerId;
    if (!finalCustomerId) {
      finalCustomerId = orderCustomerId;
    }
    if (
      finalCustomerId &&
      orderCustomerId &&
      finalCustomerId.toString() !== orderCustomerId.toString()
    ) {
      throw new ApiError(400, INVOICE_MESSAGES.CUSTOMER_ORDER_MISMATCH);
    }

    const key = String(order._id);
    if (!seenOrderIds.has(key)) {
      seenOrderIds.add(key);
      finalOrderIds.push(order._id);
    }
  }

  if (finalOrderIds.length > 0) {
    const existingInvoice =
      await invoiceRepository.findActiveByOrderIds(finalOrderIds);
    if (existingInvoice) {
      throw new ApiError(400, INVOICE_MESSAGES.ALREADY_EXISTS);
    }

    if (finalItems.length === 0) {
      finalItems = targetOrders.map((order) => {
        const shippingFee = Number(order.shippingFee || 0);
        return {
          description: `Cước vận chuyển cho đơn hàng ${order.orderCode}`,
          quantity: 1,
          unitPrice: shippingFee,
          amount: shippingFee,
        };
      });
    }
  }

  if (!finalCustomerId) {
    throw new ApiError(400, INVOICE_MESSAGES.CUSTOMER_REQUIRED);
  }

  const customer = await customerService.getById(finalCustomerId);

  let finalSubTotal = inputSubTotal;
  if (finalItems.length > 0) {
    finalItems = validateInvoiceItems(finalItems);
    const itemsSubTotal = sumInvoiceItems(finalItems);
    if (
      inputSubTotal !== undefined &&
      inputSubTotal !== null &&
      inputSubTotal !== itemsSubTotal
    ) {
      throw new ApiError(400, INVOICE_MESSAGES.SUBTOTAL_ITEMS_MISMATCH);
    }
    finalSubTotal = itemsSubTotal;
  } else if (
    finalSubTotal === undefined ||
    finalSubTotal === null ||
    finalSubTotal < 0
  ) {
    finalSubTotal = 0;
  }

  const vatRate =
    inputVatRate === undefined ? DEFAULT_VAT_RATE : Number(inputVatRate);
  const tax =
    inputTax === undefined
      ? Math.round((finalSubTotal * vatRate) / 100)
      : inputTax;

  if (discount > finalSubTotal + tax) {
    throw new ApiError(400, INVOICE_MESSAGES.DISCOUNT_EXCEEDS_TOTAL);
  }

  const totalAmount = finalSubTotal + tax - discount;
  if (!Number.isSafeInteger(totalAmount)) {
    throw new ApiError(400, INVOICE_MESSAGES.AMOUNT_OUT_OF_RANGE);
  }
  const dueDate = inputDueDate || calculateDueDate(paymentTerms);
  const invoiceCode = generateCode("INV");

  const invoiceData = {
    invoiceCode,
    customerId: finalCustomerId,
    orderIds: finalOrderIds,
    billingPeriod: billingPeriod || undefined,
    companyName: customer.companyName || null,
    taxCode: customer.taxCode || null,
    companyAddress: customer.companyAddress || null,
    items: finalItems,
    subTotal: finalSubTotal,
    tax,
    vatRate,
    discount,
    totalAmount,
    paidAmount: 0,
    remainingAmount: totalAmount,
    status: INVOICE_STATUSES.DRAFT,
    paymentTerms,
    dueDate,
    issuedBy,
    notes,
  };

  try {
    return await invoiceRepository.create(invoiceData, session);
  } catch (error) {
    if (
      error.code === 11000 &&
      (error.keyPattern?.orderIds || error.keyPattern?.orderId)
    ) {
      throw new ApiError(409, INVOICE_MESSAGES.ALREADY_EXISTS);
    }
    throw error;
  }
};

const getAll = async ({
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  const queryFilter = filter;

  const [invoices, total] = await Promise.all([
    invoiceRepository.findAll({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    invoiceRepository.countAll({ filter: queryFilter }),
  ]);

  return {
    data: invoices,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getById = async (invoiceId, actor = null, session = null) => {
  const invoice = await invoiceRepository.findById(invoiceId, session);
  if (!invoice) {
    throw new ApiError(404, INVOICE_MESSAGES.NOT_FOUND);
  }

  if (actor?.role === ROLES.CUSTOMER) {
    const invoiceCustomerId =
      invoice.customerId?._id?.toString() || invoice.customerId?.toString();
    if (
      invoiceCustomerId &&
      actor.customerId &&
      invoiceCustomerId !== actor.customerId.toString()
    ) {
      throw new ApiError(403, INVOICE_MESSAGES.ACCESS_DENIED);
    }
  }

  return invoice;
};

const getByCode = async (invoiceCode, actor = null) => {
  const invoice = await invoiceRepository.findByCode(invoiceCode);
  if (!invoice) {
    throw new ApiError(404, INVOICE_MESSAGES.NOT_FOUND);
  }

  if (actor?.role === ROLES.CUSTOMER) {
    const invoiceCustomerId =
      invoice.customerId?._id?.toString() || invoice.customerId?.toString();
    if (
      invoiceCustomerId &&
      actor.customerId &&
      invoiceCustomerId !== actor.customerId.toString()
    ) {
      throw new ApiError(403, INVOICE_MESSAGES.ACCESS_DENIED);
    }
  }

  return invoice;
};

/**
 * Issues a draft invoice, transitioning it to `ISSUED` status and optionally notifying the customer.
 *
 * @param {string} invoiceId - ID of the invoice to issue.
 * @param {string|null} [issuedBy=null] - Optional user ID of the staff member issuing the invoice.
 * @param {Object|null} [session=null] - Optional MongoDB session; when provided, notification dispatch is deferred to the caller.
 *
 * @returns {Promise<Object>} Updated invoice document in `ISSUED` status.
 *
 * @description
 * Business Logic:
 * - Fetches the invoice and verifies its current status is `DRAFT`.
 * - Applies an optimistic-concurrency update matching `status: DRAFT` and `updatedAt`, setting `status: ISSUED`, `issueDate: new Date()`, and `issuedBy` (if provided).
 * - Dispatches the issued notification only when executed outside an external transaction (`!session`).
 *
 * Side Effects:
 * - Updates the invoice record in the database (`status`, `issueDate`, and optionally `issuedBy`).
 * - Sends an invoice-issued notification via `invoiceNotificationService.notifyInvoiceIssued` when `session` is null.
 *
 * @throws {ApiError} 400 - Invoice is not in `DRAFT` status.
 * @throws {ApiError} 404 - Invoice not found.
 * @throws {ApiError} 409 - Invoice state or `updatedAt` was concurrently modified.
 */
const issueInvoice = async (invoiceId, issuedBy = null, session = null) => {
  const invoice = await invoiceRepository.findById(invoiceId, session);
  if (!invoice) {
    throw new ApiError(404, INVOICE_MESSAGES.NOT_FOUND);
  }

  if (invoice.status !== INVOICE_STATUSES.DRAFT) {
    throw new ApiError(
      400,
      INVOICE_MESSAGES.CANNOT_UPDATE_STATUS(invoice.status),
    );
  }

  const updatedInvoice = await invoiceRepository.updateById(
    invoiceId,
    {
      status: INVOICE_STATUSES.ISSUED,
      issueDate: new Date(),
      ...(issuedBy ? { issuedBy } : {}),
    },
    session,
    { status: INVOICE_STATUSES.DRAFT, updatedAt: invoice.updatedAt },
  );

  if (!updatedInvoice) {
    throw new ApiError(409, INVOICE_MESSAGES.STATE_CHANGED);
  }

  if (!session) {
    await invoiceNotificationService.notifyInvoiceIssued({
      invoice: updatedInvoice,
    });
  }

  return updatedInvoice;
};

/**
 * Atomically reserves a pending payment amount against an invoice's remaining balance to prevent concurrent overpayment.
 *
 * @param {string} invoiceId - ID of the target invoice.
 * @param {number} amount - Payment amount to reserve into `pendingAmount`.
 * @param {Object|null} session - MongoDB session for the active payment transaction.
 *
 * @returns {Promise<Object|null>} Updated invoice document if the reservation succeeded, or `null` if status/balance preconditions were not satisfied.
 *
 * @description
 * Business Logic:
 * - Restricts reservation to invoices in `ISSUED`, `PARTIALLY_PAID`, or `OVERDUE` status.
 * - Uses an atomic MongoDB `$expr` guard ensuring `ifNull(pendingAmount, 0) + amount <= remainingAmount` before applying the increment.
 *
 * Side Effects:
 * - Atomically increments `pendingAmount` on the invoice document in the database within `session`.
 */
const reservePendingPayment = async (invoiceId, amount, session) => {
  const reservedInvoice = await invoiceRepository.updateById(
    invoiceId,
    { $inc: { pendingAmount: amount } },
    session,
    {
      status: {
        $in: [
          INVOICE_STATUSES.ISSUED,
          INVOICE_STATUSES.PARTIALLY_PAID,
          INVOICE_STATUSES.OVERDUE,
        ],
      },
      $expr: {
        $lte: [
          {
            $add: [{ $ifNull: ["$pendingAmount", 0] }, amount],
          },
          "$remainingAmount",
        ],
      },
    },
  );
  return reservedInvoice;
};

const releasePendingPayment = async (invoiceId, amount, session) => {
  return invoiceRepository.updateById(
    invoiceId,
    { $inc: { pendingAmount: -amount } },
    session,
    { pendingAmount: { $gte: amount } },
  );
};

/**
 * Updates a draft invoice's line items, tax/discount values, and recalculated totals with optimistic concurrency control.
 *
 * @param {string} invoiceId - ID of the draft invoice to update.
 * @param {Object} updateData - Fields to update (e.g., `items`, `subTotal`, `vatRate`, `tax`, `discount`, `dueDate`, `notes`).
 * @param {Object|null} [actor=null] - Authenticated actor (reserved for signature consistency).
 *
 * @returns {Promise<Object>} Updated invoice document.
 *
 * @description
 * Business Logic:
 * - Fetches the invoice and permits updates only when `status` is `DRAFT`.
 * - When `items` are supplied, validates each line item (`quantity * unitPrice === amount`) and safe-integer sum; rejects if `updateData.subTotal` conflicts with the items sum, or derives `finalSubTotal` from items when `subTotal` is omitted.
 * - Computes `tax` with precedence: explicit `updateData.tax`, else recalculated `Math.round(finalSubTotal * vatRate / 100)` when `vatRate` changes, else existing `invoice.tax`.
 * - Verifies `discount <= finalSubTotal + tax`, validates `totalAmount = finalSubTotal + tax - discount` is a safe integer, and recomputes `remainingAmount`.
 * - Guards the database write with `status: DRAFT` and matching `updatedAt` to prevent lost updates.
 *
 * Side Effects:
 * - Updates the invoice document in the database.
 *
 * @throws {ApiError} 400 - Invoice is not `DRAFT`, item amounts are invalid, `subTotal` mismatches items, `discount` exceeds `subTotal + tax`, or amounts are out of safe integer range.
 * @throws {ApiError} 404 - Invoice not found.
 * @throws {ApiError} 409 - Invoice state or `updatedAt` was concurrently modified.
 */
const updateById = async (invoiceId, updateData, actor = null) => {
  const invoice = await invoiceRepository.findById(invoiceId);
  if (!invoice) {
    throw new ApiError(404, INVOICE_MESSAGES.NOT_FOUND);
  }

  if (invoice.status !== INVOICE_STATUSES.DRAFT) {
    throw new ApiError(
      400,
      INVOICE_MESSAGES.CANNOT_UPDATE_STATUS(invoice.status),
    );
  }

  const subTotal =
    updateData.subTotal !== undefined ? updateData.subTotal : invoice.subTotal;
  const discount =
    updateData.discount !== undefined ? updateData.discount : invoice.discount;
  let items = updateData.items;
  let finalSubTotal = subTotal;

  if (items?.length > 0) {
    items = validateInvoiceItems(items);
    const itemsSubTotal = sumInvoiceItems(items);
    if (
      updateData.subTotal !== undefined &&
      updateData.subTotal !== itemsSubTotal
    ) {
      throw new ApiError(400, INVOICE_MESSAGES.SUBTOTAL_ITEMS_MISMATCH);
    }
    if (updateData.subTotal === undefined) {
      finalSubTotal = itemsSubTotal;
    }
  }

  const vatRate =
    updateData.vatRate !== undefined
      ? Number(updateData.vatRate)
      : Number(invoice.vatRate || 0);

  const tax =
    updateData.tax !== undefined
      ? updateData.tax
      : updateData.vatRate !== undefined
        ? Math.round((finalSubTotal * vatRate) / 100)
        : (invoice.tax ?? 0);

  if (discount > finalSubTotal + tax) {
    throw new ApiError(400, INVOICE_MESSAGES.DISCOUNT_EXCEEDS_TOTAL);
  }

  const totalAmount = finalSubTotal + tax - discount;
  if (!Number.isSafeInteger(totalAmount)) {
    throw new ApiError(400, INVOICE_MESSAGES.AMOUNT_OUT_OF_RANGE);
  }
  const remainingAmount = Math.max(0, totalAmount - (invoice.paidAmount || 0));

  const updatedInvoice = await invoiceRepository.updateById(
    invoiceId,
    {
      ...updateData,
      ...(items ? { items } : {}),
      ...(updateData.vatRate !== undefined ? { vatRate } : {}),
      subTotal: finalSubTotal,
      tax,
      discount,
      totalAmount,
      remainingAmount,
    },
    null,
    { status: INVOICE_STATUSES.DRAFT, updatedAt: invoice.updatedAt },
  );
  if (!updatedInvoice) {
    throw new ApiError(409, INVOICE_MESSAGES.STATE_CHANGED);
  }
  return updatedInvoice;
};

/**
 * Cancels an unpaid invoice with no pending payment reservations and notifies the customer if previously issued.
 *
 * @param {string} invoiceId - ID of the invoice to cancel.
 * @param {string} reason - Cancellation reason appended to the invoice's `notes`.
 *
 * @returns {Promise<Object>} Updated invoice document in `CANCELLED` status.
 *
 * @description
 * Business Logic:
 * - Rejects cancellation if the invoice is `PAID`, `PARTIALLY_PAID`, has `paidAmount > 0`, has `pendingAmount > 0`, or is already `CANCELLED`.
 * - Appends the cancellation reason to existing `notes`.
 * - Performs an optimistic-concurrency update requiring `status` in `DRAFT`/`ISSUED`/`OVERDUE`, `paidAmount` in `[0, null]`, and matching `updatedAt`.
 * - Sends a cancellation notification only when the prior status was `ISSUED` or `OVERDUE` (silent for `DRAFT`).
 *
 * Side Effects:
 * - Updates invoice `status` to `CANCELLED` and appends cancellation details to `notes` in the database.
 * - Sends an invoice-cancelled notification via `invoiceNotificationService.notifyInvoiceCancelled` for previously `ISSUED` or `OVERDUE` invoices.
 *
 * @throws {ApiError} 400 - Invoice already has payments, has pending payment reservations, or is already `CANCELLED`.
 * @throws {ApiError} 404 - Invoice not found.
 * @throws {ApiError} 409 - Invoice state or `updatedAt` was concurrently modified.
 */
const cancelInvoice = async (invoiceId, reason) => {
  const invoice = await invoiceRepository.findById(invoiceId);
  if (!invoice) {
    throw new ApiError(404, INVOICE_MESSAGES.NOT_FOUND);
  }

  if (
    invoice.status === INVOICE_STATUSES.PAID ||
    invoice.status === INVOICE_STATUSES.PARTIALLY_PAID ||
    invoice.paidAmount > 0
  ) {
    throw new ApiError(
      400,
      INVOICE_MESSAGES.CANNOT_CANCEL_PAID(invoice.paidAmount),
    );
  }

  if (invoice.pendingAmount > 0) {
    throw new ApiError(400, INVOICE_MESSAGES.CANNOT_CANCEL_PENDING);
  }

  if (invoice.status === INVOICE_STATUSES.CANCELLED) {
    throw new ApiError(
      400,
      INVOICE_MESSAGES.CANNOT_CANCEL_STATUS(invoice.status),
    );
  }

  const notes = invoice.notes
    ? `${invoice.notes} | Lý do hủy: ${reason}`
    : `Lý do hủy: ${reason}`;

  const updatedInvoice = await invoiceRepository.updateById(
    invoiceId,
    {
      status: INVOICE_STATUSES.CANCELLED,
      notes,
    },
    null,
    {
      status: {
        $in: [
          INVOICE_STATUSES.DRAFT,
          INVOICE_STATUSES.ISSUED,
          INVOICE_STATUSES.OVERDUE,
        ],
      },
      paidAmount: { $in: [0, null] },
      updatedAt: invoice.updatedAt,
    },
  );
  if (!updatedInvoice) {
    throw new ApiError(409, INVOICE_MESSAGES.STATE_CHANGED);
  }

  if (
    [INVOICE_STATUSES.ISSUED, INVOICE_STATUSES.OVERDUE].includes(invoice.status)
  ) {
    await invoiceNotificationService.notifyInvoiceCancelled({
      invoice: updatedInvoice,
      notes: reason || "",
    });
  }

  return updatedInvoice;
};

const getStats = async (filter = {}) => {
  return invoiceRepository.getStats(filter);
};

const getByOrderId = async (orderId) => {
  return invoiceRepository.findByOrderId(orderId);
};

const getActiveOrderIdsByCustomer = async (customerId, options) => {
  const invoices =
    options !== undefined
      ? await invoiceRepository.findActiveOrderLinksByCustomer(
          customerId,
          options,
        )
      : await invoiceRepository.findActiveOrderLinksByCustomer(customerId);

  const orderIds = [];
  const seen = new Set();

  for (const invoice of invoices) {
    for (const orderId of getInvoiceOrderIds(invoice)) {
      const key = String(orderId);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      orderIds.push(orderId);
    }
  }

  return orderIds;
};

const sumOutstandingByCustomer = (customerId, session = null) => {
  return session
    ? invoiceRepository.sumOutstandingByCustomer(customerId, session)
    : invoiceRepository.sumOutstandingByCustomer(customerId);
};

const updatePaymentProgress = async (
  invoiceId,
  updateData,
  session = null,
  conditions = {},
) => {
  return invoiceRepository.updateById(
    invoiceId,
    updateData,
    session,
    conditions,
  );
};

/**
 * Batch-transitions past-due invoices to `OVERDUE` status and sends overdue payment notifications to customers.
 *
 * @param {Date} [cutoffDate=new Date()] - Reference cutoff timestamp used to locate past-due invoice candidates.
 *
 * @returns {Promise<{ scannedCount: number, updatedCount: number, invoices: Array<Object> }>} Summary of scanned candidates, updated count, and invoices marked `OVERDUE`.
 *
 * @description
 * Business Logic:
 * - Queries overdue candidate invoices up to `cutoffDate`; returns empty zero counts if none exist.
 * - Bulk-transitions candidates still in `ISSUED` or `PARTIALLY_PAID` status to `OVERDUE`.
 * - Reloads affected invoices and filters to those confirmed as `OVERDUE`.
 * - Builds localized (`vi-VN`) overdue notification payloads for invoices whose customer has a linked `userId`, deduplicated via `eventKey`.
 * - Catches and logs notification delivery failures so batch status updates are not aborted.
 *
 * Side Effects:
 * - Bulk-updates matching invoice documents to `status: OVERDUE` in the database.
 * - Bulk-inserts customer overdue notifications via `notificationService.createMany` (logs errors via `logger.error` on failure).
 */
const processOverdueInvoices = async (cutoffDate = new Date()) => {
  const candidates = await invoiceRepository.findOverdueCandidates(cutoffDate);
  if (!candidates || candidates.length === 0) {
    return {
      scannedCount: 0,
      updatedCount: 0,
      invoices: [],
    };
  }

  const candidateIds = candidates.map((candidate) => candidate._id);
  const updateResult = await invoiceRepository.updateMany(
    {
      _id: { $in: candidateIds },
      status: {
        $in: [INVOICE_STATUSES.ISSUED, INVOICE_STATUSES.PARTIALLY_PAID],
      },
    },
    { $set: { status: INVOICE_STATUSES.OVERDUE } },
  );

  if (!updateResult || updateResult.modifiedCount === 0) {
    return {
      scannedCount: candidates.length,
      updatedCount: 0,
      invoices: [],
    };
  }

  const refreshedInvoices = await invoiceRepository.findByIds(candidateIds);
  const updatedInvoices = refreshedInvoices.filter(
    (invoice) => invoice.status === INVOICE_STATUSES.OVERDUE,
  );

  const notifications = updatedInvoices.flatMap((invoice) => {
    const targetUserId =
      invoice.customerId?.userId?._id || invoice.customerId?.userId;
    if (!targetUserId) {
      return [];
    }

    const formattedDueDate = invoice.dueDate
      ? new Date(invoice.dueDate).toLocaleDateString("vi-VN")
      : "";
    const formattedAmount = Number(invoice.remainingAmount || 0).toLocaleString(
      "vi-VN",
    );
    const orderIds = getInvoiceOrderIds(invoice);

    return [
      {
        userId: targetUserId,
        title: "Hóa đơn quá hạn thanh toán",
        message: `Hóa đơn ${invoice.invoiceCode} đã quá hạn thanh toán vào ngày ${formattedDueDate}. Vui lòng thanh toán số tiền còn lại (${formattedAmount} VND).`,
        type: "INVOICE",
        data: {
          invoiceId: invoice._id,
          invoiceCode: invoice.invoiceCode,
          orderId: orderIds[0] || null,
          orderIds,
          status: invoice.status,
          totalAmount: Number(invoice.totalAmount || 0),
          paidAmount: Number(invoice.paidAmount || 0),
          remainingAmount: Number(invoice.remainingAmount || 0),
          dueDate: invoice.dueDate || null,
          event: "INVOICE_OVERDUE",
          eventKey: `invoice:${invoice._id}:INVOICE_OVERDUE`,
        },
      },
    ];
  });

  if (notifications.length > 0) {
    try {
      await notificationService.createMany(notifications);
    } catch (notifError) {
      logger.error(
        `[OverdueJob] Lỗi gửi thông báo hóa đơn quá hạn: ${notifError.message}`,
      );
    }
  }

  return {
    scannedCount: candidates.length,
    updatedCount: updatedInvoices.length,
    invoices: updatedInvoices,
  };
};

export default {
  create,
  getAll,
  getById,
  getByCode,
  getByOrderId,
  getActiveOrderIdsByCustomer,
  sumOutstandingByCustomer,
  getInvoiceOrderIds,
  issueInvoice,
  reservePendingPayment,
  releasePendingPayment,
  updateById,
  updatePaymentProgress,
  cancelInvoice,
  getStats,
  processOverdueInvoices,
};
