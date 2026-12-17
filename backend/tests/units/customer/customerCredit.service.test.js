import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findActiveOrderIdsByCustomer: vi.fn(),
  sumOutstandingByCustomer: vi.fn(),
  sumUnbilledShippingFeeByCustomer: vi.fn(),
  lockForCreditCheck: vi.fn(),
}));

vi.mock("../../../src/modules/invoice/invoice.service.js", () => ({
  default: {
    getActiveOrderIdsByCustomer: mocks.findActiveOrderIdsByCustomer,
    sumOutstandingByCustomer: mocks.sumOutstandingByCustomer,
  },
}));

vi.mock("../../../src/modules/order/order.repository.js", () => ({
  default: {
    sumUnbilledShippingFeeByCustomer: mocks.sumUnbilledShippingFeeByCustomer,
  },
}));

vi.mock("../../../src/modules/customer/customer.repository.js", () => ({
  default: {
    lockForCreditCheck: mocks.lockForCreditCheck,
  },
}));

import { CUSTOMER_MESSAGES } from "../../../src/constants/messages.js";
import { PAYMENT_TERMS } from "../../../src/constants/payment/paymentTerms.js";
import customerCreditService from "../../../src/modules/customer/customerCredit.service.js";

const customer = { _id: "customer-1", creditLimit: 500000 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findActiveOrderIdsByCustomer.mockResolvedValue([]);
  mocks.sumOutstandingByCustomer.mockResolvedValue(0);
  mocks.sumUnbilledShippingFeeByCustomer.mockResolvedValue(0);
  mocks.lockForCreditCheck.mockResolvedValue(customer);
});

describe("customerCreditService.getCreditSnapshot", () => {
  it("aggregates invoiced debt and unbilled commitments", async () => {
    mocks.findActiveOrderIdsByCustomer.mockResolvedValue(["order-2"]);
    mocks.sumOutstandingByCustomer.mockResolvedValue(100000);
    mocks.sumUnbilledShippingFeeByCustomer.mockResolvedValue(50000);

    const snapshot = await customerCreditService.getCreditSnapshot(customer);

    expect(snapshot).toEqual({
      creditLimit: 500000,
      invoicedDebt: 100000,
      unbilledCommitment: 50000,
      totalDebt: 150000,
      availableCredit: 350000,
    });
    expect(mocks.findActiveOrderIdsByCustomer).toHaveBeenCalledWith(
      "customer-1",
      { includeDraft: false },
    );
    expect(mocks.sumUnbilledShippingFeeByCustomer).toHaveBeenCalledWith(
      "customer-1",
      ["order-2"],
    );
  });

  it("normalizes missing or invalid debt values to zero", async () => {
    mocks.sumOutstandingByCustomer.mockResolvedValue(null);
    mocks.sumUnbilledShippingFeeByCustomer.mockResolvedValue(-10);

    const snapshot = await customerCreditService.getCreditSnapshot({
      _id: "customer-1",
      creditLimit: undefined,
    });

    expect(snapshot).toEqual({
      creditLimit: 0,
      invoicedDebt: 0,
      unbilledCommitment: 0,
      totalDebt: 0,
      availableCredit: 0,
    });
  });
});

