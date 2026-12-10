# Business Rules — Order, Pricing, Routing & Dispatch

This document covers the operational lifecycle of orders, shipping fee calculation, multi-stage routing, trip dispatch, capacity checks, failure handling, and customer addresses.

---

## 1. Order Lifecycle & State Machine

### 1.1. Order Statuses ([`constants/orderStatuses.js`](../../backend/src/constants/orderStatuses.js))

12 statuses: `created`, `driver_assigned`, `pickup_scheduled`, `picked_up`, `stored`, `transporting`, `out_for_delivery`, `delivery_scheduled`, `delivered`, `failed`, `returned`, `cancelled`.

```mermaid
stateDiagram-v2
    [*] --> created : POST /orders
    created --> driver_assigned : Assign to planned trip / assignFleet
    created --> cancelled : POST /orders/:id/cancel
    driver_assigned --> pickup_scheduled : Tracking log
    driver_assigned --> picked_up : POST /orders/:id/pickup
    driver_assigned --> failed : FailureReason / Tracking log
    driver_assigned --> cancelled : Cancel
    pickup_scheduled --> picked_up : POST /orders/:id/pickup
    pickup_scheduled --> failed : FailureReason / Tracking log
    pickup_scheduled --> cancelled : Cancel
    picked_up --> stored : Warehouse Receipt (consolidated)
    picked_up --> transporting : Direct / Tracking log
    picked_up --> out_for_delivery : Direct / Tracking log
    picked_up --> delivered : POST /orders/:id/delivered
    stored --> transporting : Warehouse Issue (transfer trip)
    stored --> out_for_delivery : Warehouse Issue (delivery trip)
    transporting --> stored : Destination Warehouse Receipt
    transporting --> out_for_delivery : Tracking log
    transporting --> delivered : POST /orders/:id/delivered
    transporting --> failed : FailureReason / Tracking log
    out_for_delivery --> delivery_scheduled : Tracking log
    out_for_delivery --> delivered : POST /orders/:id/delivered
    out_for_delivery --> failed : FailureReason / Tracking log
    delivery_scheduled --> out_for_delivery : Tracking log
    delivery_scheduled --> delivered : POST /orders/:id/delivered
    delivery_scheduled --> failed : FailureReason / Tracking log
    failed --> returned : FailureReason (attempts >= 3, non-pickup)
    failed --> created : Trip completion / unassign (pickup)
    failed --> stored : Trip completion / unassign (non-direct)
    delivered --> [*]
    returned --> [*]
    cancelled --> [*]
```

### 1.2. Guards on Manual Tracking Logs (`POST /orders/:orderId/tracking-logs`)

- Allowed transitions follow `TRACKING_STATUS_TRANSITIONS` (`same-status` logging is always permitted without error).
- **Direct transitions to `stored` are blocked (`400`)** — must go through `POST /receipts`.
- **Direct transitions to `picked_up` are blocked (`400`)** — must go through `POST /orders/:orderId/pickup`.
- **`delivered`, `cancelled`, and `returned`** cannot be set through manual tracking logs (dedicated workflows only).
- If `tripId` is supplied, it must match `order.tripId`.

### 1.3. Dedicated Order Operations

- **Create (`POST /orders` — `admin`, `customer`, `Idempotency-Key` required):**
  - Initializes `status: "created"`, `deliveryAttempts: 0`, `paymentStatus: "pending"`, `totalAmount = shippingFee + codAmount`, code `ORD-`.
  - Does **not** charge the customer wallet at creation; if `paymentTerms !== "immediate"`, validates B2B credit limit inside the transaction (see [`billing-and-b2b.md`](./billing-and-b2b.md)).
- **Pickup Confirmation (`POST /orders/:orderId/pickup` — `admin`, `dispatcher`, `driver`):**
  - Requires order on an **`in_progress`** `pickup` or `direct` trip with `order.status ∈ ["driver_assigned", "pickup_scheduled"]`.
  - `outcome: "picked_up"` → sets `status = "picked_up"`, `pickedUpAt = now` (if unset), resets `deliveryAttempts = 0`.
  - `outcome: "failed"` → requires non-empty `notes`; **does not change `order.status`**, does not increment `deliveryAttempts`, writes an `OrderTrackingLog` (`"Lấy hàng thất bại: <notes>"`), and emits a `PICKUP_FAILED` notification.
