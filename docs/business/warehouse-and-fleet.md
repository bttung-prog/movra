# Business Rules — Warehouse, Inventory, Fleet & Maintenance

This document covers warehouse lifecycle guards, inventory tracking, inbound receipts and outbound issues, fleet & vehicle usage logs, append-only maintenance tracking, and the two fleet/maintenance cron jobs.

---

## 1. Warehouses & Access Scoping

### 1.1. Warehouse Lifecycle ([`modules/warehouse/`](../../backend/src/modules/warehouse/))

- Statuses: `active`, `inactive`, `maintenance`. Soft-deleted via `deletedAt` (unique partial index on `warehouseName` where `deletedAt: null`).
- **Personnel guard (`ensureNoActivePersonnel`):** Changing status away from `active` (`inactive`/`maintenance`) or soft-deleting is blocked (`400`) if any active `Dispatcher` or `WarehouseStaff` is still assigned to the warehouse.
- **Inventory guard (`ensureNoInStockInventory`):** Setting status to `inactive` or soft-deleting is blocked (`400`) if any `in_stock` `Inventory` record remains in the warehouse.
- **Nearest active warehouse:** `getNearestActiveWarehouse(lat, lng)` selects the closest `active` warehouse using Haversine distance (requires finite coordinates on all active warehouses).

### 1.2. Warehouse Scoping ([`utils/checkWarehouseAccess.js`](../../backend/src/utils/checkWarehouseAccess.js))

- `WAREHOUSE_SCOPED_ROLES = ["warehouse_staff", "dispatcher"]`.
- Requests from scoped roles fail with `403` if the user lacks `warehouseId`, the target resource lacks a valid warehouse reference, or `resourceWarehouseId !== currentUser.warehouseId`.
- List queries in `inventory`, `receipt`, and `issue` automatically override `filter.warehouseId = currentUser.warehouseId` for `warehouse_staff`.

---

## 2. Inventory, Receipts & Issues

### 2.1. Inventory Rules ([`modules/inventory/`](../../backend/src/modules/inventory/))

- Statuses: `in_stock`, `issued`; Conditions: `good`, `damaged`.
- **Single active stock guarantee:** Two partial unique indexes (`deletedAt: null`):
  1. `(warehouseId, orderId)` unique — one non-deleted record per order per warehouse (re-receiving a previously `issued` record at the same warehouse reactivates it to `in_stock`).
  2. `(orderId)` unique where `status: "in_stock"` — guarantees an order can never be `in_stock` in two warehouses simultaneously.
- **Location & Condition updates (`PATCH /inventories/:inventoryId/location` & `/condition`):** Allowed only while `status === "in_stock"` (OCC guarded → `409` on race).

### 2.2. Inbound Receipt Lifecycle (`POST /receipts` — `admin`, `warehouse_staff`)

Statuses: `completed`, `cancelled`.

```mermaid
flowchart LR
    OrderIn["Order: picked_up / transporting"] -->|"POST /receipts"| Rc["WarehouseReceipt (completed, RC-)"]
    Rc --> Inv["Inventory (in_stock)"]
    Rc --> OrdStored["Order: stored + warehouseId updated + tripId = null"]
    Rc -->|"PATCH /receipts/:id/cancel"| Cancel["Receipt cancelled + Inventory soft-deleted + Order restored to previousOrderStatus & previousWarehouseId"]
```

- **Eligibility:** Order must not be `shippingMode === "direct"` and must be in `picked_up` or `transporting`.
  - If `transporting`: cannot be received back into the same `order.warehouseId` (`400`), and must match `destinationWarehouseId` (from order or route) if set (`400`).
  - `quantity` must match `order.quantity`; `goodsCategoryId` (if passed) must match `order.goodCategory`; order must not already be `in_stock` anywhere (`400`).
- **Create transaction (`receipt.service.js`):**
  1. Creates `WarehouseReceipt` (`RC-`, `status: "completed"`), snapshotting `previousWarehouseId` and `previousOrderStatus`.
  2. Creates/reactivates `Inventory` (`status: "in_stock"`, default `location: "RECEIVING_AREA"`, `condition: "good"`).
  3. Transitions `Order → stored`, sets `order.warehouseId = warehouseId`, clears `order.tripId = null` (OCC guarded on expected status & warehouse → `409`), and logs `OrderTrackingLog`.
  4. Syncs the previous pickup/transfer trip's `totalOrder`.
- **Update (`PATCH /receipts/:receiptId`):** Whitelists `note` and `condition` on non-`cancelled` receipts. Updating `condition` atomically syncs `Inventory.condition` inside a transaction (requires inventory still `in_stock`).
- **Cancel (`PATCH /receipts/:receiptId/cancel`):**
  - `warehouse_staff` must belong to the receipt's warehouse **and** be the original `receivedBy` user (`403` otherwise).
  - Transaction atomically cancels the receipt, soft-deletes the `in_stock` inventory (fails `400` if no longer `in_stock`), and restores `Order` to `previousOrderStatus` and `previousWarehouseId` (OCC guarded on `status: "stored"` → `409`).

