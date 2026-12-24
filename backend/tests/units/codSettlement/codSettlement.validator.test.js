import { describe, expect, it } from "vitest";

import { COD_SETTLEMENT_MESSAGES } from "../../../src/constants/messages.js";
import codSettlementValidator from "../../../src/modules/codSettlement/codSettlement.validator.js";
import { SETTLEMENT_STATUSES } from "../../../src/constants/codSettlement/settlementStatuses.js";
import { PAYOUT_METHODS } from "../../../src/constants/codSettlement/payoutMethods.js";

const orderId = "507f1f77bcf86cd799439011";
const customerId = "507f1f77bcf86cd799439012";

describe("codSettlementValidator.generateSettlementSchema", () => {
  it("accepts an order and defaults to wallet payout", () => {
    const { error, value } =
      codSettlementValidator.generateSettlementSchema.validate({ orderId });

    expect(error).toBeUndefined();
    expect(value.payoutMethod).toBe(PAYOUT_METHODS.WALLET);
  });

  it("strips null or empty bankDetails for wallet payouts", () => {
    const nullResult = codSettlementValidator.generateSettlementSchema.validate(
      {
        orderId,
        payoutMethod: PAYOUT_METHODS.WALLET,
        bankDetails: null,
      },
    );
    expect(nullResult.error).toBeUndefined();
    expect(nullResult.value.bankDetails).toBeUndefined();

    const emptyObjectResult =
      codSettlementValidator.generateSettlementSchema.validate({
        orderId,
        payoutMethod: PAYOUT_METHODS.WALLET,
        bankDetails: { bankName: "", accountNumber: "", accountHolder: "" },
      });
    expect(emptyObjectResult.error).toBeUndefined();
    expect(emptyObjectResult.value.bankDetails).toBeUndefined();
  });

  it("requires bank details for bank transfer and trims their values", () => {
    const { error, value } =
      codSettlementValidator.generateSettlementSchema.validate({
        orderId,
        payoutMethod: PAYOUT_METHODS.BANK_TRANSFER,
        bankDetails: {
          bankName: "  Example Bank ",
          accountNumber: " 123456 ",
          accountHolder: " Customer Name ",
        },
      });

    expect(error).toBeUndefined();
    expect(value.bankDetails).toEqual({
      bankName: "Example Bank",
      accountNumber: "123456",
      accountHolder: "Customer Name",
    });
  });

  it.each([
    ["missing order ID", {}],
    ["invalid order ID", { orderId: "order-1" }],
    ["unsupported payout method", { orderId, payoutMethod: "cash" }],
    [
      "missing bank details",
      { orderId, payoutMethod: PAYOUT_METHODS.BANK_TRANSFER },
    ],
    [
      "incomplete bank details",
      {
        orderId,
        payoutMethod: PAYOUT_METHODS.BANK_TRANSFER,
        bankDetails: { bankName: "Bank", accountNumber: "123" },
      },
    ],
  ])("rejects %s", (_case, payload) => {
    expect(
      codSettlementValidator.generateSettlementSchema.validate(payload).error,
    ).toBeDefined();
  });
});

describe("codSettlementValidator.completeSettlementSchema", () => {
  it("trims optional notes and bank transfer reference", () => {
    const { error, value } =
      codSettlementValidator.completeSettlementSchema.validate({
        notes: "  Paid  ",
        bankTransferReference: "  BANK-REF-1  ",
      });

    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      notes: "Paid",
      bankTransferReference: "BANK-REF-1",
    });
  });

  it("allows empty string or null bankTransferReference", () => {
    expect(
      codSettlementValidator.completeSettlementSchema.validate({
        notes: "",
        bankTransferReference: "",
      }).error,
    ).toBeUndefined();

    expect(
      codSettlementValidator.completeSettlementSchema.validate({
        notes: "",
        bankTransferReference: null,
      }).error,
    ).toBeUndefined();
  });

  it("rejects a bank transfer reference longer than 100 characters", () => {
    expect(
      codSettlementValidator.completeSettlementSchema.validate({
        bankTransferReference: "x".repeat(101),
      }).error,
    ).toBeDefined();
  });
});