- **Delivery Confirmation (`POST /orders/:orderId/delivered` — `admin`, `dispatcher`, `driver`):**
  - Deliverable statuses: `delivery_scheduled`, `transporting`, `out_for_delivery`, `picked_up`.
  - **COD enforcement:** If `codAmount > 0` and not already fully collected (`codCollected && codCollectedAmount >= codAmount`), `codCollectedAmount` is required and must strictly equal `codAmount`; marks `codCollected = true`.
  - **POD image:** Optional multipart field `podImage` (5 MB max, JPEG/PNG/WebP with magic-byte verification in `upload.middleware.js`) or `podImageUrl` string (uploaded file takes precedence).
  - Increments `customer.totalSpent += shippingFee`, updates `customer.lastPurchaseDate`, logs `delivered`, and emits `ORDER_UPDATE` + `FEEDBACK_REQUEST` notifications.
- **Cancel (`POST /orders/:orderId/cancel` — `admin`, `dispatcher`, `customer`):**
  - Allowed **only** in `CANCELLABLE_ORDER_STATUSES`: `created`, `driver_assigned`, `pickup_scheduled`.
  - Sets `status = "cancelled"`, `tripId = null`, syncs old trip's `totalOrder`.
  - If `paymentMethod === "wallet_balance"`, refunds `clamp(paidAmount, 0, shippingFee)` to `customer.walletBalance`, writes a `WalletTransaction` (`refund`/`credit`/`success`), and resets `shippingFeePaid = false`, `shippingFeePaidAmount = 0`.
- **Soft Delete (`DELETE /orders/:orderId` — `admin`, `dispatcher`):**
  - Allowed **only** when `status === "created"`. Sets `deletedAt = now`, refunds wallet-paid shipping fee if any, and syncs `trip.totalOrder`.
- **Update Locks (`PATCH /orders/:orderId`):**
  - Direct `tripId` edits are blocked (`400`); dispatchers cannot edit `warehouseId` (`403`).
  - On `delivered`/`returned`/`cancelled`, core cargo/route/address fields are locked.
  - **Financial locks (`409`):** `codAmount` is locked once `codCollectedAmount > 0 || codRemittedAmount > 0`; `customerId` is locked once COD is collected/remitted or `codSettled`; all `SETTLEMENT_SENSITIVE_ORDER_FIELDS` (`customerId`, `codAmount`, `codCollected`, `codCollectedAmount`, `codRemittedAmount`, `shippingFee`, `shippingFeePaid`, `shippingFeePaidAmount`) are locked once `codSettled === true`.

---

## 2. Pricing, Volumetric Weight & Capacity Conversion

### 2.1. Units & Constants ([`constants/pricingUnits.js`](../../backend/src/constants/pricingUnits.js), [`defaultShippingRate.js`](../../backend/src/constants/defaultShippingRate.js))

- **Package dimensions (`length`, `width`, `height`):** `cm`
- **Package weight (`weight`):** `kg` per unit
- **Stored order volume (`order.volume`):** **`cm³` per unit** (`Number((L × W × H).toFixed(2))`)
- **Vehicle capacity (`vehicle.capacityWeight` / `capacityVolume`):** **`kg`** / **`m³`**
- **Conversion constants:** `KG_PER_TON = 1000`, `VOLUMETRIC_WEIGHT_DIVISOR_CM3 = 3000`, `CM3_PER_M3 = 1_000_000`
- **Modes & Services:** `shippingMode`: `consolidated` (default, LTL) | `direct` (FTL); `serviceType`: `standard` (default) | `express` | `same_day`.

If no active `ShippingRate` exists in MongoDB for the requested `serviceType`, the pricing service falls back to `DEFAULT_RATES_BY_SERVICE_TYPE`:

| `serviceType` | `basePrice` (VND) | `baseWeight` (kg) | `extraWeightPrice` (VND/ton) | `baseDistance` (km) | `extraDistancePrice` (VND/km) |
| :------------ | :---------------: | :---------------: | :--------------------------: | :-----------------: | :---------------------------: |
| `standard`    |       3,000       |       1,000       |            3,000             |          1          |             3,000             |
| `express`     |       4,500       |       1,000       |            5,000             |          1          |             5,000             |
| `same_day`    |       6,500       |       1,000       |            7,000             |          1          |             7,000             |

