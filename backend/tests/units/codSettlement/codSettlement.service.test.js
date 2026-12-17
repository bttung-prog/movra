import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  findAll: vi.fn(),
  countAll: vi.fn(),
  findById: vi.fn(),
  findByCode: vi.fn(),
  findByOrderId: vi.fn(),
  updateById: vi.fn(),
  getOrderById: vi.fn(),
  getOrderIdsByWarehouseId: vi.fn(),
  claimForCodSettlement: vi.fn(),
  releaseCodSettlement: vi.fn(),
  getCustomerById: vi.fn(),
  getCustomerByUserId: vi.fn(),
  updateCustomerById: vi.fn(),
  adjustWalletBalance: vi.fn(),
  recordTransaction: vi.fn(),
  generateCode: vi.fn(),
  notifySettlementConfirmed: vi.fn(),
  notifySettlementCompleted: vi.fn(),
  notifySettlementCancelled: vi.fn(),
}));

vi.mock(
  "../../../src/modules/codSettlement/codSettlement.repository.js",
  () => ({
    default: {
      create: mocks.create,
      findAll: mocks.findAll,
      countAll: mocks.countAll,
      findById: mocks.findById,
      findByCode: mocks.findByCode,
      findByOrderId: mocks.findByOrderId,
      updateById: mocks.updateById,
    },
  }),
);

vi.mock(
  "../../../src/modules/codSettlement/codSettlementNotification.service.js",
  () => ({
    default: {
      notifySettlementConfirmed: mocks.notifySettlementConfirmed,
      notifySettlementCompleted: mocks.notifySettlementCompleted,
      notifySettlementCancelled: mocks.notifySettlementCancelled,
    },
  }),
);

vi.mock("../../../src/modules/order/order.service.js", () => ({
  default: {
    getById: mocks.getOrderById,
    getIdsByWarehouseId: mocks.getOrderIdsByWarehouseId,
    claimForCodSettlement: mocks.claimForCodSettlement,
    releaseCodSettlement: mocks.releaseCodSettlement,
  },
}));

vi.mock("../../../src/modules/customer/customer.service.js", () => ({
  default: {
    getById: mocks.getCustomerById,
    getByUserId: mocks.getCustomerByUserId,
    updateById: mocks.updateCustomerById,
    adjustWalletBalance: mocks.adjustWalletBalance,
  },
}));

vi.mock(
  "../../../src/modules/walletTransaction/walletTransaction.service.js",
  () => ({
    default: { recordTransaction: mocks.recordTransaction },
  }),
);

vi.mock("../../../src/utils/generateCode.js", () => ({
  generateCode: mocks.generateCode,
}));

import mongoose from "mongoose";
import {
  COD_SETTLEMENT_MESSAGES,
  CUSTOMER_MESSAGES,
  WALLET_TRANSACTION_MESSAGES,
  WAREHOUSE_MESSAGES,
} from "../../../src/constants/messages.js";
import { ROLES } from "../../../src/constants/user/roles.js";
import codSettlementService from "../../../src/modules/codSettlement/codSettlement.service.js";
import { SETTLEMENT_STATUSES } from "../../../src/constants/codSettlement/settlementStatuses.js";
import { PAYOUT_METHODS } from "../../../src/constants/codSettlement/payoutMethods.js";

const settlementId = "settlement-1";
const orderId = "order-1";
const customerId = "customer-1";
const actor = { userId: "admin-1", role: ROLES.ADMIN };

const draftSettlement = {
  _id: settlementId,
  settlementCode: "SET-0001",
  orderId,
  customerId,
  status: SETTLEMENT_STATUSES.DRAFT,
  payoutMethod: PAYOUT_METHODS.WALLET,
  codAmount: 5000,
  netPayoutAmount: 5000,
  notes: "",
};

