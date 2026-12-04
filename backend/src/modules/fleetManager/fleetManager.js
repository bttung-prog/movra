import mongoose from "mongoose";

const fleetManagerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      unique: true,
      required: true,
    },

    fleetManagerCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
      trim: true,
      required: true,
    },
  },
  { timestamps: true },
);

fleetManagerSchema.index({ status: 1 });

const FleetManager = mongoose.model("FleetManager", fleetManagerSchema);

export default FleetManager;