describe("codSettlementValidator.cancelSettlementSchema", () => {
  it("requires a non-blank cancellation reason and trims it", () => {
    expect(
      codSettlementValidator.cancelSettlementSchema.validate({
        reason: "  Incorrect settlement  ",
      }).value.reason,
    ).toBe("Incorrect settlement");

    expect(
      codSettlementValidator.cancelSettlementSchema.validate({}).error
        ?.details[0].message,
    ).toBe(COD_SETTLEMENT_MESSAGES.CANCEL_REASON_REQUIRED);
    expect(
      codSettlementValidator.cancelSettlementSchema.validate({
        reason: "   ",
      }).error?.details[0].message,
    ).toBe(COD_SETTLEMENT_MESSAGES.CANCEL_REASON_EMPTY);
  });
});

describe("codSettlementValidator.querySettlementSchema and paramIdSchema", () => {
  it("applies pagination defaults and accepts valid filters", () => {
    const { error, value } =
      codSettlementValidator.querySettlementSchema.validate({
        search: "  COD-2026  ",
        customerId,
        status: SETTLEMENT_STATUSES.CONFIRMED,
        payoutMethod: PAYOUT_METHODS.BANK_TRANSFER,
        startDate: "2026-01-01",
      });

    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      page: 1,
      limit: 10,
      search: "COD-2026",
      customerId,
      status: SETTLEMENT_STATUSES.CONFIRMED,
    });
    expect(value.startDate).toBe("2026-01-01");
  });

  it("accepts a timestamp startDate with a date-only endDate on the same day", () => {
    const { error } = codSettlementValidator.querySettlementSchema.validate({
      startDate: "2026-01-01T10:00:00Z",
      endDate: "2026-01-01",
    });

    expect(error).toBeUndefined();
  });

  it.each([
    ["invalid customer ID", { customerId: "customer-1" }],
    ["excessive search length", { search: "x".repeat(101) }],
    ["invalid status", { status: "pending" }],
    ["invalid payout method", { payoutMethod: "cash" }],
    ["fractional page", { page: 1.5 }],
    ["excessive limit", { limit: 101 }],
    ["invalid date", { endDate: "not-a-date" }],
    [
      "endDate before startDate",
      { startDate: "2026-01-10", endDate: "2026-01-01" },
    ],
  ])("rejects %s", (_case, query) => {
    expect(
      codSettlementValidator.querySettlementSchema.validate(query).error,
    ).toBeDefined();
  });

  it("validates settlement IDs", () => {
    expect(
      codSettlementValidator.paramIdSchema.validate({ id: orderId }).error,
    ).toBeUndefined();
    expect(
      codSettlementValidator.paramIdSchema.validate({ id: "settlement-1" })
        .error,
    ).toBeDefined();
  });
});

describe("codSettlementValidator.paramCodeSchema", () => {
  it("accepts a valid settlement code and trims it", () => {
    const { error, value } = codSettlementValidator.paramCodeSchema.validate({
      code: "  SET-2026-0001  ",
    });

    expect(error).toBeUndefined();
    expect(value.code).toBe("SET-2026-0001");
  });

  it("rejects missing code", () => {
    const { error } = codSettlementValidator.paramCodeSchema.validate({});

    expect(error).toBeDefined();
    expect(error?.details[0].message).toBe(
      COD_SETTLEMENT_MESSAGES.CODE_REQUIRED,
    );
  });

  it("rejects empty or whitespace-only code", () => {
    const { error } = codSettlementValidator.paramCodeSchema.validate({
      code: "   ",
    });

    expect(error).toBeDefined();
    expect(error?.details[0].message).toBe(COD_SETTLEMENT_MESSAGES.CODE_EMPTY);
  });
});