const eligibleOrder = {
  _id: orderId,
  customerId,
  status: "delivered",
  codCollected: true,
  codAmount: 5000,
  codCollectedAmount: 5000,
  codRemittedAmount: 5000,
  codSettled: false,
  shippingFee: 1000,
  shippingFeePaidAmount: 1000,
  shippingFeePaid: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.generateCode.mockReturnValue("SET-0001");
  mocks.getOrderById.mockResolvedValue(eligibleOrder);
  mocks.findByOrderId.mockResolvedValue(null);
  mocks.create.mockResolvedValue(draftSettlement);
  mocks.findAll.mockResolvedValue([draftSettlement]);
  mocks.countAll.mockResolvedValue(1);
  mocks.findById.mockResolvedValue(draftSettlement);
  mocks.findByCode.mockResolvedValue(draftSettlement);
  mocks.updateById.mockResolvedValue({
    ...draftSettlement,
    status: SETTLEMENT_STATUSES.CONFIRMED,
  });
});

describe("codSettlementService.generateSettlement", () => {
  it.each([
    [
      "order not delivered",
      { ...eligibleOrder, status: "in_transit" },
      COD_SETTLEMENT_MESSAGES.ORDER_NOT_DELIVERED,
    ],
    [
      "COD not collected",
      { ...eligibleOrder, codCollected: false },
      COD_SETTLEMENT_MESSAGES.COD_NOT_COLLECTED,
    ],
    [
      "order without a positive COD amount",
      { ...eligibleOrder, codAmount: 0 },
      COD_SETTLEMENT_MESSAGES.COD_AMOUNT_ZERO,
    ],
    [
      "COD not fully remitted",
      { ...eligibleOrder, codRemittedAmount: 4000 },
      COD_SETTLEMENT_MESSAGES.COD_NOT_FULLY_REMITTED,
    ],
    [
      "shipping fee not paid",
      { ...eligibleOrder, shippingFeePaidAmount: 0, shippingFeePaid: false },
      COD_SETTLEMENT_MESSAGES.SHIPPING_FEE_NOT_PAID,
    ],
  ])("rejects an order when %s", async (_case, order, message) => {
    mocks.getOrderById.mockResolvedValue(order);

    await expect(
      codSettlementService.generateSettlement({ orderId }, actor),
    ).rejects.toMatchObject({ statusCode: 400, message });

    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects an order that already has an active settlement", async () => {
    mocks.findByOrderId.mockResolvedValue(draftSettlement);

    await expect(
      codSettlementService.generateSettlement({ orderId }, actor),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.ORDER_ALREADY_SETTLED,
    });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects bank transfer generation when bankDetails are incomplete", async () => {
    await expect(
      codSettlementService.generateSettlement(
        {
          orderId,
          payoutMethod: PAYOUT_METHODS.BANK_TRANSFER,
          bankDetails: { bankName: "VCB", accountNumber: "   " },
        },
        actor,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.BANK_DETAILS_INCOMPLETE,
    });
    expect(mocks.getOrderById).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("retries generating settlementCode when a collision is detected and commits", async () => {
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.generateCode
      .mockReturnValueOnce("SET00000001")
      .mockReturnValueOnce("SET00000002");
    mocks.findByCode
      .mockResolvedValueOnce(draftSettlement)
      .mockResolvedValueOnce(null);
    mocks.claimForCodSettlement.mockResolvedValueOnce({ modifiedCount: 1 });

    try {
      const result = await codSettlementService.generateSettlement(
        { orderId },
        actor,
      );

      expect(result).toBe(draftSettlement);
      expect(mocks.findByCode).toHaveBeenCalledTimes(2);
      expect(mocks.create).toHaveBeenCalledWith(
        expect.objectContaining({ settlementCode: "SET00000002" }),
        session,
      );
      expect(session.commitTransaction).toHaveBeenCalledTimes(1);
    } finally {
      startSessionSpy.mockRestore();
    }
  });

  it("aborts transaction and throws 409 when order claim fails concurrently", async () => {
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findByCode.mockResolvedValueOnce(null);
    mocks.claimForCodSettlement.mockResolvedValueOnce({ modifiedCount: 0 });

    try {
      await expect(
        codSettlementService.generateSettlement({ orderId }, actor),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: COD_SETTLEMENT_MESSAGES.ORDER_CLAIM_CONFLICT,
      });

      expect(session.abortTransaction).toHaveBeenCalledTimes(1);
      expect(session.commitTransaction).not.toHaveBeenCalled();
      expect(session.endSession).toHaveBeenCalledTimes(1);
    } finally {
      startSessionSpy.mockRestore();
    }
  });

  it("throws 500 when a unique settlementCode cannot be generated after 5 attempts", async () => {
    mocks.findByCode.mockResolvedValue(draftSettlement);

    await expect(
      codSettlementService.generateSettlement({ orderId }, actor),
    ).rejects.toMatchObject({
      statusCode: 500,
      message: COD_SETTLEMENT_MESSAGES.CODE_GEN_FAILED,
    });
    expect(mocks.findByCode).toHaveBeenCalledTimes(5);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it.each([
    [
      "duplicate orderId key (E11000)",
      Object.assign(new Error("E11000 duplicate key"), {
        code: 11000,
        keyPattern: { orderId: 1 },
      }),
    ],
    [
      "WriteConflict (code 112)",
      Object.assign(new Error("WriteConflict"), { code: 112 }),
    ],
  ])(
    "maps concurrent %s during generateSettlement to 409 conflict",
    async (_case, dbError) => {
      const session = {
        startTransaction: vi.fn(),
        commitTransaction: vi.fn().mockResolvedValue(undefined),
        abortTransaction: vi.fn().mockResolvedValue(undefined),
        endSession: vi.fn(),
        inTransaction: vi.fn().mockReturnValue(true),
      };
      const startSessionSpy = vi
        .spyOn(mongoose, "startSession")
        .mockResolvedValue(session);

      mocks.findByCode.mockResolvedValueOnce(null);
      mocks.create.mockRejectedValueOnce(dbError);

      try {
        await expect(
          codSettlementService.generateSettlement({ orderId }, actor),
        ).rejects.toMatchObject({
          statusCode: 409,
          message: COD_SETTLEMENT_MESSAGES.ORDER_CLAIM_CONFLICT,
        });

        expect(session.abortTransaction).toHaveBeenCalledTimes(1);
        expect(session.commitTransaction).not.toHaveBeenCalled();
      } finally {
        startSessionSpy.mockRestore();
      }
    },
  );
});

describe("codSettlementService.confirmSettlement", () => {
  it("confirms a draft settlement with an atomic draft-only condition", async () => {
    const result = await codSettlementService.confirmSettlement(
      settlementId,
      actor,
    );

    expect(result.status).toBe(SETTLEMENT_STATUSES.CONFIRMED);
    expect(mocks.updateById).toHaveBeenCalledWith(
      settlementId,
      {
        status: SETTLEMENT_STATUSES.CONFIRMED,
        handledBy: actor.userId,
      },
      null,
      { status: { $in: [SETTLEMENT_STATUSES.DRAFT] } },
    );
  });

  it("rejects non-draft settlements and reports concurrent status changes", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CONFIRMED,
    });
    await expect(
      codSettlementService.confirmSettlement(settlementId, actor),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.CONFIRM_ONLY_DRAFT(
        SETTLEMENT_STATUSES.CONFIRMED,
      ),
    });

    mocks.findById.mockResolvedValueOnce(draftSettlement);
    mocks.updateById.mockResolvedValueOnce(null);
    await expect(
      codSettlementService.confirmSettlement(settlementId, actor),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: COD_SETTLEMENT_MESSAGES.STATUS_CHANGED,
    });
  });
});

