import Trip from "../../modules/trip/trip.js";
import TripAssignment from "../../modules/trip/trip_assignment.js";
import TripAuditLog from "../../modules/trip/trip_audit_log.js";
import TripTrackingLog from "../../modules/trip/trip_tracking_log.js";
import TripExpense from "../../modules/trip/trip_expenses.js";
import VehicleUsageLog from "../../modules/vehicle/vehicle_usage_log.js";
import Order from "../../modules/order/order.js";
import OrderTrackingLog from "../../modules/order/order_tracking_log.js";
import FailureReason from "../../modules/failureReason/failure_reason.js";
import Feedback from "../../modules/feedback/feedback.js";
import Inventory from "../../modules/inventory/inventory.js";
import WarehouseReceipt from "../../modules/receipt/receipt.js";
import WarehouseIssue from "../../modules/issue/issue.js";
import Driver from "../../modules/driver/driver.js";
import Customer from "../../modules/customer/customer.js";

import { TRIP_TYPES } from "../../constants/trip/tripTypes.js";
import { TRIP_STATUSES } from "../../constants/trip/tripStatuses.js";
import { ORDER_STATUSES } from "../../constants/order/orderStatuses.js";
import { SERVICE_TYPES } from "../../constants/pricing/serviceTypes.js";
import { SHIPPING_MODES } from "../../constants/pricing/shippingModes.js";
import { PAYMENT_TERMS } from "../../constants/payment/paymentTerms.js";
import { PAYMENT_STATUSES } from "../../constants/payment/paymentStatuses.js";
import { PAYMENT_METHODS } from "../../constants/payment/paymentMethods.js";
import { FAILURE_REASON_TYPES } from "../../constants/failureReason/failureReasonTypes.js";
import {
  INVENTORY_STATUSES,
  INVENTORY_CONDITIONS,
} from "../../constants/inventory/inventoryStatuses.js";
import { RECEIPT_STATUSES } from "../../constants/receipt/receiptStatuses.js";
import { ISSUE_STATUSES } from "../../constants/issue/issueStatuses.js";

import {
  buildPlaceholderUrl,
  calculateShippingPricing,
  computeVolumeCm3,
  daysAgo,
  daysFromNow,
  hoursAgo,
  hoursFromNow,
} from "../utils/seedHelpers.js";