### 2.3. Outbound Issue Lifecycle (`POST /issues` — `admin`, `warehouse_staff`)

Statuses: `completed`, `cancelled`.

- **Eligibility:**
  - `trip.status` must be `planned` or `in_progress`.
  - Order must not be `direct`, must have `status === "stored"`, and `order.tripId === tripId`.
  - Inventory must exist in `warehouseId`, be `in_stock`, have **`condition !== "damaged"`** (`400` blocks issuing damaged goods), and match `quantity` and `goodsCategoryId`.
- **Create transaction (`issue.service.js`):**
  1. Creates `WarehouseIssue` (`IS-`, `status: "completed"`).
  2. Atomically marks `Inventory` `in_stock → issued`.
  3. Transitions `Order` via `OrderTrackingLog`:
     - `trip.type === "transfer"` → **`transporting`**
     - Otherwise (`delivery`) → **`out_for_delivery`**
- **Update (`PATCH /issues/:issueId`):** Updates `note` only on non-`cancelled` issues.
- **Cancel (`PATCH /issues/:issueId/cancel`):**
  - `warehouse_staff` must belong to the issue's warehouse **and** be the original `issuedBy` user (`403`).
  - Allowed **only** while `order.status ∈ ["out_for_delivery", "transporting"]` **and** **`trip.status === "planned"`** (cannot cancel once the trip is `in_progress`).
  - Transaction atomically cancels the issue, restores inventory `issued → in_stock` (`409` on race), and reverts `Order → stored`.

---

## 3. Fleet, Vehicles & Usage Logs ([`modules/vehicle/`](../../backend/src/modules/vehicle/))

### 3.1. Vehicle Rules

- **Statuses (4):** `available`, `in_use`, `maintenance`, `retired`.
- **Manual status change (`PATCH /vehicles/:vehicleId/status`):** Transitioning to `available` runs inside a transaction and blocks (`400`) if an open `VehicleUsageLog` (`endOdo: null`, `deletedAt: null`) exists.
- **Monotonic odometer (`PATCH /vehicles/:vehicleId/odometer`):** Rejects `newOdo < currentOdometer` (`400`).
- **Document expiry & renewal:**
  - `GET /vehicles/expired-registration` (`registrationExpiryDate < now`) and `GET /vehicles/expired-insurance` (`insuranceExpiryDate < now`).
  - `PATCH /vehicles/:vehicleId/renew-registration` & `/renew-insurance` update the respective ISO expiry date.

### 3.2. Vehicle Usage Logs (`vehicleUsageLog.service.js`)

- **Open (`POST /vehicles/usage-logs` or automatically on trip `departed`):**
  - Verifies `vehicleId` and `driverId` match the linked `Trip`, vehicle is not `in_use`/`maintenance`/`retired`, `startOdo >= vehicle.currentOdometer`, and no open log (`endOdo: null`, `deletedAt: null`) exists.
  - Transaction inserts `VehicleUsageLog` and sets `vehicle.status = "in_use"`.
- **Check-out (`PATCH /vehicles/usage-logs/:logId/checkout` or automatically on trip `completed`/`cancelled`):**
  - Rejects if already checked out, `endTime < startTime`, or `endOdo < startOdo`.
  - Transaction records `endOdo`, `endTime`, `fuelConsumed`, advances `vehicle.currentOdometer` via `$max`, and sets `vehicle.status = "available"` (unless currently `maintenance` or `retired`).
- **Usage stats (`GET /vehicles/:vehicleId/usage-stats`):** Aggregates `totalLogs`, `totalFuelConsumed`, `totalDistance = sum(endOdo - startOdo)` (for checked-out logs where `endOdo >= startOdo`), `minStartOdo`, and `maxEndOdo` with optional `startDate`/`endDate` filtering on `startTime`.

---

## 4. Maintenance Schedules & Append-Only Logs ([`modules/maintenance/`](../../backend/src/modules/maintenance/))

### 4.1. Maintenance Schedules (`/maintenance/schedules`)

- Types: `routine`, `repair`, `inspection`.
- Requires at least one positive interval: `frequencyMonths > 0` or `frequencyKm > 0` (`400` if both `<= 0`).
- **Next due calculation:**
  - On create: `nextDueDate = now + frequencyMonths`; `nextDueKm = (vehicle.currentOdometer || 0) + frequencyKm`.
  - On update: recalculates from `lastServiceDate || now` and `lastServiceKm ?? vehicle.currentOdometer`.