describe("codSettlementService.completeSettlement", () => {
  it("requires a confirmed settlement before completion", async () => {
    await expect(
      codSettlementService.completeSettlement(settlementId, {}, actor),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.COMPLETE_INVALID_STATUS(
        SETTLEMENT_STATUSES.DRAFT,
      ),
    });
  });

  it("requires a bank transfer reference for bank payouts", async () => {
    mocks.findById.mockResolvedValue({
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CONFIRMED,
      payoutMethod: PAYOUT_METHODS.BANK_TRANSFER,
      bankDetails: {
        bankName: "Example Bank",
        accountNumber: "123456",
        accountHolder: "Customer",
      },
    });

    await expect(
      codSettlementService.completeSettlement(settlementId, {}, actor),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.BANK_TRANSFER_REFERENCE_REQUIRED,
    });
  });

  it("credits wallet atomically via adjustWalletBalance and records exact ledger balances", async () => {
    const confirmedSettlement = {
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CONFIRMED,
    };
    const completedSettlement = {
      ...confirmedSettlement,
      status: SETTLEMENT_STATUSES.COMPLETED,
    };
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findById.mockResolvedValueOnce(confirmedSettlement);
    mocks.updateById.mockResolvedValueOnce(completedSettlement);
    mocks.adjustWalletBalance.mockResolvedValueOnce({
      _id: customerId,
      walletBalance: 15000,
    });
    mocks.recordTransaction.mockResolvedValueOnce({ _id: "wtrx-1" });

    try {
      const result = await codSettlementService.completeSettlement(
        settlementId,
        { notes: "Paid to wallet" },
        actor,
      );

      expect(result).toBe(completedSettlement);
      expect(mocks.getCustomerById).not.toHaveBeenCalled();
      expect(mocks.updateCustomerById).not.toHaveBeenCalled();
      expect(mocks.adjustWalletBalance).toHaveBeenCalledWith(
        customerId,
        5000,
        session,
      );
      expect(mocks.recordTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          customerId,
          amount: 5000,
          balanceBefore: 10000,
          balanceAfter: 15000,
          settlementId,
          orderId,
        }),
        session,
      );
      expect(session.commitTransaction).toHaveBeenCalledTimes(1);
      expect(session.endSession).toHaveBeenCalledTimes(1);
      expect(mocks.notifySettlementCompleted).toHaveBeenCalledWith({
        settlement: completedSettlement,
        notes: "Paid to wallet",
      });
    } finally {
      startSessionSpy.mockRestore();
    }
  });

  it("aborts and throws 404 when customer is not found during wallet payout", async () => {
    const confirmedSettlement = {
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CONFIRMED,
    };
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findById.mockResolvedValueOnce(confirmedSettlement);
    mocks.updateById.mockResolvedValueOnce({
      ...confirmedSettlement,
      status: SETTLEMENT_STATUSES.COMPLETED,
    });
    mocks.adjustWalletBalance.mockResolvedValueOnce(null);

    try {
      await expect(
        codSettlementService.completeSettlement(settlementId, {}, actor),
      ).rejects.toMatchObject({
        statusCode: 404,
        message: CUSTOMER_MESSAGES.NOT_FOUND,
      });

      expect(session.abortTransaction).toHaveBeenCalledTimes(1);
      expect(session.commitTransaction).not.toHaveBeenCalled();
      expect(mocks.recordTransaction).not.toHaveBeenCalled();
    } finally {
      startSessionSpy.mockRestore();
    }
  });

  it("maps MongoDB WriteConflict (code 112) to 409 conflict", async () => {
    const confirmedSettlement = {
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CONFIRMED,
    };
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findById.mockResolvedValueOnce(confirmedSettlement);
    mocks.updateById.mockResolvedValueOnce({
      ...confirmedSettlement,
      status: SETTLEMENT_STATUSES.COMPLETED,
    });
    const writeConflictError = Object.assign(new Error("WriteConflict"), {
      code: 112,
    });
    mocks.adjustWalletBalance.mockRejectedValueOnce(writeConflictError);

    try {
      await expect(
        codSettlementService.completeSettlement(settlementId, {}, actor),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: WALLET_TRANSACTION_MESSAGES.BALANCE_CHANGED,
      });

      expect(session.abortTransaction).toHaveBeenCalledTimes(1);
      expect(session.commitTransaction).not.toHaveBeenCalled();
      expect(mocks.recordTransaction).not.toHaveBeenCalled();
    } finally {
      startSessionSpy.mockRestore();
    }
  });

  it("completes a bank transfer settlement without touching customer wallet", async () => {
    const confirmedBankSettlement = {
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CONFIRMED,
      payoutMethod: PAYOUT_METHODS.BANK_TRANSFER,
      bankDetails: {
        bankName: "VCB",
        accountNumber: "123456",
        accountHolder: "Shop A",
      },
    };
    const completedBankSettlement = {
      ...confirmedBankSettlement,
      status: SETTLEMENT_STATUSES.COMPLETED,
      bankTransferReference: "FT-999",
    };
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findById.mockResolvedValueOnce(confirmedBankSettlement);
    mocks.updateById.mockResolvedValueOnce(completedBankSettlement);

    try {
      const result = await codSettlementService.completeSettlement(
        settlementId,
        { bankTransferReference: "  FT-999  ", notes: "Transferred" },
        actor,
      );

      expect(result).toBe(completedBankSettlement);
      expect(mocks.updateById).toHaveBeenCalledWith(
        settlementId,
        expect.objectContaining({
          status: SETTLEMENT_STATUSES.COMPLETED,
          bankTransferReference: "FT-999",
        }),
        session,
        { status: { $in: [SETTLEMENT_STATUSES.CONFIRMED] } },
      );
      expect(mocks.adjustWalletBalance).not.toHaveBeenCalled();
      expect(mocks.recordTransaction).not.toHaveBeenCalled();
      expect(session.commitTransaction).toHaveBeenCalledTimes(1);
      expect(session.endSession).toHaveBeenCalledTimes(1);
      expect(mocks.notifySettlementCompleted).toHaveBeenCalledWith({
        settlement: completedBankSettlement,
        notes: "Transferred",
      });
    } finally {
      startSessionSpy.mockRestore();
    }
  });
});