export const seedOperations = async ({
  warehouses,
  categories,
  shippingRates,
  vehicles,
  users,
  drivers,
  customers,
  routes,
  points,
}) => {
  // =========================================================================
  // 1. TRIPS (18 trips covering completed, in_progress, planned, pending_assignment, cancelled)
  // =========================================================================
  const tripSpecs = [
    // Completed trips (10 trips across last 13 days -> rich driver leaderboard)
    {
      key: "tCompHcmDel1",
      tripCode: "TRIP-20260001",
      vehicle: vehicles.hcmLight,
      driver: drivers.d1,
      driverUser: users.driver1,
      warehouse: warehouses.hcm,
      route: routes.deliveryHcmD1,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(13, 0),
      plannedEnd: daysAgo(13, 4),
      actualStart: daysAgo(13, 0, 10),
      actualEnd: daysAgo(13, 3, 45),
      totalDistance: 28,
      startOdo: 37900,
      endOdo: 37928,
      fuelConsumed: 4.2,
    },
    {
      key: "tCompHcmTrans1",
      tripCode: "TRIP-20260002",
      vehicle: vehicles.hcmHeavy,
      driver: drivers.d2,
      driverUser: users.driver2,
      warehouse: warehouses.hcm,
      route: routes.hcmToDn,
      type: TRIP_TYPES.TRANSFER,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(12, 0),
      plannedEnd: daysAgo(11, 2),
      actualStart: daysAgo(12, 0, 15),
      actualEnd: daysAgo(11, 1, 50),
      totalDistance: 845,
      startOdo: 50400,
      endOdo: 51245,
      fuelConsumed: 152,
    },
    {
      key: "tCompDnDel1",
      tripCode: "TRIP-20260003",
      vehicle: vehicles.dnLight,
      driver: drivers.d4,
      driverUser: users.driver4,
      warehouse: warehouses.dn,
      route: routes.deliveryDnSonTra,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(10, 0),
      plannedEnd: daysAgo(10, 4),
      actualStart: daysAgo(10, 0, 5),
      actualEnd: daysAgo(10, 3, 20),
      totalDistance: 32,
      startOdo: 29480,
      endOdo: 29512,
      fuelConsumed: 4.8,
    },
    {
      key: "tCompHnDel1",
      tripCode: "TRIP-20260004",
      vehicle: vehicles.hnLight,
      driver: drivers.d6,
      driverUser: users.driver6,
      warehouse: warehouses.hn,
      route: routes.deliveryHnHoangMai,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(8, 0),
      plannedEnd: daysAgo(8, 5),
      actualStart: daysAgo(8, 0, 12),
      actualEnd: daysAgo(8, 4, 30),
      totalDistance: 41,
      startOdo: 21100,
      endOdo: 21141,
      fuelConsumed: 6.1,
    },
    {
      key: "tCompHcmDir1",
      tripCode: "TRIP-20260005",
      vehicle: vehicles.hcmMedium,
      driver: drivers.d3,
      driverUser: users.driver3,
      warehouse: warehouses.hcm,
      route: routes.directHcmBinhDuong,
      type: TRIP_TYPES.DIRECT,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(6, 0),
      plannedEnd: daysAgo(6, 3),
      actualStart: daysAgo(6, 0, 8),
      actualEnd: daysAgo(6, 2, 40),
      totalDistance: 36,
      startOdo: 63980,
      endOdo: 64016,
      fuelConsumed: 6.5,
    },
    {
      key: "tCompDnTrans1",
      tripCode: "TRIP-20260006",
      vehicle: vehicles.hcmContainer,
      driver: drivers.d2,
      driverUser: users.driver2,
      warehouse: warehouses.dn,
      route: routes.dnToHn,
      type: TRIP_TYPES.TRANSFER,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(5, 0),
      plannedEnd: daysAgo(4, 2),
      actualStart: daysAgo(5, 0, 20),
      actualEnd: daysAgo(4, 1, 40),
      totalDistance: 765,
      startOdo: 148135,
      endOdo: 148900,
      fuelConsumed: 195,
    },
    {
      key: "tCompHcmDel2",
      tripCode: "TRIP-20260007",
      vehicle: vehicles.hcmLight,
      driver: drivers.d1,
      driverUser: users.driver1,
      warehouse: warehouses.hcm,
      route: routes.deliveryHcmD7,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(4, 0),
      plannedEnd: daysAgo(4, 5),
      actualStart: daysAgo(4, 0, 5),
      actualEnd: daysAgo(4, 4, 25),
      totalDistance: 34,
      startOdo: 38260,
      endOdo: 38294,
      fuelConsumed: 5.0,
    },
    {
      key: "tCompHnDir1",
      tripCode: "TRIP-20260008",
      vehicle: vehicles.hnLight,
      driver: drivers.d7,
      driverUser: users.driver7,
      warehouse: warehouses.hn,
      route: routes.directHnExpress,
      type: TRIP_TYPES.DIRECT,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(3, 0),
      plannedEnd: daysAgo(3, 3),
      actualStart: daysAgo(3, 0, 10),
      actualEnd: daysAgo(3, 2, 35),
      totalDistance: 29,
      startOdo: 21310,
      endOdo: 21339,
      fuelConsumed: 4.5,
    },
    {
      key: "tCompDnDel2",
      tripCode: "TRIP-20260009",
      vehicle: vehicles.dnLight,
      driver: drivers.d5,
      driverUser: users.driver5,
      warehouse: warehouses.dn,
      route: routes.deliveryDnSonTra,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(2, 0),
      plannedEnd: daysAgo(2, 4),
      actualStart: daysAgo(2, 0, 15),
      actualEnd: daysAgo(2, 3, 55),
      totalDistance: 38,
      startOdo: 29720,
      endOdo: 29758,
      fuelConsumed: 5.5,
    },
    {
      key: "tCompHnDel2",
      tripCode: "TRIP-20260010",
      vehicle: vehicles.hnHeavy,
      driver: drivers.d6,
      driverUser: users.driver6,
      warehouse: warehouses.hn,
      route: routes.deliveryHnDongAnh,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.COMPLETED,
      plannedStart: daysAgo(1, 0),
      plannedEnd: daysAgo(1, 5),
      actualStart: daysAgo(1, 0, 10),
      actualEnd: daysAgo(1, 4, 40),
      totalDistance: 46,
      startOdo: 94154,
      endOdo: 94200,
      fuelConsumed: 9.2,
    },

    // Active IN_PROGRESS trips (5 trips matching the 5 IN_USE vehicles!)
    {
      key: "tLiveHcmDel",
      tripCode: "TRIP-20260011",
      vehicle: vehicles.hcmLight,
      driver: drivers.d1,
      driverUser: users.driver1,
      warehouse: warehouses.hcm,
      route: routes.deliveryHcmD1,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.IN_PROGRESS,
      plannedStart: hoursAgo(3),
      plannedEnd: hoursFromNow(3),
      actualStart: hoursAgo(2.8),
      actualEnd: null,
      totalDistance: 24,
      startOdo: 38405,
      endOdo: null,
      fuelConsumed: null,
    },
    {
      key: "tLiveHcmPickup",
      tripCode: "TRIP-20260012",
      vehicle: vehicles.hcmMedium,
      driver: drivers.d3,
      driverUser: users.driver3,
      warehouse: warehouses.hcm,
      route: routes.pickupHcmShtp,
      type: TRIP_TYPES.PICKUP,
      status: TRIP_STATUSES.IN_PROGRESS,
      plannedStart: hoursAgo(2),
      plannedEnd: hoursFromNow(2),
      actualStart: hoursAgo(1.8),
      actualEnd: null,
      totalDistance: 18,
      startOdo: 64140,
      endOdo: null,
      fuelConsumed: null,
    },
    {
      key: "tLiveHcmTransfer",
      tripCode: "TRIP-20260013",
      vehicle: vehicles.hcmHeavy,
      driver: drivers.d2,
      driverUser: users.driver2,
      warehouse: warehouses.hcm,
      route: routes.hcmToDn,
      type: TRIP_TYPES.TRANSFER,
      status: TRIP_STATUSES.IN_PROGRESS,
      plannedStart: hoursAgo(6),
      plannedEnd: hoursFromNow(10),
      actualStart: hoursAgo(5.7),
      actualEnd: null,
      totalDistance: 845,
      startOdo: 51920,
      endOdo: null,
      fuelConsumed: null,
    },
    {
      key: "tLiveDnDel",
      tripCode: "TRIP-20260014",
      vehicle: vehicles.dnLight,
      driver: drivers.d4,
      driverUser: users.driver4,
      warehouse: warehouses.dn,
      route: routes.deliveryDnSonTra,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.IN_PROGRESS,
      plannedStart: hoursAgo(2.5),
      plannedEnd: hoursFromNow(2.5),
      actualStart: hoursAgo(2.2),
      actualEnd: null,
      totalDistance: 19,
      startOdo: 29828,
      endOdo: null,
      fuelConsumed: null,
    },
    {
      key: "tLiveHnDel",
      tripCode: "TRIP-20260015",
      vehicle: vehicles.hnLight,
      driver: drivers.d7,
      driverUser: users.driver7,
      warehouse: warehouses.hn,
      route: routes.deliveryHnHoangMai,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.IN_PROGRESS,
      plannedStart: hoursAgo(2),
      plannedEnd: hoursFromNow(3),
      actualStart: hoursAgo(1.7),
      actualEnd: null,
      totalDistance: 27,
      startOdo: 21435,
      endOdo: null,
      fuelConsumed: null,
    },

    // PLANNED trips (2 upcoming trips)
    {
      key: "tPlanHcmPickup",
      tripCode: "TRIP-20260016",
      vehicle: vehicles.hcmContainer,
      driver: drivers.d5,
      driverUser: users.driver5,
      warehouse: warehouses.hcm,
      route: routes.pickupHcmTanBinh,
      type: TRIP_TYPES.PICKUP,
      status: TRIP_STATUSES.PLANNED,
      plannedStart: hoursFromNow(5),
      plannedEnd: hoursFromNow(9),
      actualStart: null,
      actualEnd: null,
      totalDistance: 22,
    },
    {
      key: "tPlanHnDel",
      tripCode: "TRIP-20260017",
      vehicle: vehicles.hnHeavy,
      driver: drivers.d6,
      driverUser: users.driver6,
      warehouse: warehouses.hn,
      route: routes.deliveryHnDongAnh,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.PLANNED,
      plannedStart: daysFromNow(1, 0),
      plannedEnd: daysFromNow(1, 5),
      actualStart: null,
      actualEnd: null,
      totalDistance: 35,
    },

    // PENDING_ASSIGNMENT & CANCELLED trips
    {
      key: "tPendingDn",
      tripCode: "TRIP-20260018",
      vehicle: null,
      driver: null,
      driverUser: null,
      warehouse: warehouses.dn,
      route: routes.pickupDnHoaCam,
      type: TRIP_TYPES.PICKUP,
      status: TRIP_STATUSES.PENDING_ASSIGNMENT,
      plannedStart: daysFromNow(1, 2),
      plannedEnd: daysFromNow(1, 6),
      actualStart: null,
      actualEnd: null,
      totalDistance: 15,
    },
    {
      key: "tCancelledHcm",
      tripCode: "TRIP-20260019",
      vehicle: vehicles.hcmMedium,
      driver: drivers.d3,
      driverUser: users.driver3,
      warehouse: warehouses.hcm,
      route: routes.deliveryHcmD7,
      type: TRIP_TYPES.DELIVERY,
      status: TRIP_STATUSES.CANCELLED,
      plannedStart: daysAgo(7, 1),
      plannedEnd: daysAgo(7, 5),
      actualStart: null,
      actualEnd: null,
      totalDistance: 14,
    },
  ];

  const insertedTrips = await Trip.insertMany(
    tripSpecs.map((spec) => ({
      tripCode: spec.tripCode,
      vehicleId: spec.vehicle ? spec.vehicle._id : null,
      driverId: spec.driver ? spec.driver._id : null,
      warehouseId: spec.warehouse._id,
      routeId: spec.route._id,
      type: spec.type,
      status: spec.status,
      plannedStart: spec.plannedStart,
      plannedEnd: spec.plannedEnd,
      actualStart: spec.actualStart || undefined,
      actualEnd: spec.actualEnd || undefined,
      totalDistance: spec.totalDistance,
      totalOrder: 0,
      createdAt: new Date(spec.plannedStart.getTime() - 3 * 3600 * 1000),
      updatedAt: spec.actualEnd || spec.actualStart || spec.plannedStart,
    })),
  );

  const trips = {};
  tripSpecs.forEach((spec, idx) => {
    trips[spec.key] = insertedTrips[idx];
  });
  trips.all = insertedTrips;

  // Trip Assignments (history of fleet assignment + 2 reassignments)
  const tripAssignmentDocs = [];
  const tripAuditDocs = [];
  const tripTrackingDocs = [];
  const tripExpenseDocs = [];
  const usageLogDocs = [];

  tripSpecs.forEach((spec, idx) => {
    const trip = insertedTrips[idx];
    const dispatcherUser =
      String(spec.warehouse._id) === String(warehouses.hcm._id)
        ? users.dispatcherHcm
        : String(spec.warehouse._id) === String(warehouses.dn._id)
          ? users.dispatcherDn
          : users.dispatcherHn;

    const createdAt = new Date(spec.plannedStart.getTime() - 3 * 3600 * 1000);

    tripAuditDocs.push({
      tripId: trip._id,
      action: "created",
      performedBy: dispatcherUser._id,
      changes: [
        { field: "status", oldValue: null, newValue: TRIP_STATUSES.PENDING_ASSIGNMENT },
      ],
      createdAt,
      updatedAt: createdAt,
    });

    if (spec.vehicle && spec.driver) {
      const assignedAt = new Date(spec.plannedStart.getTime() - 2 * 3600 * 1000);
      tripAssignmentDocs.push({
        tripId: trip._id,
        oldVehicleId: null,
        newVehicleId: spec.vehicle._id,
        oldDriverId: null,
        newDriverId: spec.driver._id,
        reason: "Điều phối phân công xe và tài xế theo lịch trình",
        changedBy: users.fleetManager._id,
        createdAt: assignedAt,
        updatedAt: assignedAt,
      });

      tripAuditDocs.push({
        tripId: trip._id,
        action: "fleet_assigned",
        performedBy: users.fleetManager._id,
        changes: [
          { field: "vehicleId", oldValue: null, newValue: spec.vehicle._id },
          { field: "driverId", oldValue: null, newValue: spec.driver._id },
          {
            field: "status",
            oldValue: TRIP_STATUSES.PENDING_ASSIGNMENT,
            newValue: TRIP_STATUSES.PLANNED,
          },
        ],
        createdAt: assignedAt,
        updatedAt: assignedAt,
      });
    }

    // Add 2 realistic reassignment records for fleet history showcase
    if (spec.key === "tCompHcmTrans1" || spec.key === "tLiveHcmTransfer") {
      const reassignAt = new Date(spec.plannedStart.getTime() - 60 * 60 * 1000);
      tripAssignmentDocs.push({
        tripId: trip._id,
        oldVehicleId: vehicles.hcmMedium._id,
        newVehicleId: spec.vehicle._id,
        oldDriverId: drivers.d3._id,
        newDriverId: spec.driver._id,
        reason: "Chuyển sang xe tải trọng lớn hơn do gom thêm kiện hàng công nghiệp",
        changedBy: users.fleetManager._id,
        createdAt: reassignAt,
        updatedAt: reassignAt,
      });
      tripAuditDocs.push({
        tripId: trip._id,
        action: "reassigned",
        performedBy: users.fleetManager._id,
        changes: [
          {
            field: "vehicleId",
            oldValue: vehicles.hcmMedium._id,
            newValue: spec.vehicle._id,
          },
          {
            field: "driverId",
            oldValue: drivers.d3._id,
            newValue: spec.driver._id,
          },
        ],
        createdAt: reassignAt,
        updatedAt: reassignAt,
      });
    }

    // Tracking logs + Vehicle Usage Logs + Expenses
    const originCoord = spec.route.origin;
    const destCoord = spec.route.destination;
    const midCoord = {
      latitude: Number(((originCoord.latitude + destCoord.latitude) / 2).toFixed(4)),
      longitude: Number(((originCoord.longitude + destCoord.longitude) / 2).toFixed(4)),
    };

    if (spec.status === TRIP_STATUSES.COMPLETED) {
      const midTime = new Date(
        (spec.actualStart.getTime() + spec.actualEnd.getTime()) / 2,
      );
      tripTrackingDocs.push(
        {
          tripId: trip._id,
          status: "departed",
          latitude: originCoord.latitude,
          longitude: originCoord.longitude,
          address: `Xuất phát từ ${spec.warehouse.warehouseName}`,
          speed: 38,
          notes: "Xe rời bãi đúng lịch trình, đã kiểm tra niêm phong thùng",
          reportedBy: spec.driverUser._id,
          createdAt: spec.actualStart,
          updatedAt: spec.actualStart,
        },
        {
          tripId: trip._id,
          status: "in_progress",
          latitude: midCoord.latitude,
          longitude: midCoord.longitude,
          address: "Đang di chuyển trên tuyến chính",
          speed: 54,
          notes: "Giao thông ổn định",
          reportedBy: spec.driverUser._id,
          createdAt: midTime,
          updatedAt: midTime,
        },
        {
          tripId: trip._id,
          status: "completed",
          latitude: destCoord.latitude,
          longitude: destCoord.longitude,
          address: "Hoàn thành giao nhận tại điểm đến",
          speed: 0,
          notes: "Hoàn tất toàn bộ đơn hàng trong chuyến",
          reportedBy: spec.driverUser._id,
          createdAt: spec.actualEnd,
          updatedAt: spec.actualEnd,
        },
      );

      tripAuditDocs.push({
        tripId: trip._id,
        action: "status_changed",
        performedBy: spec.driverUser._id,
        changes: [
          {
            field: "status",
            oldValue: TRIP_STATUSES.IN_PROGRESS,
            newValue: TRIP_STATUSES.COMPLETED,
          },
        ],
        createdAt: spec.actualEnd,
        updatedAt: spec.actualEnd,
      });

      usageLogDocs.push({
        vehicleId: spec.vehicle._id,
        driverId: spec.driver._id,
        tripId: trip._id,
        startOdo: spec.startOdo,
        endOdo: spec.endOdo,
        startTime: spec.actualStart,
        endTime: spec.actualEnd,
        fuelConsumed: spec.fuelConsumed,
        notes: `Chuyến ${spec.tripCode} hoàn thành an toàn`,
        createdAt: spec.actualStart,
        updatedAt: spec.actualEnd,
      });

      // Trip expenses (fuel + toll for transfer/long trips)
      const fuelCost = Math.round(spec.fuelConsumed * 22500 / 1000) * 1000;
      tripExpenseDocs.push({
        tripId: trip._id,
        expenseType: "fuel",
        expenseAmount: fuelCost,
        expenseDate: spec.actualEnd,
        note: `Nhiên liệu dầu DO chuyến ${spec.tripCode}`,
        receiptUrl: buildPlaceholderUrl(
          `HOA DON XANG ${spec.tripCode}`,
          "fef3c7",
          "92400e",
        ),
        createdBy: spec.driverUser._id,
        createdAt: spec.actualEnd,
        updatedAt: spec.actualEnd,
      });

      if (spec.type === TRIP_TYPES.TRANSFER) {
        tripExpenseDocs.push({
          tripId: trip._id,
          expenseType: "toll",
          expenseAmount: 420_000,
          expenseDate: midTime,
          note: `Phí cầu đường cao tốc tuyến ${spec.tripCode}`,
          receiptUrl: buildPlaceholderUrl(
            `VE BOT ${spec.tripCode}`,
            "e0f2fe",
            "075985",
          ),
          createdBy: spec.driverUser._id,
          createdAt: midTime,
          updatedAt: midTime,
        });
      } else if (spec.key === "tCompHcmDel2") {
        tripExpenseDocs.push({
          tripId: trip._id,
          expenseType: "parking",
          expenseAmount: 85_000,
          expenseDate: spec.actualEnd,
          note: "Phí đỗ xe bốc xếp tại tòa nhà văn phòng Quận 7",
          receiptUrl: buildPlaceholderUrl(
            `PHI DO XE ${spec.tripCode}`,
            "f1f5f9",
            "334155",
          ),
          createdBy: spec.driverUser._id,
          createdAt: spec.actualEnd,
          updatedAt: spec.actualEnd,
        });
      }
    } else if (spec.status === TRIP_STATUSES.IN_PROGRESS) {
      tripTrackingDocs.push(
        {
          tripId: trip._id,
          status: "departed",
          latitude: originCoord.latitude,
          longitude: originCoord.longitude,
          address: `Xuất phát từ ${spec.warehouse.warehouseName}`,
          speed: 35,
          notes: "Đã nhận đủ kiện hàng và xuất bãi",
          reportedBy: spec.driverUser._id,
          createdAt: spec.actualStart,
          updatedAt: spec.actualStart,
        },
        {
          tripId: trip._id,
          status: "in_progress",
          latitude: midCoord.latitude,
          longitude: midCoord.longitude,
          address: "Đang trên lộ trình giao hàng",
          speed: 48,
          notes: "Đang di chuyển đúng tiến độ dự kiến",
          reportedBy: spec.driverUser._id,
          createdAt: hoursAgo(0.5),
          updatedAt: hoursAgo(0.5),
        },
      );

      usageLogDocs.push({
        vehicleId: spec.vehicle._id,
        driverId: spec.driver._id,
        tripId: trip._id,
        startOdo: spec.startOdo,
        startTime: spec.actualStart,
        notes: `Chuyến ${spec.tripCode} đang vận hành`,
        createdAt: spec.actualStart,
        updatedAt: spec.actualStart,
      });

      if (spec.key === "tLiveHcmTransfer") {
        tripExpenseDocs.push({
          tripId: trip._id,
          expenseType: "toll",
          expenseAmount: 210_000,
          expenseDate: hoursAgo(2),
          note: "Phí trạm thu phí cao tốc Dầu Giây - Phan Thiết",
          receiptUrl: buildPlaceholderUrl(
            `VE BOT ${spec.tripCode}`,
            "e0f2fe",
            "075985",
          ),
          createdBy: spec.driverUser._id,
          createdAt: hoursAgo(2),
          updatedAt: hoursAgo(2),
        });
      }
    } else if (spec.status === TRIP_STATUSES.CANCELLED) {
      tripAuditDocs.push({
        tripId: trip._id,
        action: "status_changed",
        performedBy: dispatcherUser._id,
        changes: [
          {
            field: "status",
            oldValue: TRIP_STATUSES.PLANNED,
            newValue: TRIP_STATUSES.CANCELLED,
          },
        ],
        createdAt: daysAgo(7, 0),
        updatedAt: daysAgo(7, 0),
      });
    }
  });

  await Promise.all([
    TripAssignment.insertMany(tripAssignmentDocs),
    TripAuditLog.insertMany(tripAuditDocs),
    TripTrackingLog.insertMany(tripTrackingDocs),
    TripExpense.insertMany(tripExpenseDocs),
    VehicleUsageLog.insertMany(usageLogDocs),
  ]);

  // =========================================================================
  // 2. ORDERS (48 realistic orders spread across 14 days covering all statuses)
  // =========================================================================
  const senderPresets = {
    tech: {
      senderName: "Công ty TNHH Điện Tử Sài Gòn Tech",
      senderPhone: "0903000001",
      senderAddress: "Lô I-3B-1, Khu Công Nghệ Cao, TP. Thủ Đức, TP.HCM",
      pickupLocation: points.hcmShtp,
    },
    fashion: {
      senderName: "Công ty CP Thời Trang An Nhiên",
      senderPhone: "0903000002",
      senderAddress: "152 Cộng Hòa, Quận Tân Bình, TP.HCM",
      pickupLocation: points.hcmTanBinh,
    },
    coffee: {
      senderName: "Công ty TNHH Nông Sản & Cà Phê Cao Nguyên",
      senderPhone: "0903000003",
      senderAddress: "120 Nguyễn Văn Linh, Quận Hải Châu, TP. Đà Nẵng",
      pickupLocation: points.dnHaiChau,
    },
    pharma: {
      senderName: "Công ty CP Dược Phẩm Tâm Đức",
      senderPhone: "0903000004",
      senderAddress: "Số 88 Duy Tân, Quận Cầu Giấy, TP. Hà Nội",
      pickupLocation: points.hnCauGiay,
    },
    home: {
      senderName: "Công ty TNHH Nội Thất & Gia Dụng Hòa Phát Home",
      senderPhone: "0903000005",
      senderAddress: "Số 39 Nguyễn Đình Chiểu, Quận Hai Bà Trưng, TP. Hà Nội",
      pickupLocation: points.hnHaiBaTrung,
    },
    mech: {
      senderName: "Công ty TNHH Cơ Khí Chính Xác Việt Hàn",
      senderPhone: "0903000006",
      senderAddress: "Lô C4, KCN Hòa Cầm, Quận Cẩm Lệ, TP. Đà Nẵng",
      pickupLocation: points.dnHoaCam,
    },
  };

  const recipients = [
    {
      name: "Siêu thị Điện máy Chợ Lớn - Q1",
      phone: "0914100001",
      address: "68 Nguyễn Huệ, Phường Bến Nghé, Quận 1, TP.HCM",
      loc: points.hcmDistrict1,
    },
    {
      name: "TTTM Crescent Mall - Chi nhánh Q7",
      phone: "0914100002",
      address: "1058 Nguyễn Văn Linh, Quận 7, TP.HCM",
      loc: points.hcmDistrict7,
    },
    {
      name: "Nhà máy VSIP 1 - Bình Dương",
      phone: "0914100003",
      address: "Số 8 Đại lộ Hữu Nghị, KCN VSIP 1, Thuận An, Bình Dương",
      loc: points.hcmBinhDuong,
    },
    {
      name: "Chuỗi Cà Phê Biển Xanh - Sơn Trà",
      phone: "0914100004",
      address: "45 Ngô Quyền, Quận Sơn Trà, TP. Đà Nẵng",
      loc: points.dnSonTra,
    },
    {
      name: "Bệnh viện Đa khoa Tâm An - Hoàng Mai",
      phone: "0914100005",
      address: "Km 1.5 Pháp Vân, Quận Hoàng Mai, TP. Hà Nội",
      loc: points.hnHoangMai,
    },
    {
      name: "Kho Phân phối Nội thất Đông Anh",
      phone: "0914100006",
      address: "Cụm CN Nguyên Khê, Huyện Đông Anh, TP. Hà Nội",
      loc: points.hnDongAnh,
    },
  ];

  // Compact declarative table of 48 orders across 14 days (heavy in last 7 days for dashboard trends)
  const orderBlueprints = [
    // --- DELIVERED (22 orders: mix of prepaid/postpaid, COD/non-COD, feedbacked/non-feedbacked) ---
    {
      day: 13,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD1,
      tripKey: "tCompHcmDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 28,
      qty: 4,
      cod: 0,
      paid: true,
      payMethod: PAYMENT_METHODS.BANK,
      codRemitted: false,
      codSettled: false,
      notes: "Giao giờ hành chính, kiểm tra tem niêm phong",
    },
    {
      day: 13,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD1,
      tripKey: "tCompHcmDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 18,
      qty: 6,
      cod: 4_800_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      codRemitted: true,
      codSettled: true,
      notes: "Thu hộ COD kiểm hàng trước khi thanh toán",
    },
    {
      day: 12,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 3,
      wh: warehouses.hcm,
      destWh: warehouses.dn,
      route: routes.hcmToDn,
      tripKey: "tCompHcmTrans1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 45,
      qty: 5,
      cod: 0,
      paid: true,
      payMethod: PAYMENT_METHODS.BANK,
      codRemitted: false,
      codSettled: false,
      notes: "Lô linh kiện chuyển tuyến HCM - Đà Nẵng",
    },
    {
      day: 11,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: "tCompDnDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 60,
      qty: 12,
      cod: 7_200_000,
      paid: true,
      payMethod: PAYMENT_METHODS.BANK,
      codRemitted: true,
      codSettled: true,
      notes: "Cà phê hạt rang mộc đóng bao 5kg",
    },
    {
      day: 10,
      customerKey: "mech",
      category: categories.industrial,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: "tCompDnDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 95,
      qty: 3,
      cod: 0,
      paid: false, // Billed in overdue invoice!
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Phụ tùng máy CNC đóng kiện gỗ",
    },
    {
      day: 9,
      customerKey: "pharma",
      category: categories.pharma,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnHoangMai,
      tripKey: "tCompHnDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 22,
      qty: 8,
      cod: 0,
      paid: true,
      payMethod: PAYMENT_METHODS.BANK,
      codRemitted: false,
      codSettled: false,
      notes: "Vật tư y tế bảo quản khô ráo dưới 25°C",
    },
    {
      day: 8,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnHoangMai,
      tripKey: "tCompHnDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 54,
      qty: 4,
      cod: 6_500_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      codRemitted: true,
      codSettled: true,
      notes: "Bộ thiết bị nhà bếp dễ vỡ, xếp lớp trên",
    },
    // Last 7 days (days 6..0) -> Dense & vibrant dashboard trend chart!
    {
      day: 6,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 2,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.directHcmBinhDuong,
      tripKey: "tCompHcmDir1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.SAME_DAY,
      shippingMode: SHIPPING_MODES.DIRECT,
      weight: 42,
      qty: 6,
      cod: 0,
      paid: false, // Billed in partially_paid invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Giao thẳng nhà máy VSIP 1 trong ngày",
    },
    {
      day: 6,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD7,
      tripKey: "tCompHcmDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 24,
      qty: 10,
      cod: 5_400_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      codRemitted: true,
      codSettled: false, // In COD settlement (confirmed)
      notes: "BST thu đông giao tại cửa hàng Crescent Mall",
    },
    {
      day: 5,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 4,
      wh: warehouses.dn,
      destWh: warehouses.hn,
      route: routes.dnToHn,
      tripKey: "tCompDnTrans1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 110,
      qty: 20,
      cod: 0,
      paid: false, // Billed in issued invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Lô cà phê nguyên liệu trung chuyển ra Hà Nội",
    },
    {
      day: 5,
      customerKey: "mech",
      category: categories.industrial,
      recipientIdx: 5,
      wh: warehouses.dn,
      destWh: warehouses.hn,
      route: routes.dnToHn,
      tripKey: "tCompDnTrans1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 130,
      qty: 4,
      cod: 0,
      paid: false, // Billed in overdue invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Trục động cơ công nghiệp chuyển ra Đông Anh",
    },
    {
      day: 4,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD7,
      tripKey: "tCompHcmDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 31,
      qty: 5,
      cod: 9_600_000,
      paid: false, // Billed in partially_paid invoice
      payMethod: null,
      codRemitted: true,
      codSettled: false, // In COD settlement (draft)
      notes: "Màn hình chuyên dụng + phụ kiện",
    },
    {
      day: 4,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD7,
      tripKey: "tCompHcmDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 15,
      qty: 5,
      cod: 3_200_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      codRemitted: false, // Driver collected COD, pending remittance!
      codSettled: false,
      notes: "Hàng thời trang bổ sung size cho showroom",
    },
    {
      day: 3,
      customerKey: "pharma",
      category: categories.pharma,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.directHnExpress,
      tripKey: "tCompHnDir1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.SAME_DAY,
      shippingMode: SHIPPING_MODES.DIRECT,
      weight: 18,
      qty: 6,
      cod: 0,
      paid: false, // Billed in issued invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Giao gấp bộ kit xét nghiệm cho bệnh viện",
    },
    {
      day: 3,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.directHnExpress,
      tripKey: "tCompHnDir1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      shippingMode: SHIPPING_MODES.DIRECT,
      weight: 38,
      qty: 3,
      cod: 4_100_000,
      paid: true,
      payMethod: PAYMENT_METHODS.BANK,
      codRemitted: true,
      codSettled: true,
      notes: "Bếp từ đôi và máy hút mùi",
    },
    {
      day: 2,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: "tCompDnDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 48,
      qty: 10,
      cod: 5_800_000,
      paid: false, // Billed in issued invoice
      payMethod: null,
      codRemitted: true,
      codSettled: false, // COD settlement (draft)
      notes: "Giao định kỳ hàng tuần cho chuỗi cửa hàng",
    },
    {
      day: 2,
      customerKey: "mech",
      category: categories.industrial,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: "tCompDnDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 65,
      qty: 2,
      cod: 0,
      paid: false, // Billed in draft invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Linh kiện bơm thủy lực cần giao sớm",
    },
    {
      day: 1,
      customerKey: "pharma",
      category: categories.pharma,
      recipientIdx: 5,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnDongAnh,
      tripKey: "tCompHnDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 34,
      qty: 9,
      cod: 0,
      paid: false, // Billed in issued invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Dược phẩm phân phối đại lý khu vực Đông Anh",
    },
    {
      day: 1,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 5,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnDongAnh,
      tripKey: "tCompHnDel2",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 72,
      qty: 5,
      cod: 8_900_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      codRemitted: false, // Driver collected COD, pending remittance
      codSettled: false,
      notes: "Bộ bàn ăn gỗ sồi tháo rời",
    },
    {
      day: 1,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD1,
      tripKey: "tCompHcmDel1",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 19,
      qty: 3,
      cod: 0,
      paid: false, // Billed in draft invoice
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Thiết bị mạng doanh nghiệp Switch & Router",
    },
    {
      day: 0,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD1,
      tripKey: "tLiveHcmDel",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 12,
      qty: 4,
      cod: 2_600_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      codRemitted: false,
      codSettled: false,
      notes: "Đơn đầu tiên trong chuyến sáng nay đã ký nhận",
    },
    {
      day: 0,
      customerKey: "pharma",
      category: categories.pharma,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnHoangMai,
      tripKey: "tLiveHnDel",
      status: ORDER_STATUSES.DELIVERED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 16,
      qty: 4,
      cod: 0,
      paid: false,
      payMethod: null,
      codRemitted: false,
      codSettled: false,
      notes: "Giao thành công ca sáng tại cổng kho dược",
    },

    // --- OUT_FOR_DELIVERY (4 orders on live delivery trips) ---
    {
      day: 0,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD1,
      tripKey: "tLiveHcmDel",
      status: ORDER_STATUSES.OUT_FOR_DELIVERY,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 26,
      qty: 3,
      cod: 5_200_000,
      paid: false,
      notes: "Đang trên đường giao đến Nguyễn Huệ Q1",
    },
    {
      day: 1,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD1,
      tripKey: "tLiveHcmDel",
      status: ORDER_STATUSES.OUT_FOR_DELIVERY,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 14,
      qty: 5,
      cod: 1_950_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      notes: "Gọi trước 15 phút khi đến sảnh giao hàng",
    },
    {
      day: 0,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: "tLiveDnDel",
      status: ORDER_STATUSES.OUT_FOR_DELIVERY,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 35,
      qty: 7,
      cod: 3_500_000,
      paid: false,
      notes: "Cà phê đặc sản giao cửa hàng Sơn Trà",
    },
    {
      day: 0,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnHoangMai,
      tripKey: "tLiveHnDel",
      status: ORDER_STATUSES.OUT_FOR_DELIVERY,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 44,
      qty: 3,
      cod: 4_700_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      notes: "Đèn trang trí và gương treo tường dễ vỡ",
    },

    // --- TRANSPORTING (4 orders on live HCM -> DN transfer trip) ---
    {
      day: 1,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 3,
      wh: warehouses.hcm,
      destWh: warehouses.dn,
      route: routes.hcmToDn,
      tripKey: "tLiveHcmTransfer",
      status: ORDER_STATUSES.TRANSPORTING,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 68,
      qty: 8,
      cod: 0,
      paid: false,
      notes: "Lô thiết bị máy chủ trung chuyển ra Đà Nẵng",
    },
    {
      day: 1,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 3,
      wh: warehouses.hcm,
      destWh: warehouses.dn,
      route: routes.hcmToDn,
      tripKey: "tLiveHcmTransfer",
      status: ORDER_STATUSES.TRANSPORTING,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 52,
      qty: 14,
      cod: 0,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      notes: "Thùng quần áo đóng kiện chống ẩm",
    },
    {
      day: 2,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 4,
      wh: warehouses.hcm,
      destWh: warehouses.dn,
      route: routes.hcmToDn,
      tripKey: "tLiveHcmTransfer",
      status: ORDER_STATUSES.TRANSPORTING,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 40,
      qty: 6,
      cod: 0,
      paid: false,
      notes: "Hàng linh kiện dừng trung chuyển tại kho Hòa Khánh",
    },
    {
      day: 2,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 3,
      wh: warehouses.hcm,
      destWh: warehouses.dn,
      route: routes.hcmToDn,
      tripKey: "tLiveHcmTransfer",
      status: ORDER_STATUSES.TRANSPORTING,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 29,
      qty: 9,
      cod: 4_200_000,
      paid: true,
      payMethod: PAYMENT_METHODS.BANK,
      notes: "Phụ kiện thời trang giao chuỗi chi nhánh miền Trung",
    },

    // --- DELIVERY_SCHEDULED (2 orders on planned HN delivery trip) ---
    {
      day: 1,
      customerKey: "pharma",
      category: categories.pharma,
      recipientIdx: 5,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnDongAnh,
      tripKey: "tPlanHnDel",
      status: ORDER_STATUSES.DELIVERY_SCHEDULED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 28,
      qty: 7,
      cod: 0,
      paid: false,
      notes: "Đã lên lịch chuyến giao sáng mai tại Đông Anh",
    },
    {
      day: 2,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 5,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnDongAnh,
      tripKey: "tPlanHnDel",
      status: ORDER_STATUSES.DELIVERY_SCHEDULED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 64,
      qty: 4,
      cod: 7_500_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      notes: "Kệ tivi và tủ giày đã sẵn sàng tại cửa xuất kho",
    },

    // --- STORED (4 orders currently IN_STOCK in warehouses!) ---
    {
      day: 2,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD7,
      tripKey: null,
      status: ORDER_STATUSES.STORED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 33,
      qty: 4,
      cod: 0,
      paid: false,
      invLocation: "Khu A - Kệ A2-04",
      invCondition: INVENTORY_CONDITIONS.GOOD,
      notes: "Đang lưu kho Cát Lái chờ ghép chuyến giao Q7",
    },
    {
      day: 3,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: null,
      status: ORDER_STATUSES.STORED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 78,
      qty: 15,
      cod: 6_100_000,
      paid: false,
      invLocation: "Khu B - Kệ B1-09",
      invCondition: INVENTORY_CONDITIONS.GOOD,
      notes: "Lưu kho Hòa Khánh chờ điều phối tạo chuyến",
    },
    {
      day: 1,
      customerKey: "pharma",
      category: categories.pharma,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnHoangMai,
      tripKey: null,
      status: ORDER_STATUSES.STORED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 21,
      qty: 6,
      cod: 0,
      paid: false,
      invLocation: "Khu Mát C - Kệ C1-02",
      invCondition: INVENTORY_CONDITIONS.GOOD,
      notes: "Bảo quản kho mát Gia Lâm, ưu tiên xuất chuyến sớm",
    },
    {
      day: 4,
      customerKey: "mech",
      category: categories.industrial,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: null,
      status: ORDER_STATUSES.STORED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 84,
      qty: 2,
      cod: 0,
      paid: false,
      invLocation: "Khu Kiểm Tra D - Ô D3-01",
      invCondition: INVENTORY_CONDITIONS.DAMAGED, // Damaged condition alert in Inventory UI!
      notes: "Vỏ thùng gỗ bị móp góc lúc nhập kho, đang chờ khách xác nhận đóng lại",
    },

    // --- PICKED_UP (2 orders on live pickup trip) ---
    {
      day: 0,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.pickupHcmShtp,
      tripKey: "tLiveHcmPickup",
      status: ORDER_STATUSES.PICKED_UP,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 25,
      qty: 4,
      cod: 0,
      paid: false,
      notes: "Tài xế đã lấy hàng tại Khu Công Nghệ Cao, đang về kho Cát Lái",
    },
    {
      day: 0,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 3,
      wh: warehouses.hcm,
      destWh: warehouses.dn,
      route: routes.pickupHcmShtp,
      tripKey: "tLiveHcmPickup",
      status: ORDER_STATUSES.PICKED_UP,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 41,
      qty: 5,
      cod: 0,
      paid: false,
      notes: "Đã gom kiện hàng xuất tuyến Đà Nẵng",
    },

    // --- PICKUP_SCHEDULED (2 orders on planned HCM pickup trip) ---
    {
      day: 0,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 4,
      wh: warehouses.hcm,
      destWh: warehouses.hn,
      route: routes.pickupHcmTanBinh,
      tripKey: "tPlanHcmPickup",
      status: ORDER_STATUSES.PICKUP_SCHEDULED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 36,
      qty: 10,
      cod: 0,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      notes: "Đã xếp xe gom hàng chiều nay tại Tân Bình",
    },
    {
      day: 0,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.pickupHcmTanBinh,
      tripKey: "tPlanHcmPickup",
      status: ORDER_STATUSES.PICKUP_SCHEDULED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 17,
      qty: 5,
      cod: 2_800_000,
      paid: false, // Pending VietQR payment!
      notes: "Chờ lấy hàng đợt chiều, khách đang chờ duyệt chuyển khoản VietQR",
    },

    // --- DRIVER_ASSIGNED (1 order on pending_assignment/planned flow) ---
    {
      day: 0,
      customerKey: "mech",
      category: categories.industrial,
      recipientIdx: 4,
      wh: warehouses.dn,
      destWh: warehouses.hn,
      route: routes.pickupDnHoaCam,
      tripKey: "tPendingDn",
      status: ORDER_STATUSES.DRIVER_ASSIGNED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 115,
      qty: 3,
      cod: 0,
      paid: false,
      notes: "Đã ghép chuyến gom hàng KCN Hòa Cầm, chờ phân bổ xe & tài xế",
    },

    // --- CREATED (2 fresh orders waiting for dispatchers!) ---
    {
      day: 0,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 4,
      wh: warehouses.hn,
      destWh: null,
      route: routes.pickupHnHaiBaTrung,
      tripKey: null,
      status: ORDER_STATUSES.CREATED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 46,
      qty: 3,
      cod: 5_100_000,
      paid: false, // Pending VietQR payment!
      notes: "Đơn mới tạo, chờ xác nhận thanh toán và điều phối lấy hàng",
    },
    {
      day: 0,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 0,
      wh: warehouses.dn,
      destWh: warehouses.hcm,
      route: routes.pickupDnHaiChau,
      tripKey: null,
      status: ORDER_STATUSES.CREATED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 58,
      qty: 12,
      cod: 0,
      paid: false,
      notes: "Yêu cầu lấy hàng trước 16h để kịp xe trục vào TP.HCM",
    },

    // --- FAILED (2 orders with FailureReason records) ---
    {
      day: 3,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 1,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.deliveryHcmD7,
      tripKey: "tCompHcmDel2",
      status: ORDER_STATUSES.FAILED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 16,
      qty: 4,
      cod: 3_400_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      deliveryAttempts: 2,
      failureType: FAILURE_REASON_TYPES.CUSTOMER_REJECTED,
      failureDesc:
        "Người nhận báo sai mẫu đặt hàng, từ chối nhận kiện và yêu cầu xác nhận lại với người gửi",
      notes: "Giao lần 2 thất bại, chờ khách xác nhận giao lại hoặc hoàn kho",
    },
    {
      day: 2,
      customerKey: "home",
      category: categories.home,
      recipientIdx: 5,
      wh: warehouses.hn,
      destWh: null,
      route: routes.deliveryHnDongAnh,
      tripKey: "tCompHnDel2",
      status: ORDER_STATUSES.FAILED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 39,
      qty: 2,
      cod: 4_300_000,
      paid: true,
      payMethod: PAYMENT_METHODS.WALLET_BALANCE,
      deliveryAttempts: 2,
      failureType: FAILURE_REASON_TYPES.WRONG_ADDRESS,
      failureDesc:
        "Địa chỉ kho nhận đã chuyển sang cổng phụ, không liên lạc được người nhận sau 3 cuộc gọi",
      notes: "Cần cập nhật lại số điện thoại và địa chỉ giao chính xác",
    },

    // --- RETURNED (1 order with FailureReason) ---
    {
      day: 5,
      customerKey: "coffee",
      category: categories.fmcg,
      recipientIdx: 3,
      wh: warehouses.dn,
      destWh: null,
      route: routes.deliveryDnSonTra,
      tripKey: "tCompDnDel1",
      status: ORDER_STATUSES.RETURNED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 32,
      qty: 6,
      cod: 2_900_000,
      paid: false,
      deliveryAttempts: 3,
      failureType: FAILURE_REASON_TYPES.DAMAGED,
      failureDesc:
        "2 thùng carton bị rách do mưa lớn lúc bốc dỡ, lập biên bản hoàn trả về người gửi",
      notes: "Đã hoàn hàng về kho khách và ghi nhận biên bản sự cố",
    },

    // --- CANCELLED (2 cancelled orders) ---
    {
      day: 6,
      customerKey: "fashion",
      category: categories.fashion,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.pickupHcmTanBinh,
      tripKey: null,
      status: ORDER_STATUSES.CANCELLED,
      serviceType: SERVICE_TYPES.STANDARD,
      weight: 14,
      qty: 3,
      cod: 1_800_000,
      paid: false, // Refunded back to wallet!
      notes: "Khách hủy đơn do đối tác đổi lịch nhập hàng sang tuần sau",
    },
    {
      day: 4,
      customerKey: "tech",
      category: categories.electronics,
      recipientIdx: 0,
      wh: warehouses.hcm,
      destWh: null,
      route: routes.pickupHcmShtp,
      tripKey: null,
      status: ORDER_STATUSES.CANCELLED,
      serviceType: SERVICE_TYPES.EXPRESS,
      weight: 20,
      qty: 2,
      cod: 0,
      paid: false,
      notes: "Hủy do tạo nhầm trùng mã đơn hàng",
    },
  ];

  const orderDocsToInsert = [];
  const tripOrderCountMap = new Map();

  orderBlueprints.forEach((bp, idx) => {
    const orderCode = `ORD-2026${String(idx + 1).padStart(4, "0")}`;
    const customer = customers[bp.customerKey];
    const sender = senderPresets[bp.customerKey];
    const recipient = recipients[bp.recipientIdx];
    const rate =
      bp.serviceType === SERVICE_TYPES.SAME_DAY
        ? shippingRates.sameDay
        : bp.serviceType === SERVICE_TYPES.EXPRESS
          ? shippingRates.express
          : shippingRates.standard;

    const pickupDistanceKm = bp.destWh ? 14 : 12;
    const deliveryDistanceKm = bp.destWh ? 16 : Math.max(8, Math.round(bp.route.distance));
    const totalDistanceKm = bp.destWh
      ? Math.round(bp.route.distance + pickupDistanceKm + deliveryDistanceKm)
      : pickupDistanceKm + deliveryDistanceKm;

    const pricing = calculateShippingPricing({
      rate,
      weightKg: bp.weight,
      distanceKm: totalDistanceKm,
      categoryId: bp.category._id,
      discountRate: customer.contractDiscountRate || 0,
    });

    const length = 50;
    const width = 40;
    const height = 35;
    const volume = computeVolumeCm3({
      length,
      width,
      height,
      quantity: bp.qty,
    });

    const createdAt = daysAgo(bp.day, -(idx % 3), (idx * 7) % 60);
    const trip = bp.tripKey ? trips[bp.tripKey] : null;
    if (trip) {
      tripOrderCountMap.set(
        String(trip._id),
        (tripOrderCountMap.get(String(trip._id)) || 0) + 1,
      );
    }

    const isDelivered = bp.status === ORDER_STATUSES.DELIVERED;
    const pickedUpAt = [
      ORDER_STATUSES.PICKED_UP,
      ORDER_STATUSES.STORED,
      ORDER_STATUSES.TRANSPORTING,
      ORDER_STATUSES.OUT_FOR_DELIVERY,
      ORDER_STATUSES.DELIVERY_SCHEDULED,
      ORDER_STATUSES.DELIVERED,
      ORDER_STATUSES.FAILED,
      ORDER_STATUSES.RETURNED,
    ].includes(bp.status)
      ? new Date(createdAt.getTime() + 2 * 3600 * 1000)
      : null;

    const deliveredAt = isDelivered
      ? trip?.actualEnd || new Date(createdAt.getTime() + 8 * 3600 * 1000)
      : null;

    const codCollected = isDelivered && bp.cod > 0;
    const codCollectedAmount = codCollected ? bp.cod : 0;
    const codRemittedAmount = codCollected && bp.codRemitted ? bp.cod : 0;

    const shippingFeePaid = Boolean(bp.paid);
    const shippingFeePaidAmount = shippingFeePaid ? pricing.shippingFee : 0;
    const paymentStatus = shippingFeePaid
      ? PAYMENT_STATUSES.COMPLETED
      : bp.status === ORDER_STATUSES.CANCELLED
        ? PAYMENT_STATUSES.REFUNDED
        : PAYMENT_STATUSES.PENDING;

    orderDocsToInsert.push({
      orderCode,
      customerId: customer._id,
      senderName: sender.senderName,
      senderPhone: sender.senderPhone,
      senderAddress: sender.senderAddress,
      pickupLocation: sender.pickupLocation,
      pickupDistanceKm,
      recipientName: recipient.name,
      recipientPhone: recipient.phone,
      recipientAddress: recipient.address,
      deliveryLocation: recipient.loc,
      deliveryDistanceKm,
      totalDistanceKm,
      goodCategory: bp.category._id,
      weight: bp.weight,
      length,
      width,
      height,
      volume,
      quantity: bp.qty,
      codAmount: bp.cod,
      codCollected,
      codCollectedAmount,
      codRemittedAmount,
      codSettled: Boolean(bp.codSettled),
      shippingFee: pricing.shippingFee,
      shippingFeeBeforeDiscount: pricing.shippingFeeBeforeDiscount,
      discountRateApplied: pricing.discountRateApplied,
      discountAmount: pricing.discountAmount,
      shippingFeePaid,
      shippingFeePaidAmount,
      totalAmount: pricing.shippingFee + bp.cod,
      routeId: bp.route._id,
      warehouseId: bp.wh._id,
      destinationWarehouseId: bp.destWh ? bp.destWh._id : null,
      tripId: trip ? trip._id : null,
      type: bp.serviceType,
      shippingMode: bp.shippingMode || SHIPPING_MODES.CONSOLIDATED,
      paymentTerms: customer.defaultPaymentTerms,
      status: bp.status,
      deliveryAttempts:
        bp.deliveryAttempts ?? (isDelivered ? 1 : 0),
      paymentStatus,
      paymentMethod: bp.payMethod || null,
      paymentTime: shippingFeePaid
        ? new Date(createdAt.getTime() + 30 * 60 * 1000)
        : null,
      notes: bp.notes || "",
      podImageUrl: isDelivered
        ? buildPlaceholderUrl(`POD ${orderCode}`, "dcfce7", "166534")
        : null,
      recipientReceivedName: isDelivered ? recipient.name : null,
      deliveredAt,
      pickedUpAt,
      isFeedbacked: false,
      createdAt,
      updatedAt: deliveredAt || pickedUpAt || createdAt,
    });
  });

  const insertedOrders = await Order.insertMany(orderDocsToInsert);

  // Sync Trip.totalOrder accurately
  await Promise.all(
    Array.from(tripOrderCountMap.entries()).map(([tripId, totalOrder]) =>
      Trip.updateOne({ _id: tripId }, { $set: { totalOrder } }),
    ),
  );

  // =========================================================================
  // 3. ORDER TRACKING LOGS, INVENTORY, RECEIPTS, ISSUES, FAILURE REASONS
  // =========================================================================
  const orderTrackingDocs = [];
  const inventoryDocs = [];
  const receiptDocs = [];
  const issueDocs = [];
  const failureDocs = [];

  let receiptSeq = 1;
  let issueSeq = 1;

  const getStaffUserByWarehouse = (whId) => {
    if (String(whId) === String(warehouses.hcm._id)) return users.staffHcm;
    if (String(whId) === String(warehouses.dn._id)) return users.staffDn;
    return users.staffHn;
  };

  const getDispatcherUserByWarehouse = (whId) => {
    if (String(whId) === String(warehouses.hcm._id)) return users.dispatcherHcm;
    if (String(whId) === String(warehouses.dn._id)) return users.dispatcherDn;
    return users.dispatcherHn;
  };

  const getDriverUserByTrip = (tripId) => {
    if (!tripId) return users.driver1;
    const spec = tripSpecs.find(
      (_, idx) => String(insertedTrips[idx]._id) === String(tripId),
    );
    return spec?.driverUser || users.driver1;
  };

  insertedOrders.forEach((order, idx) => {
    const bp = orderBlueprints[idx];
    const customerUser = users[
      bp.customerKey === "tech"
        ? "customerTech"
        : bp.customerKey === "fashion"
          ? "customerFashion"
          : bp.customerKey === "coffee"
            ? "customerCoffee"
            : bp.customerKey === "pharma"
              ? "customerPharma"
              : bp.customerKey === "home"
                ? "customerHome"
                : "customerMech"
    ];
    const dispatcherUser = getDispatcherUserByWarehouse(order.warehouseId);
    const staffUser = getStaffUserByWarehouse(order.warehouseId);
    const driverUser = getDriverUserByTrip(order.tripId);

    const t0 = order.createdAt.getTime();
    const pushLog = (status, offsetHours, loc, address, notes, changedBy) => {
      const ts = new Date(t0 + offsetHours * 3600 * 1000);
      orderTrackingDocs.push({
        orderId: order._id,
        tripId: order.tripId || null,
        status,
        latitude: loc.latitude,
        longitude: loc.longitude,
        address,
        notes,
        changedBy: changedBy._id,
        createdAt: ts,
        updatedAt: ts,
      });
    };

    // Every order starts with CREATED
    pushLog(
      ORDER_STATUSES.CREATED,
      0,
      order.pickupLocation,
      order.senderAddress,
      "Khách hàng tạo đơn vận chuyển mới",
      customerUser,
    );

    if (order.status === ORDER_STATUSES.CANCELLED) {
      pushLog(
        ORDER_STATUSES.CANCELLED,
        0.8,
        order.pickupLocation,
        order.senderAddress,
        order.notes || "Đơn hàng đã bị hủy",
        customerUser,
      );
      return;
    }

    if (order.status === ORDER_STATUSES.CREATED) {
      return;
    }

    pushLog(
      ORDER_STATUSES.DRIVER_ASSIGNED,
      0.5,
      order.pickupLocation,
      order.senderAddress,
      "Điều phối viên đã gán chuyến lấy hàng",
      dispatcherUser,
    );

    if (order.status === ORDER_STATUSES.DRIVER_ASSIGNED) {
      return;
    }

    pushLog(
      ORDER_STATUSES.PICKUP_SCHEDULED,
      1,
      order.pickupLocation,
      order.senderAddress,
      "Đã lên lịch lấy hàng tại điểm gửi",
      dispatcherUser,
    );

    if (order.status === ORDER_STATUSES.PICKUP_SCHEDULED) {
      return;
    }

    pushLog(
      ORDER_STATUSES.PICKED_UP,
      2,
      order.pickupLocation,
      order.senderAddress,
      "Tài xế đã nhận đủ kiện hàng tại điểm gửi",
      driverUser,
    );

    if (order.status === ORDER_STATUSES.PICKED_UP) {
      return;
    }

    // Consolidated orders go through warehouse (Receipt + Inventory)
    const isDirect = order.shippingMode === SHIPPING_MODES.DIRECT;
    const whDoc = warehouses.all.find(
      (w) => String(w._id) === String(order.warehouseId),
    );

    if (!isDirect) {
      const receivedAt = new Date(t0 + 3.5 * 3600 * 1000);
      pushLog(
        ORDER_STATUSES.STORED,
        3.5,
        { latitude: whDoc.latitude, longitude: whDoc.longitude },
        whDoc.warehouseAddress,
        `Hàng đã nhập kho ${whDoc.warehouseName}`,
        staffUser,
      );

      const isStillInStock = order.status === ORDER_STATUSES.STORED;
      receiptDocs.push({
        orderId: order._id,
        goodsCategoryId: order.goodCategory,
        warehouseId: order.warehouseId,
        previousWarehouseId: null,
        previousOrderStatus: ORDER_STATUSES.PICKED_UP,
        receivedBy: staffUser._id,
        quantity: order.quantity,
        condition: bp.invCondition || INVENTORY_CONDITIONS.GOOD,
        receivedAt,
        receiptCode: `RC-2026${String(receiptSeq++).padStart(4, "0")}`,
        status: RECEIPT_STATUSES.COMPLETED,
        note: `Nhập kho kiện hàng đơn ${order.orderCode}`,
        createdAt: receivedAt,
        updatedAt: receivedAt,
      });

      inventoryDocs.push({
        warehouseId: order.warehouseId,
        orderId: order._id,
        goodsCategoryId: order.goodCategory,
        quantity: order.quantity,
        location:
          bp.invLocation ||
          `Khu ${["A", "B", "C"][idx % 3]} - Kệ ${(idx % 6) + 1}-0${(idx % 5) + 1}`,
        status: isStillInStock
          ? INVENTORY_STATUSES.IN_STOCK
          : INVENTORY_STATUSES.ISSUED,
        condition: bp.invCondition || INVENTORY_CONDITIONS.GOOD,
        createdAt: receivedAt,
        updatedAt: isStillInStock
          ? receivedAt
          : new Date(t0 + 5 * 3600 * 1000),
      });

      if (isStillInStock) {
        return;
      }

      // Issued out of warehouse onto a trip
      if (order.tripId) {
        const issuedAt = new Date(t0 + 5 * 3600 * 1000);
        issueDocs.push({
          orderId: order._id,
          goodsCategoryId: order.goodCategory,
          warehouseId: order.warehouseId,
          tripId: order.tripId,
          issuedBy: staffUser._id,
          quantity: order.quantity,
          issuedAt,
          status: ISSUE_STATUSES.COMPLETED,
          issueCode: `IS-2026${String(issueSeq++).padStart(4, "0")}`,
          note: `Xuất kho lên xe giao hàng cho đơn ${order.orderCode}`,
          createdAt: issuedAt,
          updatedAt: issuedAt,
        });
      }
    }

    if (order.status === ORDER_STATUSES.DELIVERY_SCHEDULED) {
      pushLog(
        ORDER_STATUSES.DELIVERY_SCHEDULED,
        5.5,
        { latitude: whDoc.latitude, longitude: whDoc.longitude },
        whDoc.warehouseAddress,
        "Đã xếp lịch giao hàng cho chuyến kế tiếp",
        dispatcherUser,
      );
      return;
    }

    if (order.status === ORDER_STATUSES.TRANSPORTING) {
      pushLog(
        ORDER_STATUSES.TRANSPORTING,
        6,
        { latitude: whDoc.latitude, longitude: whDoc.longitude },
        "Đang trung chuyển liên kho trên tuyến trục",
        "Kiện hàng đang vận chuyển giữa các kho vùng",
        driverUser,
      );
      return;
    }

    pushLog(
      ORDER_STATUSES.OUT_FOR_DELIVERY,
      6.5,
      order.deliveryLocation,
      order.recipientAddress,
      "Tài xế đang trên đường giao hàng đến người nhận",
      driverUser,
    );

    if (order.status === ORDER_STATUSES.OUT_FOR_DELIVERY) {
      return;
    }

    if (order.status === ORDER_STATUSES.DELIVERED) {
      pushLog(
        ORDER_STATUSES.DELIVERED,
        8,
        order.deliveryLocation,
        order.recipientAddress,
        `Giao thành công - Người nhận: ${order.recipientReceivedName}`,
        driverUser,
      );
      return;
    }

    if (
      order.status === ORDER_STATUSES.FAILED ||
      order.status === ORDER_STATUSES.RETURNED
    ) {
      const failTs = new Date(t0 + 8 * 3600 * 1000);
      pushLog(
        ORDER_STATUSES.FAILED,
        8,
        order.deliveryLocation,
        order.recipientAddress,
        bp.failureDesc,
        driverUser,
      );

      failureDocs.push({
        orderId: order._id,
        tripId: order.tripId,
        failureReasonType: bp.failureType,
        failureReasonDescription: bp.failureDesc,
        reportedBy: driverUser._id,
        latitude: order.deliveryLocation.latitude,
        longitude: order.deliveryLocation.longitude,
        address: order.recipientAddress,
        createdAt: failTs,
        updatedAt: failTs,
      });

      if (order.status === ORDER_STATUSES.RETURNED) {
        pushLog(
          ORDER_STATUSES.RETURNED,
          12,
          order.pickupLocation,
          order.senderAddress,
          "Đã hoàn trả kiện hàng về điểm gửi ban đầu",
          driverUser,
        );
      }
    }
  });

  // Add 1 cancelled receipt and 1 cancelled issue for warehouse history UI variety
  const sampleStoredOrder = insertedOrders.find(
    (o) => o.status === ORDER_STATUSES.STORED,
  );
  if (sampleStoredOrder) {
    receiptDocs.push({
      orderId: sampleStoredOrder._id,
      goodsCategoryId: sampleStoredOrder.goodCategory,
      warehouseId: sampleStoredOrder.warehouseId,
      previousWarehouseId: null,
      previousOrderStatus: ORDER_STATUSES.PICKED_UP,
      receivedBy: users.staffHcm._id,
      quantity: sampleStoredOrder.quantity,
      condition: INVENTORY_CONDITIONS.GOOD,
      receivedAt: daysAgo(2, -1),
      receiptCode: `RC-2026${String(receiptSeq++).padStart(4, "0")}`,
      status: RECEIPT_STATUSES.CANCELLED,
      note: "Hủy phiếu nhập tạo nhầm vị trí kệ, đã lập lại phiếu mới",
      createdAt: daysAgo(2, -1),
      updatedAt: daysAgo(2, 0),
    });
  }

  const sampleDeliveredOrder = insertedOrders.find(
    (o) => o.status === ORDER_STATUSES.DELIVERED && o.tripId,
  );
  if (sampleDeliveredOrder) {
    issueDocs.push({
      orderId: sampleDeliveredOrder._id,
      goodsCategoryId: sampleDeliveredOrder.goodCategory,
      warehouseId: sampleDeliveredOrder.warehouseId,
      tripId: sampleDeliveredOrder.tripId,
      issuedBy: users.staffHcm._id,
      quantity: sampleDeliveredOrder.quantity,
      issuedAt: daysAgo(13, -1),
      status: ISSUE_STATUSES.CANCELLED,
      issueCode: `IS-2026${String(issueSeq++).padStart(4, "0")}`,
      note: "Hủy phiếu xuất nhầm mã chuyến, đã xuất lại theo đúng chuyến",
      createdAt: daysAgo(13, -1),
      updatedAt: daysAgo(13, 0),
    });
  }

  await Promise.all([
    OrderTrackingLog.insertMany(orderTrackingDocs),
    Inventory.insertMany(inventoryDocs),
    WarehouseReceipt.insertMany(receiptDocs),
    WarehouseIssue.insertMany(issueDocs),
    FailureReason.insertMany(failureDocs),
  ]);

  // =========================================================================
  // 4. FEEDBACKS (12 feedbacks on delivered orders + sync Driver rating & Order.isFeedbacked)
  // =========================================================================
  const deliveredOrders = insertedOrders.filter(
    (o) => o.status === ORDER_STATUSES.DELIVERED && o.tripId,
  );

  const feedbackTemplates = [
    {
      rating: 5,
      tags: ["Giao đúng hẹn", "Hàng nguyên vẹn", "Tài xế thân thiện"],
      comment:
        "Tài xế gọi trước rất lịch sự, hỗ trợ bốc xếp hàng điện tử cẩn thận vào tận kho.",
      driverResponse:
        "Cảm ơn quý khách đã tin tưởng dịch vụ Movra, rất hân hạnh được phục vụ!",
      status: "visible",
    },
    {
      rating: 5,
      tags: ["Giao đúng hẹn", "Đóng gói an toàn"],
      comment:
        "Đối soát COD nhanh, hàng thời trang giao đến cửa hàng sạch sẽ nguyên kiện.",
      driverResponse: "Cảm ơn quý khách nhiều ạ!",
      status: "visible",
    },
    {
      rating: 4,
      tags: ["Hàng nguyên vẹn", "Chuyên nghiệp"],
      comment:
        "Tuyến liên tỉnh HCM - Đà Nẵng ổn định, cập nhật tracking khá chi tiết.",
      driverResponse: null,
      status: "visible",
    },
    {
      rating: 5,
      tags: ["Giao đúng hẹn", "Hỗ trợ nhiệt tình"],
      comment: "Giao cà phê số lượng lớn đúng khung giờ mở cửa quán.",
      driverResponse: "Cảm ơn quý công ty đã đánh giá 5 sao!",
      status: "visible",
    },
    {
      rating: 4,
      tags: ["Hàng nguyên vẹn"],
      comment:
        "Hàng cơ khí nặng nhưng vận chuyển rất chắc chắn, chỉ trễ khoảng 20 phút do kẹt xe.",
      driverResponse:
        "Xin lỗi quý khách vì sự chậm trễ do kẹt xe, chúng tôi sẽ chủ động hơn.",
      status: "visible",
    },
    {
      rating: 5,
      tags: ["Giao đúng hẹn", "Bảo quản tốt", "Chuyên nghiệp"],
      comment:
        "Rất hài lòng với quy trình giao dược phẩm, nhiệt độ và chứng từ đầy đủ.",
      driverResponse: null,
      status: "visible",
    },
    {
      rating: 5,
      tags: ["Hàng nguyên vẹn", "Tài xế thân thiện"],
      comment: "Đồ gia dụng dễ vỡ không bị trầy xước, tài xế hỗ trợ kiểm hàng kỹ.",
      driverResponse: "Cảm ơn quý khách đã ủng hộ Movra!",
      status: "visible",
    },
    {
      rating: 5,
      tags: ["Giao hỏa tốc", "Đúng cam kết"],
      comment: "Giao hỏa tốc VSIP Bình Dương trong 3 tiếng, kịp tiến độ dây chuyền.",
      driverResponse: null,
      status: "visible",
    },
    {
      rating: 3,
      tags: ["Chậm hơn dự kiến"],
      comment:
        "Hàng nguyên vẹn nhưng giao chậm hơn khung giờ hẹn khoảng 1 tiếng.",
      driverResponse:
        "Thành thật xin lỗi quý khách, chúng tôi đã rút kinh nghiệm điều phối tuyến này.",
      status: "visible",
    },
    {
      rating: 5,
      tags: ["Giao đúng hẹn", "Chuyên nghiệp"],
      comment: "Tuyến Đà Nẵng - Hà Nội đúng lịch, chứng từ bàn giao rõ ràng.",
      driverResponse: null,
      status: "visible",
    },
    {
      rating: 4,
      tags: ["Tài xế thân thiện", "Hàng nguyên vẹn"],
      comment: "Dịch vụ tốt, sẽ tiếp tục sử dụng cho các đơn hàng tháng tới.",
      driverResponse: null,
      status: "visible",
    },
    {
      rating: 2,
      tags: ["Liên hệ chậm"],
      comment: "Tài xế không gọi trước khi tới cổng kho nên phải chờ bốc hàng.",
      driverResponse: null,
      status: "hidden", // 1 hidden feedback for admin moderation filter
    },
  ];

  const feedbackDocsToInsert = [];
  const driverRatings = new Map();

  feedbackTemplates.forEach((tpl, idx) => {
    const order = deliveredOrders[idx];
    if (!order) return;
    const trip = insertedTrips.find(
      (t) => String(t._id) === String(order.tripId),
    );
    const driverId = trip?.driverId || null;
    const fbTime = new Date(
      (order.deliveredAt || order.createdAt).getTime() + 2 * 3600 * 1000,
    );

    feedbackDocsToInsert.push({
      orderId: order._id,
      customerId: order.customerId,
      driverId,
      tripId: order.tripId,
      warehouseId: order.warehouseId,
      rating: tpl.rating,
      tags: tpl.tags,
      comment: tpl.comment,
      driverResponse: tpl.driverResponse,
      status: tpl.status,
      createdAt: fbTime,
      updatedAt: fbTime,
    });

    if (driverId && tpl.status === "visible") {
      const key = String(driverId);
      const bucket = driverRatings.get(key) || { sum: 0, count: 0 };
      bucket.sum += tpl.rating;
      bucket.count += 1;
      driverRatings.set(key, bucket);
    }
  });

  const feedbacks = await Feedback.insertMany(feedbackDocsToInsert);

  // Mark orders as feedbacked & sync Driver rating / totalReviews
  await Promise.all([
    Order.updateMany(
      { _id: { $in: feedbacks.map((f) => f.orderId) } },
      { $set: { isFeedbacked: true } },
    ),
    ...Array.from(driverRatings.entries()).map(([driverId, stats]) =>
      Driver.updateOne(
        { _id: driverId },
        {
          $set: {
            rating: Number((stats.sum / stats.count).toFixed(2)),
            totalReviews: stats.count,
          },
        },
      ),
    ),
  ]);

  // Sync Customer.totalSpent and Customer.lastPurchaseDate from delivered orders
  const customerSpendMap = new Map();
  deliveredOrders.forEach((order) => {
    const key = String(order.customerId);
    const entry = customerSpendMap.get(key) || {
      totalSpent: 0,
      lastPurchaseDate: null,
    };
    entry.totalSpent += order.shippingFee;
    const d = order.deliveredAt || order.createdAt;
    if (!entry.lastPurchaseDate || d > entry.lastPurchaseDate) {
      entry.lastPurchaseDate = d;
    }
    customerSpendMap.set(key, entry);
  });

  await Promise.all(
    Array.from(customerSpendMap.entries()).map(([customerId, stats]) =>
      Customer.updateOne(
        { _id: customerId },
        {
          $set: {
            totalSpent: stats.totalSpent,
            lastPurchaseDate: stats.lastPurchaseDate,
          },
        },
      ),
    ),
  );

  return {
    trips,
    orders: insertedOrders,
    feedbacks,
    failureReasons: failureDocs,
    counts: {
      trips: insertedTrips.length,
      orders: insertedOrders.length,
      orderTrackingLogs: orderTrackingDocs.length,
      inventory: inventoryDocs.length,
      receipts: receiptDocs.length,
      issues: issueDocs.length,
      feedbacks: feedbacks.length,
      failureReasons: failureDocs.length,
      tripExpenses: tripExpenseDocs.length,
      vehicleUsageLogs: usageLogDocs.length,
    },
  };
};
