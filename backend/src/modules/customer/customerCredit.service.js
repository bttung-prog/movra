import { PAYMENT_TERMS } from "../../constants/payment/paymentTerms.js";
import { CUSTOMER_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";

import invoiceService from "../invoice/invoice.service.js";
import orderRepository from "../order/order.repository.js";

import customerRepository from "./customer.repository.js";

const toNonNegativeNumber = (value) => {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
};

/**
 * Builds a snapshot of a customer's committed credit usage and remaining available credit.
 *
 * @param {Object} customer - Already-loaded customer document containing `_id` and `creditLimit` (callers must validate/load it first, e.g., via `assertCreditAvailable` or `customerService.getById`).
 * @param {import("mongoose").ClientSession|null} [session=null] - Optional MongoDB session so all credit queries read from the same transaction snapshot.
 *
 * @returns {Promise<{ creditLimit: number, invoicedDebt: number, unbilledCommitment: number, totalDebt: number, availableCredit: number }>} Customer credit utilization snapshot.
 *
 * @description
 * Business Logic:
 * - Normalizes `customer.creditLimit` to a non-negative finite number.
 * - Retrieves active issued/billed invoiced order IDs for the customer so orders already billed are excluded from unbilled calculations (preventing double-counting while keeping draft-invoice orders in unbilled commitments).
 * - Queries outstanding invoiced debt (`invoicedDebt`) and unbilled shipping fee commitments (`unbilledCommitment`) in parallel.
 * - Normalizes both debt figures, computes `totalDebt = invoicedDebt + unbilledCommitment`, and clamps `availableCredit` at a minimum of `0`.
 *
 * Side Effects:
 * - None (read-only database queries).
 */
const getCreditSnapshot = async (customer, session = null) => {
  const customerId = customer._id;
  const creditLimit = toNonNegativeNumber(customer.creditLimit);

  const activeInvoiceOrderIds =
    await invoiceService.getActiveOrderIdsByCustomer(
      customerId,
      session ? { includeDraft: false, session } : { includeDraft: false },
    );

  let invoicedDebt;
  let unbilledCommitment;

  if (session) {
    invoicedDebt = await invoiceService.sumOutstandingByCustomer(
      customerId,
      session,
    );
    unbilledCommitment = await orderRepository.sumUnbilledShippingFeeByCustomer(
      customerId,
      activeInvoiceOrderIds,
      session,
    );
  } else {
    [invoicedDebt, unbilledCommitment] = await Promise.all([
      invoiceService.sumOutstandingByCustomer(customerId),
      orderRepository.sumUnbilledShippingFeeByCustomer(
        customerId,
        activeInvoiceOrderIds,
      ),
    ]);
  }

  const normalizedInvoicedDebt = toNonNegativeNumber(invoicedDebt);
  const normalizedUnbilledCommitment = toNonNegativeNumber(unbilledCommitment);
  const totalDebt = normalizedInvoicedDebt + normalizedUnbilledCommitment;

  return {
    creditLimit,
    invoicedDebt: normalizedInvoicedDebt,
    unbilledCommitment: normalizedUnbilledCommitment,
    totalDebt,
    availableCredit: Math.max(0, creditLimit - totalDebt),
  };
};

/**
 * Validates whether a customer has sufficient available credit to cover an additional deferred-payment charge.
 *
 * @param {Object} [options={}] - Credit availability check parameters.
 * @param {Object} [options.customer] - Loaded customer document containing `_id` and `creditLimit`.
 * @param {string} [options.paymentTerms=PAYMENT_TERMS.IMMEDIATE] - Payment terms applied to the transaction.
 * @param {number} [options.additionalAmount=0] - Additional amount to test against available credit.
 * @param {import("mongoose").ClientSession|null} [options.session=null] - Optional MongoDB transaction session. When provided, locks the `Customer` document via `creditVersion` to serialize concurrent postpaid checks for the same customer.
 *
 * @returns {Promise<{ creditLimit: number, invoicedDebt: number, unbilledCommitment: number, totalDebt: number, availableCredit: number }|null>} Credit snapshot if validation ran and passed, or `null` when skipped (`IMMEDIATE` terms or non-positive amount).
 *
 * @description
 * Business Logic:
 * - Bypasses credit checks and returns `null` when `paymentTerms` is `IMMEDIATE` or normalized `additionalAmount` is `0`.
 * - Verifies that the customer document exists; when `session` is provided, atomically increments `creditVersion` on the `Customer` document inside `session` to serialize concurrent credit checks and load the latest `creditLimit`.
 * - Ensures the customer has a positive approved `creditLimit`.
 * - Computes current credit usage via `getCreditSnapshot` and ensures `totalDebt + amount <= creditLimit`.
 *
 * Side Effects:
 * - Increments hidden `Customer.creditVersion` within `session` when `session` is supplied (`timestamps: false`).
 *
 * @throws {ApiError} 404 - Customer document is missing or lacks `_id`.
 * @throws {ApiError} 409 - Customer does not have an approved credit limit (`creditLimit <= 0`), or adding `additionalAmount` would exceed `creditLimit`.
 */
const assertCreditAvailable = async ({
  customer,
  paymentTerms = PAYMENT_TERMS.IMMEDIATE,
  additionalAmount = 0,
  session = null,
} = {}) => {
  if (paymentTerms === PAYMENT_TERMS.IMMEDIATE) {
    return null;
  }

  const amount = toNonNegativeNumber(additionalAmount);
  if (amount === 0) {
    return null;
  }

  if (!customer?._id) {
    throw new ApiError(404, CUSTOMER_MESSAGES.NOT_FOUND);
  }

  let effectiveCustomer = customer;
  if (session) {
    const lockedCustomer = await customerRepository.lockForCreditCheck(
      customer._id,
      session,
    );
    if (!lockedCustomer) {
      throw new ApiError(404, CUSTOMER_MESSAGES.NOT_FOUND);
    }
    effectiveCustomer = lockedCustomer;
  }

  if (toNonNegativeNumber(effectiveCustomer.creditLimit) === 0) {
    throw new ApiError(409, CUSTOMER_MESSAGES.CREDIT_LIMIT_NOT_APPROVED);
  }

  const snapshot = await getCreditSnapshot(effectiveCustomer, session);

  if (snapshot.totalDebt + amount > snapshot.creditLimit) {
    throw new ApiError(
      409,
      CUSTOMER_MESSAGES.CREDIT_LIMIT_EXCEEDED(snapshot.availableCredit, amount),
    );
  }

  return snapshot;
};

export default {
  getCreditSnapshot,
  assertCreditAvailable,
};