describe("codSettlementService.cancelSettlement", () => {
  it("does not allow cancellation of completed or already cancelled settlements", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.COMPLETED,
    });
    await expect(
      codSettlementService.cancelSettlement(settlementId, "Duplicate", actor),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.CANNOT_CANCEL_COMPLETED,
    });

    mocks.findById.mockResolvedValueOnce({
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CANCELLED,
    });
    await expect(
      codSettlementService.cancelSettlement(settlementId, "Duplicate", actor),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: COD_SETTLEMENT_MESSAGES.ALREADY_CANCELLED,
    });
  });

  it("cancels a draft settlement, releases the order claim, commits, and notifies", async () => {
    const cancelledSettlement = {
      ...draftSettlement,
      status: SETTLEMENT_STATUSES.CANCELLED,
    };
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findById.mockResolvedValueOnce(draftSettlement);
    mocks.updateById.mockResolvedValueOnce(cancelledSettlement);
    mocks.releaseCodSettlement.mockResolvedValueOnce({ modifiedCount: 1 });

    try {
      const result = await codSettlementService.cancelSettlement(
        settlementId,
        "Wrong bank details",
        actor,
      );

      expect(result).toBe(cancelledSettlement);
      expect(mocks.releaseCodSettlement).toHaveBeenCalledWith(
        [orderId],
        session,
      );
      expect(session.commitTransaction).toHaveBeenCalledTimes(1);
      expect(session.endSession).toHaveBeenCalledTimes(1);
      expect(mocks.notifySettlementCancelled).toHaveBeenCalledWith({
        settlement: cancelledSettlement,
        notes: "Wrong bank details",
      });
    } finally {
      startSessionSpy.mockRestore();
    }
  });

  it("aborts and throws 409 when settlement status changes concurrently during cancel", async () => {
    const session = {
      startTransaction: vi.fn(),
      commitTransaction: vi.fn().mockResolvedValue(undefined),
      abortTransaction: vi.fn().mockResolvedValue(undefined),
      endSession: vi.fn(),
      inTransaction: vi.fn().mockReturnValue(true),
    };
    const startSessionSpy = vi
      .spyOn(mongoose, "startSession")
      .mockResolvedValue(session);

    mocks.findById.mockResolvedValueOnce(draftSettlement);
    mocks.updateById.mockResolvedValueOnce(null);

    try {
      await expect(
        codSettlementService.cancelSettlement(settlementId, "Duplicate", actor),
      ).rejects.toMatchObject({
        statusCode: 409,
        message: COD_SETTLEMENT_MESSAGES.STATUS_CHANGED,
      });

      expect(session.abortTransaction).toHaveBeenCalledTimes(1);
      expect(session.commitTransaction).not.toHaveBeenCalled();
      expect(mocks.releaseCodSettlement).not.toHaveBeenCalled();
      expect(mocks.notifySettlementCancelled).not.toHaveBeenCalled();
    } finally {
      startSessionSpy.mockRestore();
    }
  });
});

