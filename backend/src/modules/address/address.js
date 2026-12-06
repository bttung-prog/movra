import mongoose from "mongoose";

const addressSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Customer",
      required: true,
    },

    receiverName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    label: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },

    province: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    district: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    ward: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    detail: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    latitude: {
      type: Number,
      required: true,
      min: -90,
      max: 90,
    },

    longitude: {
      type: Number,
      required: true,
      min: -180,
      max: 180,
    },

    postalCode: {
      type: String,
      trim: true,
      maxlength: 10,
      default: null,
    },

    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

addressSchema.index({ customerId: 1, isDefault: -1, createdAt: -1 });
addressSchema.index(
  { customerId: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } },
);

const Address = mongoose.model("Address", addressSchema);

export default Address;