### 2.2. Fee Formula ([`pricing.service.js`](../../backend/src/modules/pricing/pricing.service.js), [`discount.util.js`](../../backend/src/utils/discount.util.js))

1. `volumetricWeight = Number((((length × width × height) / 3000) × quantity).toFixed(2))` (kg)
2. `totalWeight = weight × quantity` (kg)
3. `billableWeight = Math.max(totalWeight, volumetricWeight)` (kg)
4. `extraWeightTons = Math.ceil(Math.max(0, billableWeight - rate.baseWeight) / 1000)`
5. `weightFee = extraWeightTons × rate.extraWeightPrice`
6. `distanceFee = Math.ceil(Math.max(0, distance - rate.baseDistance)) × rate.extraDistancePrice`
7. `subTotal = rate.basePrice + weightFee + distanceFee`
8. **Category surcharge** (if `goodsCategoryId` matches `rate.categorySurcharges`):
   `surchargeAmount = (surchargeFixed || 0) + (subTotal × (surchargePercentage || 0)) / 100`
9. `shippingFeeBeforeDiscount = Math.round(subTotal + surchargeAmount)`
10. **Contract discount (`applyContractDiscount`):**
    - `discountRate = clamp(customer.contractDiscountRate || 0, 0, 100)`
    - `discountAmount = Math.min(grossAmount, Math.max(0, Math.round((grossAmount × discountRate) / 100)))`
    - `shippingFee = grossAmount - discountAmount`

### 2.3. Critical Gotcha — `cm³` ↔ `m³` Capacity Check ([`orderAssignment.service.js`](../../backend/src/modules/order/orderAssignment.service.js))

When assigning orders to a trip (or assigning/reassigning a vehicle to a trip), `assertTripCapacity` sums existing non-deleted orders plus candidate orders:

- `totalWeight = existingWeight + (order.weight × order.quantity)` (kg) → compared against `vehicle.capacityWeight` (kg).
- `totalVolumeCm3 = existingVolumeCm3 + (order.volume × order.quantity)` (cm³) → converted via **`totalVolumeM3 = totalVolumeCm3 / 1_000_000`** → compared against `vehicle.capacityVolume` (m³).
- Throws `400` if either limit is exceeded (skipped if vehicle has no positive capacity configured).

---

## 3. Multi-Stage Routing & Routes

### 3.1. Distance & Multi-Stage Routing ([`routing.helper.js`](../../backend/src/modules/route/routing.helper.js), [`distance.util.js`](../../backend/src/utils/distance.util.js))

- **Nearest warehouse lookup:** uses Haversine across all active warehouses (`warehouseService.getNearestActiveWarehouse`).
- **Driving distance:** uses TrackAsia Directions v2 (`mode=truck`, 5-minute in-memory FIFO cache up to 1,000 entries); falls back to `Haversine × 1.3` on error/missing key, and forces pure Haversine under `NODE_ENV=test`. All leg distances are rounded to 2 decimals.
- **Customers cannot specify `routeId` manually (`400`).**
- **`direct` mode:** `routeId` forbidden (`400`); `destinationWarehouseId = null`; `totalDistanceKm = drivingDistance(pickup, delivery)`.
- **`consolidated` mode (auto-routing with pickup & delivery GPS):**
  - Resolves origin warehouse (explicit or nearest active to pickup) and destination warehouse (nearest active to delivery).
  - Same warehouse → `routeId = null`, `routeDistanceKm = 0`, `totalDistanceKm = round(pickupDistanceKm + deliveryDistanceKm)`.
  - Different warehouses → requires an active `warehouse_to_warehouse` route between them (`400 ROUTE_NOT_SUPPORTED` if none exists); `totalDistanceKm = round(pickupDistanceKm + route.distance + deliveryDistanceKm)`.

### 3.2. Route Rules ([`route.service.js`](../../backend/src/modules/route/route.service.js))

