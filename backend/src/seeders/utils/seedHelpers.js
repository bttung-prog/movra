import User from "../../modules/user/user.js";
import RefreshToken from "../../modules/auth/refresh_token.js";
import RegisterOtp from "../../modules/auth/registerOtp.js";
import PasswordResetOtp from "../../modules/auth/passwordResetOtp.js";
import Customer from "../../modules/customer/customer.js";
import CustomerCreditLog from "../../modules/customer/customerCreditLog.js";
import Address from "../../modules/address/address.js";
import Dispatcher from "../../modules/dispatcher/dispatcher.js";
import WarehouseStaff from "../../modules/staff/staff.js";
import Driver from "../../modules/driver/driver.js";
import Accountant from "../../modules/accountant/accountant.js";
import FleetManager from "../../modules/fleetManager/fleetManager.js";
import Warehouse from "../../modules/warehouse/warehouse.js";
import GoodsCategory from "../../modules/goodsCategory/goodsCategory.js";
import ShippingRate from "../../modules/pricing/pricing.js";
import VehicleType from "../../modules/vehicle/vehicle_type.js";
import Vehicle from "../../modules/vehicle/vehicle.js";
import VehicleUsageLog from "../../modules/vehicle/vehicle_usage_log.js";
import Route from "../../modules/route/route.js";
import Trip from "../../modules/trip/trip.js";
import TripAssignment from "../../modules/trip/trip_assignment.js";
import TripAuditLog from "../../modules/trip/trip_audit_log.js";
import TripTrackingLog from "../../modules/trip/trip_tracking_log.js";
import TripExpense from "../../modules/trip/trip_expenses.js";
import Order from "../../modules/order/order.js";
import OrderTrackingLog from "../../modules/order/order_tracking_log.js";
import FailureReason from "../../modules/failureReason/failure_reason.js";
import Feedback from "../../modules/feedback/feedback.js";
import Inventory from "../../modules/inventory/inventory.js";
import WarehouseReceipt from "../../modules/receipt/receipt.js";
import WarehouseIssue from "../../modules/issue/issue.js";
import Invoice from "../../modules/invoice/invoice.js";
import Payment from "../../modules/payment/payment.js";
import WalletTransaction from "../../modules/walletTransaction/walletTransaction.js";
import CodSettlement from "../../modules/codSettlement/codSettlement.js";
import MaintenanceSchedule from "../../modules/maintenance/maintenance_schedule.js";
import MaintenanceLog from "../../modules/maintenance/maintenance_log.js";
import Notification from "../../modules/notification/notification.js";
import Idempotency from "../../modules/idempotency/idempotency.js";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export const SEED_DEFAULT_PASSWORD =
  process.env.SEED_DEFAULT_PASSWORD || "Movra@123";

export const ALL_MODELS = [
  Notification,
  Idempotency,
  CodSettlement,
  WalletTransaction,
  Payment,
  Invoice,
  MaintenanceLog,
  MaintenanceSchedule,
  WarehouseIssue,
  WarehouseReceipt,
  Inventory,
  Feedback,
  FailureReason,
  OrderTrackingLog,
  Order,
  VehicleUsageLog,
  TripExpense,
  TripTrackingLog,
  TripAuditLog,
  TripAssignment,
  Trip,
  Route,
  Vehicle,
  VehicleType,
  ShippingRate,
  GoodsCategory,
  Address,
  CustomerCreditLog,
  Customer,
  Driver,
  Dispatcher,
  WarehouseStaff,
  Accountant,
  FleetManager,
  Warehouse,
  RefreshToken,
  RegisterOtp,
  PasswordResetOtp,
  User,
];

export const assertSafeEnvironment = () => {
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Tu choi chay seeder trong moi truong production (NODE_ENV=production).",
    );
  }
};