describe("customerCreditService.assertCreditAvailable", () => {
  it("skips the check for immediate payment terms", async () => {
    await expect(
      customerCreditService.assertCreditAvailable({
        customer,
        paymentTerms: PAYMENT_TERMS.IMMEDIATE,
        additionalAmount: 10000,
      }),
    ).resolves.toBeNull();

    expect(mocks.findActiveOrderIdsByCustomer).not.toHaveBeenCalled();
  });

  it("skips the check when there is no additional amount", async () => {
    await expect(
      customerCreditService.assertCreditAvailable({
        customer,
        paymentTerms: PAYMENT_TERMS.NET_30,
        additionalAmount: 0,
      }),
    ).resolves.toBeNull();

    expect(mocks.findActiveOrderIdsByCustomer).not.toHaveBeenCalled();
  });

  it("rejects postpaid orders when no credit limit has been approved", async () => {
    await expect(
      customerCreditService.assertCreditAvailable({
        customer: { _id: "customer-1", creditLimit: 0 },
        paymentTerms: PAYMENT_TERMS.NET_30,
        additionalAmount: 10000,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CUSTOMER_MESSAGES.CREDIT_LIMIT_NOT_APPROVED,
    });

    expect(mocks.findActiveOrderIdsByCustomer).not.toHaveBeenCalled();
  });

  it("resolves when the new order fits the available credit", async () => {
    mocks.findActiveOrderIdsByCustomer.mockResolvedValue(["order-2"]);
    mocks.sumOutstandingByCustomer.mockResolvedValue(100000);
    mocks.sumUnbilledShippingFeeByCustomer.mockResolvedValue(50000);

    const snapshot = await customerCreditService.assertCreditAvailable({
      customer,
      paymentTerms: PAYMENT_TERMS.NET_30,
      additionalAmount: 100000,
    });

    expect(snapshot).toMatchObject({
      totalDebt: 150000,
      availableCredit: 350000,
    });
  });

  it("rejects when the new order exceeds the available credit", async () => {
    mocks.findActiveOrderIdsByCustomer.mockResolvedValue(["order-2"]);
    mocks.sumOutstandingByCustomer.mockResolvedValue(400000);
    mocks.sumUnbilledShippingFeeByCustomer.mockResolvedValue(50000);

    await expect(
      customerCreditService.assertCreditAvailable({
        customer,
        paymentTerms: PAYMENT_TERMS.NET_30,
        additionalAmount: 100000,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CUSTOMER_MESSAGES.CREDIT_LIMIT_EXCEEDED(50000, 100000),
    });
  });

  it("requires a loaded customer document", async () => {
    await expect(
      customerCreditService.assertCreditAvailable({
        customer: null,
        paymentTerms: PAYMENT_TERMS.NET_30,
        additionalAmount: 1000,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: CUSTOMER_MESSAGES.NOT_FOUND,
    });
  });

  it("locks the customer and propagates session to all credit queries when session is provided", async () => {
    const session = { id: "session-1" };
    mocks.lockForCreditCheck.mockResolvedValue({
      _id: "customer-1",
      creditLimit: 300000,
    });
    mocks.findActiveOrderIdsByCustomer.mockResolvedValue(["order-2"]);
    mocks.sumOutstandingByCustomer.mockResolvedValue(100000);
    mocks.sumUnbilledShippingFeeByCustomer.mockResolvedValue(50000);

    const snapshot = await customerCreditService.assertCreditAvailable({
      customer,
      paymentTerms: PAYMENT_TERMS.NET_30,
      additionalAmount: 100000,
      session,
    });

    expect(mocks.lockForCreditCheck).toHaveBeenCalledWith(
      "customer-1",
      session,
    );
    expect(mocks.findActiveOrderIdsByCustomer).toHaveBeenCalledWith(
      "customer-1",
      { includeDraft: false, session },
    );
    expect(mocks.sumOutstandingByCustomer).toHaveBeenCalledWith(
      "customer-1",
      session,
    );
    expect(mocks.sumUnbilledShippingFeeByCustomer).toHaveBeenCalledWith(
      "customer-1",
      ["order-2"],
      session,
    );
    expect(snapshot).toEqual({
      creditLimit: 300000,
      invoicedDebt: 100000,
      unbilledCommitment: 50000,
      totalDebt: 150000,
      availableCredit: 150000,
    });
  });

  it("rejects with 404 if locking the customer in session finds no document", async () => {
    const session = { id: "session-1" };
    mocks.lockForCreditCheck.mockResolvedValue(null);

    await expect(
      customerCreditService.assertCreditAvailable({
        customer,
        paymentTerms: PAYMENT_TERMS.NET_30,
        additionalAmount: 10000,
        session,
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: CUSTOMER_MESSAGES.NOT_FOUND,
    });

    expect(mocks.findActiveOrderIdsByCustomer).not.toHaveBeenCalled();
  });
});