describe("codSettlementService.getAll", () => {
  it("paginates settlements and applies dispatcher warehouse scope", async () => {
    const dispatcher = {
      role: ROLES.DISPATCHER,
      warehouseId: "warehouse-1",
    };

    const result = await codSettlementService.getAll({
      filter: { status: SETTLEMENT_STATUSES.DRAFT },
      page: 2,
      limit: 5,
      actor: dispatcher,
    });

    const filter = {
      $and: [
        { status: SETTLEMENT_STATUSES.DRAFT },
        { warehouseId: dispatcher.warehouseId },
      ],
    };
    expect(mocks.getOrderIdsByWarehouseId).not.toHaveBeenCalled();
    expect(mocks.findAll).toHaveBeenCalledWith({
      filter,
      skip: 5,
      limit: 5,
      sort: { createdAt: -1 },
    });
    expect(mocks.countAll).toHaveBeenCalledWith({ filter });
    expect(result.pagination).toEqual({
      page: 2,
      limit: 5,
      total: 1,
      totalPages: 1,
    });
  });

  it("rejects a dispatcher without an assigned warehouse", async () => {
    await expect(
      codSettlementService.getAll({
        actor: { role: ROLES.DISPATCHER },
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: WAREHOUSE_MESSAGES.DISPATCHER_NOT_ASSIGNED,
    });
    expect(mocks.findAll).not.toHaveBeenCalled();
  });
});

describe("codSettlementService.getMySettlements", () => {
  it("uses customerId directly when provided", async () => {
    await codSettlementService.getMySettlements({
      userId: "user-1",
      customerId,
      filter: { status: SETTLEMENT_STATUSES.COMPLETED },
      page: 1,
      limit: 10,
    });

    expect(mocks.getCustomerByUserId).not.toHaveBeenCalled();
    expect(mocks.findAll).toHaveBeenCalledWith({
      filter: { status: SETTLEMENT_STATUSES.COMPLETED, customerId },
      skip: 0,
      limit: 10,
      sort: { createdAt: -1 },
    });
  });

  it("falls back to customerService.getByUserId when customerId is missing", async () => {
    mocks.getCustomerByUserId.mockResolvedValueOnce({ _id: customerId });

    await codSettlementService.getMySettlements({
      userId: "user-1",
      customerId: undefined,
      filter: {},
      page: 1,
      limit: 10,
    });

    expect(mocks.getCustomerByUserId).toHaveBeenCalledWith("user-1");
    expect(mocks.findAll).toHaveBeenCalledWith({
      filter: { customerId },
      skip: 0,
      limit: 10,
      sort: { createdAt: -1 },
    });
  });

  it("throws 403 when neither customerId nor userId resolves a customer", async () => {
    await expect(
      codSettlementService.getMySettlements({}),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: COD_SETTLEMENT_MESSAGES.ACCESS_DENIED,
    });
    expect(mocks.findAll).not.toHaveBeenCalled();
  });
});