- **Upcoming query (`GET /maintenance/schedules/upcoming?daysAhead=7`):** Returns active non-deleted schedules where `nextDueDate <= now + daysAhead` **OR** `nextDueKm - vehicle.currentOdometer <= 500`.

### 4.2. Append-Only Maintenance Logs (`/maintenance/logs` & `/logs/:logId/events`)

Maintenance logs are **immutable / append-only** rather than mutated in place:

- **Transitions:** `scheduled → in_progress | completed | cancelled`; `in_progress → completed | cancelled`; `completed` and `cancelled` are terminal.
- **Create (`POST /maintenance/logs`):** Always initializes with `status: "scheduled"`; blocks if vehicle is `retired`, `in_use`, or has any `in_progress` trip (`400`).
- **Append Event (`POST /maintenance/logs/:logId/events`):**
  - Validates the transition and confirms `logId` is the vehicle's **latest** log (`sort({ createdAt: -1, _id: -1 })`, else `409`).
  - Inserts a **new** `MaintenanceLog` linked via unique sparse `previousLogId` (prevents branching; duplicate key `11000` → `409`), inheriting prior fields with optional updated `cost`/`odometerReading`.
  - **Side effects inside transaction:**
    - `in_progress`: rejects if vehicle is `retired`, `in_use`, or has an `in_progress` trip; sets `vehicle.status = "maintenance"`; notifies active `fleet_manager` users (warns if `planned` trips exist).
    - `completed`: sets `endDate = now`; advances linked `MaintenanceSchedule` (`lastServiceDate`, `lastServiceKm`, recomputes `nextDueDate`/`nextDueKm`); advances `vehicle.currentOdometer` if `odometerReading > currentOdometer`; sets `vehicle.status = "available"` (unless `retired`); notifies active `fleet_manager` and `accountant` users.
    - `cancelled`: syncs `vehicle.status` back to `available` (unless `retired`); notifies active `fleet_manager` users.
- **Cost aggregation (`GET /maintenance/costs/total` & `/costs/vehicles/:vehicleId`):** Sums `cost` on `MaintenanceLog` where `status: "completed"` within `[startDate, endDate]` (safe from double-counting because `completed` is terminal and logs are non-branching).

---

## 5. Scheduled Jobs — Maintenance & Vehicle Expiry

Both jobs run daily at **06:00** (`0 6 * * *`, timezone `Asia/Ho_Chi_Minh`, no manual trigger endpoint) and are **notification-only** (no status mutations on schedules/vehicles):

### 5.1. Maintenance Reminder Job ([`jobs/maintenanceReminder.job.js`](../../backend/src/jobs/maintenanceReminder.job.js))

- **Query:** Active non-deleted `MaintenanceSchedule` where `nextDueDate <= now + 7 days` OR `nextDueKm != null` (skips missing or `retired` vehicles).
- **Alert phases:**
  - Date (`remainingDays = Math.ceil((nextDueDate - now) / DAY_MS)`): `<= 0` → `overdue` (`MAINTENANCE_OVERDUE`); `<= 1` → `due_1d` (`MAINTENANCE_DUE_SOON`); `<= 7` → `due_7d` (`MAINTENANCE_DUE_SOON`).
  - Odometer (`remainingKm = nextDueKm - vehicle.currentOdometer`): `<= 0` → `overdue_km` (`MAINTENANCE_OVERDUE_KM`); `<= 500` → `due_km_500` (`MAINTENANCE_DUE_KM`).
- **Recipients:** All active `fleet_manager` users.
- **Deduplication key:** `maintenance:${scheduleId}:${phase.key}:${cycleKey}:${userId}` (`cycleKey` = `km-${nextDueKm}` or `date-${dueDateTimestamp}`).

### 5.2. Vehicle Expiry Job ([`jobs/vehicleExpiry.job.js`](../../backend/src/jobs/vehicleExpiry.job.js))

- **Query:** Non-`retired` `Vehicle` where `registrationExpiryDate <= now + 30 days` OR `insuranceExpiryDate <= now + 30 days`.
- **Alert phases** (checked independently for `registration` and `insurance`, `daysRemaining = Math.ceil((expiryDate - now) / DAY_MS)`):
  - `<= 0` → `expired` (`VEHICLE_REGISTRATION_EXPIRED` / `VEHICLE_INSURANCE_EXPIRED`)
  - `<= 1` → `1d`, `<= 7` → `7d`, `<= 30` → `30d` (`VEHICLE_*_EXPIRING`)
- **Recipients:** Deduplicated union of all active `fleet_manager` and active `admin` users.
- **Deduplication key:** `vehicle:${vehicleId}:${documentType}:${phase}:${expiryTimestamp}:${userId}`.
