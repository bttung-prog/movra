import mongoose from "mongoose";

import { SETTLEMENT_STATUSES } from "../../constants/codSettlement/settlementStatuses.js";
import { PAYOUT_METHODS } from "../../constants/codSettlement/payoutMethods.js";
import { integerMoney } from "../../utils/integerMoneySchema.js";

const codSettlementSchema = new mongoose.Schema(
  {
    settlementCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },

    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },

    warehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      default: null,
    },

    codAmount: integerMoney({
      required: true,
      default: 0,
    }),

    netPayoutAmount: integerMoney({
      required: true,
      default: 0,
    }),

    payoutMethod: {
      type: String,
      enum: Object.values(PAYOUT_METHODS),
      default: PAYOUT_METHODS.WALLET,
      required: true,
    },

    bankDetails: {
      bankName: { type: String, trim: true, default: null },
      accountNumber: { type: String, trim: true, default: null },
      accountHolder: { type: String, trim: true, default: null },
    },

    bankTransferReference: {
      type: String,
      trim: true,
      default: null,
    },

    status: {
      type: String,
      enum: Object.values(SETTLEMENT_STATUSES),
      default: SETTLEMENT_STATUSES.DRAFT,
      required: true,
    },

    handledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    settledAt: {
      type: Date,
      default: null,
    },

    notes: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

codSettlementSchema.index({ customerId: 1, createdAt: -1 });
codSettlementSchema.index({ warehouseId: 1, createdAt: -1 });
codSettlementSchema.index({ status: 1, createdAt: -1 });
codSettlementSchema.index(
  { orderId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: {
        $in: [
          SETTLEMENT_STATUSES.DRAFT,
          SETTLEMENT_STATUSES.CONFIRMED,
          SETTLEMENT_STATUSES.COMPLETED,
        ],
      },
    },
  },
);

const CodSettlement = mongoose.model("CodSettlement", codSettlementSchema);

export default CodSettlement;