export const hasExistingData = async () => {
  const counts = await Promise.all([
    User.estimatedDocumentCount(),
    Warehouse.estimatedDocumentCount(),
    Order.estimatedDocumentCount(),
    Trip.estimatedDocumentCount(),
  ]);
  return counts.some((count) => count > 0);
};

export const clearDatabase = async () => {
  for (const Model of ALL_MODELS) {
    await Model.deleteMany({});
  }
};

export const daysAgo = (days, hourOffset = 0, minuteOffset = 0) => {
  const now = new Date();
  const base = new Date(now.getTime() - days * DAY_MS);
  base.setHours(9 + hourOffset, minuteOffset, 0, 0);
  if (base.getTime() > now.getTime()) {
    return new Date(now.getTime() - 15 * 60 * 1000);
  }
  return base;
};

export const daysFromNow = (days, hourOffset = 0, minuteOffset = 0) => {
  const base = new Date(Date.now() + days * DAY_MS);
  base.setHours(9 + hourOffset, minuteOffset, 0, 0);
  return base;
};

export const hoursAgo = (hours) => new Date(Date.now() - hours * HOUR_MS);

export const hoursFromNow = (hours) => new Date(Date.now() + hours * HOUR_MS);

export const buildVietQrUrl = (amount, paymentCode) => {
  const bankId = process.env.VIETQR_BANK_ID || "MB";
  const accountNumber = process.env.VIETQR_ACCOUNT_NUMBER || "0901234567";
  const accountName =
    process.env.VIETQR_ACCOUNT_NAME || "CONG TY TNHH MOVRA LOGISTICS";
  const template = process.env.VIETQR_TEMPLATE || "compact2";

  const query = new URLSearchParams({
    amount: String(Math.max(0, Math.round(amount))),
    addInfo: `MOVRA ${paymentCode}`,
    accountName,
  });

  return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNumber)}-${encodeURIComponent(template)}.png?${query}`;
};

export const buildPlaceholderUrl = (label, bg = "e2e8f0", fg = "1e293b") =>
  `https://placehold.co/800x600/${bg}/${fg}.png?text=${encodeURIComponent(label)}`;

export const formatRoutePointKey = ({ latitude, longitude }) =>
  `pt:${Number(latitude).toFixed(4)},${Number(longitude).toFixed(4)}`;

export const formatWarehouseKey = (warehouseId) => `wh:${String(warehouseId)}`;

export const roundToThousand = (value) => Math.round(value / 1000) * 1000;

export const computeVolumeCm3 = ({ length, width, height, quantity = 1 }) =>
  length * width * height * quantity;

export const calculateShippingPricing = ({
  rate,
  weightKg,
  distanceKm,
  categoryId,
  discountRate = 0,
}) => {
  // baseWeight is in grams in ShippingRate default (1000g = 1kg)
  const weightGrams = weightKg * 1000;
  const extraWeightKg = Math.max(
    0,
    Math.ceil((weightGrams - rate.baseWeight) / 1000),
  );
  const extraDistanceKm = Math.max(
    0,
    Math.ceil(distanceKm - rate.baseDistance),
  );

  let subtotal =
    rate.basePrice +
    extraWeightKg * rate.extraWeightPrice +
    extraDistanceKm * rate.extraDistancePrice;

  const surcharge = (rate.categorySurcharges || []).find(
    (entry) => String(entry.goodsCategoryId) === String(categoryId),
  );

  if (surcharge) {
    subtotal +=
      Math.round((subtotal * surcharge.surchargePercentage) / 100) +
      surcharge.surchargeFixed;
  }

  const shippingFeeBeforeDiscount = roundToThousand(subtotal);
  const discountAmount =
    discountRate > 0
      ? roundToThousand((shippingFeeBeforeDiscount * discountRate) / 100)
      : 0;
  const shippingFee = Math.max(0, shippingFeeBeforeDiscount - discountAmount);

  return {
    shippingFeeBeforeDiscount,
    discountRateApplied: discountRate,
    discountAmount,
    shippingFee,
  };
};