- 4 auto-derived `ROUTE_TYPES`: `warehouse_to_warehouse`, `point_to_warehouse`, `warehouse_to_point`, `point_to_point`.
- `routeKey = "${originKey}|${destinationKey}"` (`wh:<id>` or 4-decimal `pt:<lat>,<lng>`). Identical endpoints (`400`) and non-positive distance (`400`) are rejected.
- Re-creating an `inactive` or soft-deleted duplicate route reactivates/reuses it; an active duplicate throws `409` (with `error.routeId`).
- **Dispatcher restriction:** forbidden (`403`) from creating/editing/changing status of `warehouse_to_warehouse` routes; strictly scoped to `responsibleWarehouseId === user.warehouseId`.
- Routes referenced by any non-deleted `Trip` or `Order` cannot be updated or deleted (`400`).

---

## 4. Trip Dispatch, Fleet Assignment & Tracking

### 4.1. Trip Types & Route Alignment ([`trip.access.js`](../../backend/src/modules/trip/trip.access.js))

All trips require an **active** `routeId` with `route.responsibleWarehouseId === trip.warehouseId`:

| `trip.type`          | Required `route.routeType` | Required Warehouse Alignment                        | Allowed Orders on `assign-trip`                                                                                                                                                            |
| :------------------- | :------------------------- | :-------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pickup`             | `point_to_warehouse`       | `route.destinationWarehouseId === trip.warehouseId` | Non-`direct` orders in `created` / `driver_assigned` / `pickup_scheduled`                                                                                                                  |
| `delivery` (default) | `warehouse_to_point`       | `route.originWarehouseId === trip.warehouseId`      | Non-`direct` `stored` orders (blocks if `order.destinationWarehouseId` differs from `trip.warehouseId`)                                                                                    |
| `transfer`           | `warehouse_to_warehouse`   | `route.originWarehouseId === trip.warehouseId`      | Non-`direct` `stored` orders with `order.routeId === trip.routeId`                                                                                                                         |
| `direct`             | `point_to_point`           | _(no fixed warehouse endpoint)_                     | Single `direct` order (`totalOrder === 0`) in pickup-assignable status; pickup & delivery GPS must each be within `0.1` km (`DIRECT_ROUTE_MATCH_TOLERANCE_KM`) of route origin/destination |

### 4.2. Trip Statuses & Tracking Lifecycle ([`tripStatuses.js`](../../backend/src/constants/tripStatuses.js), [`tripTrackingLog.service.js`](../../backend/src/modules/trip/tripTrackingLog.service.js))

- **Trip statuses (5):** `pending_assignment` (initial on create, `driverId=null, vehicleId=null`, code `TRIP-`) → `planned` (via `assign-fleet`) → `in_progress` → `completed` / `cancelled`.
- **Assignable statuses:** `pending_assignment`, `planned`.
- **Tracking log transitions (`POST /trips/:tripId/tracking`):**
  - `pending_assignment` → `cancelled`
  - `planned` → `departed`, `cancelled`
  - `departed` → `in_progress`, `arrived_destination`, `incident`, `cancelled`
  - `in_progress` / `arrived_destination` / `incident` → `in_progress`, `arrived_destination`, `incident`, `cancelled` (plus `completed` from `in_progress` or `arrived_destination`)
- **Automated side effects inside transaction:**
  - **`departed`**: verifies driver `active` with non-expired license; transitions trip `planned → in_progress`; sets `actualStart`; opens a `VehicleUsageLog` (if none exists) and sets `vehicle.status = "in_use"`.
  - **`completed`**: blocks (`400`) if any unfinished orders remain on the trip; detaches & transitions `failed`/`returned` orders (see Section 5.2); sets `trip.status = "completed"`, `actualEnd = now`; closes open `VehicleUsageLog` (`endOdo = odometerReading ?? Math.max(startOdo, currentOdometer, startOdo + totalDistance)`) and sets `vehicle.status = "available"`.
  - **`cancelled`**: blocks `direct` trip cancellation if any order already has `pickedUpAt` or is in `[picked_up, out_for_delivery, delivery_scheduled, transporting]`; otherwise detaches all orders (reverts to `created` for `pickup`/`direct`, `stored` for `transfer`/`delivery`), closes open `VehicleUsageLog`, sets `vehicle.status = "available"`, and marks trip `cancelled`.

### 4.3. Fleet Assignment, Reassignment & Concurrency Locks ([`tripAssignment.service.js`](../../backend/src/modules/trip/tripAssignment.service.js))

- **`POST /trips/:tripId/assign-fleet` (`admin`, `fleet_manager`):** only on `pending_assignment` trips; requires active driver (license not expired) and vehicle not in `maintenance`/`retired`.
- **`POST /trips/:tripId/reassign` (`admin`, `fleet_manager`):** only on `planned` trips; requires non-empty `reason` and at least one changing resource (`newDriverId`/`newVehicleId`).
- **Schedule overlap protection:** inside a transaction, locks `Vehicle.tripScheduleVersion` and `Driver.tripScheduleVersion` (`$inc` → `409` on write conflict), checks for any non-deleted `planned`/`in_progress` trip with overlapping `[plannedStart, plannedEnd)` (`plannedStart < targetEnd && plannedEnd > targetStart` → `400`), re-checks vehicle capacity, records `TripAssignment` + `TripAuditLog`, and (on initial `assign-fleet`) bulk-transitions `created` orders on `pickup`/`direct` trips to `driver_assigned`.
- **Trip Expenses (`POST /trips/:tripId/expenses`):** `Idempotency-Key` required (`admin`, `dispatcher`, `driver`); types: `fuel`, `toll`, `parking`, `repair`, `other`; edit/delete routes restricted to `admin` and `accountant`.

---

## 5. Failure Reasons & 3-Attempt Auto-Return Rule

### 5.1. Formal Failure Reporting (`POST /failure-reasons` — `admin`, `dispatcher`, `driver`)

- 5 `FAILURE_REASON_TYPES`: `customer_rejected`, `damaged`, `wrong_address`, `payment_failed`, `other`.
- Inside transaction ([`failureReason.service.js`](../../backend/src/modules/failureReason/failureReason.service.js)):
  1. Validates order is not terminal (`delivered`, `returned`, `cancelled`), `order.tripId === tripId`, and trip is not `cancelled`.
  2. Creates `FailureReason` with GPS/address snapshot.
  3. Atomically increments `order.deliveryAttempts += 1` (`409` on concurrent terminal transition).
  4. **3-attempt auto-return rule (`deliveryAttempts >= 3`):**
     - `pickup` trip → never auto-returns; status becomes **`failed`**.
     - `direct` trip → before `pickedUpAt`: **`failed`**; after `pickedUpAt`: **`returned`** at `>= 3` attempts, else **`failed`**.
     - `delivery` / `transfer` trip → **`returned`** at `>= 3` attempts, else **`failed`**.
  5. Writes an `OrderTrackingLog` with the resulting status.

### 5.2. How Failed/Returned Orders Resolve on Trip Completion & Unassignment

- `failed` and `returned` orders **do not block** trip completion (`countUnfinishedOrdersByTrip`).
- **On Trip Completion (`handleOrdersOnTripCompletion`)** — clears `tripId = null` and logs tracking:
  - `pickup` trip: `failed` → **`created`** (ready for re-pickup).
  - `direct` trip: `failed`/`returned` → **`returned`** if already `returned` or `pickedUpAt` is set, else **`created`**.
  - `delivery` / `transfer` trip: `returned` stays **`returned`**; `failed` → **`stored`** (returned to warehouse).
- **On Manual Unassign (`POST /orders/unassign-trip`)** from a `completed`/`cancelled` trip: `direct` reverts to `returned` (if `pickedUpAt`) or `created`; non-`direct` reverts to `stored`.

---

## 6. Customer Addresses ([`address.service.js`](../../backend/src/modules/address/address.service.js))

- Customer-only (`ROLES.CUSTOMER`), strictly scoped to `address.customerId === user.customerId`.
- Single default address enforced via unique partial index `{ customerId: 1 }` where `{ isDefault: true }`; switching defaults runs inside a transaction (`resetDefault` → set new default).
- First created address defaults to `isDefault: true`. Customers cannot unset `isDefault: false` on the active default address (`400`) and cannot delete their default address (`400`).
