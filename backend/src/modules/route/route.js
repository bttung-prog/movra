import mongoose from "mongoose";

import { ROUTE_STATUSES } from "../../constants/route/routeStatuses.js";
import { ROUTE_TYPES } from "../../constants/route/routeTypes.js";

const coordinateFields = () => ({
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
});

const routeSchema = new mongoose.Schema(
  {
    originWarehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      default: null,
    },

    destinationWarehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      default: null,
    },

    origin: coordinateFields(),

    destination: coordinateFields(),

    responsibleWarehouseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Warehouse",
      required: true,
    },

    routeType: {
      type: String,
      enum: Object.values(ROUTE_TYPES),
      required: true,
    },

    routeKey: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: Object.values(ROUTE_STATUSES),
      default: ROUTE_STATUSES.ACTIVE,
    },

    distance: {
      type: Number,
      required: true,
    },

    expectedDuration: {
      type: Number,
      required: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    deletedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

routeSchema.index(
  { originWarehouseId: 1, destinationWarehouseId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      originWarehouseId: { $type: "objectId" },
      destinationWarehouseId: { $type: "objectId" },
    },
  },
);
routeSchema.index(
  { responsibleWarehouseId: 1, routeKey: 1 },
  {
    unique: true,
    partialFilterExpression: { routeKey: { $type: "string" } },
  },
);
routeSchema.index({ responsibleWarehouseId: 1, status: 1 });
routeSchema.index({ deletedAt: -1 });

const Route = mongoose.model("Route", routeSchema);

export default Route;