describe("codSettlementService settlement access", () => {
  it("allows a customer to access their own settlement", async () => {
    await expect(
      codSettlementService.getById(settlementId, {
        role: ROLES.CUSTOMER,
        customerId,
      }),
    ).resolves.toBe(draftSettlement);
  });

  it("denies access to another customer's settlement", async () => {
    await expect(
      codSettlementService.getByCode("SET-0001", {
        role: ROLES.CUSTOMER,
        customerId: "another-customer",
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: COD_SETTLEMENT_MESSAGES.ACCESS_DENIED,
    });
  });

  it("denies access with 403 instead of TypeError when settlement customerId is null", async () => {
    mocks.findById.mockResolvedValueOnce({
      ...draftSettlement,
      customerId: null,
    });

    await expect(
      codSettlementService.getById(settlementId, {
        role: ROLES.CUSTOMER,
        customerId,
      }),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: COD_SETTLEMENT_MESSAGES.ACCESS_DENIED,
    });
  });

  it("returns not found for unknown settlements", async () => {
    mocks.findById.mockResolvedValue(null);
    mocks.findByCode.mockResolvedValue(null);

    await expect(
      codSettlementService.getById(settlementId),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: COD_SETTLEMENT_MESSAGES.NOT_FOUND,
    });
    await expect(
      codSettlementService.getByCode("MISSING"),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: COD_SETTLEMENT_MESSAGES.NOT_FOUND,
    });
  });
});
