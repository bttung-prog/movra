# Database Design & Transaction Boundaries

Movra uses **MongoDB** through **Mongoose 8** as its system of record. All **39 Mongoose models** live under `backend/src/modules/**`, use `{ timestamps: true }`, and rely on Mongoose default pluralized lowercase collection names.

---

## 1. Core Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o| Customer : "has profile"
    User ||--o| Driver : "has profile"
    User ||--o| Dispatcher : "has profile"
    User ||--o| WarehouseStaff : "has profile"
    User ||--o| Accountant : "has profile"
    User ||--o| FleetManager : "has profile"
    User ||--o| RefreshToken : "owns"
    User ||--o{ Notification : "receives"
    User ||--o{ Idempotency : "scopes keys"

    Customer ||--o{ Address : "owns"
    Customer ||--o{ CustomerCreditLog : "audits credit"
    Customer ||--o{ Order : "places"
    Customer ||--o{ Invoice : "billed by"
    Customer ||--o{ Payment : "makes"
    Customer ||--o{ WalletTransaction : "ledger"
    Customer ||--o{ CodSettlement : "receives payout"

    Warehouse ||--o{ Dispatcher : "assigned"
    Warehouse ||--o{ WarehouseStaff : "assigned"
    Warehouse ||--o{ Inventory : "stores"
    Warehouse ||--o{ WarehouseReceipt : "receives"
    Warehouse ||--o{ WarehouseIssue : "issues"
    Warehouse ||--o{ Route : "origin/dest/owner"
    Warehouse ||--o{ Trip : "manages"

    Route ||--o{ Trip : "scheduled on"
    Route ||--o{ Order : "routed via"
    Trip ||--o{ Order : "carries"
    Trip ||--o{ TripAssignment : "fleet history"
    Trip ||--o{ TripAuditLog : "audits"
    Trip ||--o{ TripTrackingLog : "GPS/status"
    Trip ||--o{ TripExpense : "expenses"

    Order ||--o{ OrderTrackingLog : "status log"
    Order ||--o{ FailureReason : "failure attempts"
    Order ||--o| Feedback : "rated once"
    Order ||--o{ Inventory : "stock records"
    Order ||--o| CodSettlement : "active settlement"
    GoodsCategory ||--o{ Order : "categorizes"

    Invoice }o--o{ Order : "bills (orderIds)"
    Invoice ||--o{ Payment : "paid by"
    Payment ||--o{ WalletTransaction : "triggers"
    CodSettlement ||--o{ WalletTransaction : "payout credit"

    VehicleType ||--o{ Vehicle : "classifies"
    Vehicle ||--o{ Trip : "assigned to"
    Vehicle ||--o{ VehicleUsageLog : "odometer/fuel"
    Vehicle ||--o{ MaintenanceSchedule : "scheduled"
    Vehicle ||--o{ MaintenanceLog : "append-only logs"
    Driver ||--o{ Trip : "drives"
    Driver ||--o{ VehicleUsageLog : "operates"
```

---

## 2. Complete Model Catalog (39 Models)

> **Soft Delete:** **9 models** implement soft delete via `deletedAt: { type: Date, default: null }`: `GoodsCategory`, `Inventory`, `MaintenanceSchedule`, `Order`, `Route`, `Trip`, `VehicleType`, `VehicleUsageLog`, and `Warehouse`.
> **TTL Indexes:** **4 models** auto-expire documents via MongoDB TTL indexes: `RegisterOtp`, `PasswordResetOtp`, `RefreshToken`, and `Idempotency`.

### 2.1. Auth, Users & Role Profiles

| Model               | File (`backend/src/modules/...`) | Key References                                  | Notable Unique / Partial / TTL Indexes                                                    | Notes                                                                                          |
| :------------------ | :------------------------------- | :---------------------------------------------- | :---------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------- |
| `User`              | `user/user.js`                   | —                                               | `email` (unique), `phone` (unique)                                                        | Core identity & role                                                                           |
| `RefreshToken`      | `auth/refresh_token.js`          | `userId` → `User`                               | `userId` (unique), `token` (unique), **TTL** `{ expiresAt: 1 }` (`expireAfterSeconds: 0`) | 1 active token record per user                                                                 |
| `RegisterOtp`       | `auth/registerOtp.js`            | —                                               | `email` (unique), **TTL** `{ expiresAt: 1 }` (`expireAfterSeconds: 0`)                    | Snapshots `pendingRegistration` (`passwordHash`, `phone`, `fullName`)                          |
| `PasswordResetOtp`  | `auth/passwordResetOtp.js`       | —                                               | `email` (unique), **TTL** `{ expiresAt: 1 }` (`expireAfterSeconds: 0`)                    | Alias `expires_at`                                                                             |
| `Customer`          | `customer/customer.js`           | `userId` → `User`                               | `userId` (unique), `taxCode` (unique, sparse)                                             | `walletBalance` (`integerMoney`), hidden lock `creditVersion`                                  |
| `CustomerCreditLog` | `customer/customerCreditLog.js`  | `customerId` → `Customer`, `changedBy` → `User` | `{ customerId: 1, createdAt: -1 }`                                                        | Diff snapshots `{ from, to }` for `creditLimit`, `defaultPaymentTerms`, `contractDiscountRate` |
| `Address`           | `address/address.js`             | `customerId` → `Customer`                       | `{ customerId: 1 }` (unique partial `{ isDefault: true }`)                                | Guarantees at most 1 default address per customer                                              |
| `Dispatcher`        | `dispatcher/dispatcher.js`       | `userId` → `User`, `warehouseId` → `Warehouse`  | `userId` (unique), `dispatcherCode` (unique)                                              | Warehouse-scoped                                                                               |
| `WarehouseStaff`    | `staff/staff.js`                 | `userId` → `User`, `warehouseId` → `Warehouse`  | `userId` (unique), `staffCode` (unique)                                                   | Warehouse-scoped                                                                               |
| `Driver`            | `driver/driver.js`               | `userId` → `User`                               | `userId`, `driverCode`, `idCardNumber`, `licenseNumber` (all unique)                      | Hidden lock `tripScheduleVersion`                                                              |
| `Accountant`        | `accountant/accountant.js`       | `userId` → `User`                               | `userId` (unique), `accountantCode` (unique)                                              | —                                                                                              |
| `FleetManager`      | `fleetManager/fleetManager.js`   | `userId` → `User`                               | `userId` (unique), `fleetManagerCode` (unique)                                            | —                                                                                              |

### 2.2. Orders, Pricing, Routes & Trips

| Model              | File (`backend/src/modules/...`)  | Key References                                                                             | Notable Unique / Partial / Compound Indexes                                                                                                                    | Soft Delete |
| :----------------- | :-------------------------------- | :----------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------: |
| `Order`            | `order/order.js`                  | `customerId`, `goodCategory`, `routeId`, `warehouseId`, `destinationWarehouseId`, `tripId` | `orderCode` (unique), `{ customerId: 1, shippingFeePaid: 1, deletedAt: 1 }`, `{ warehouseId: 1, deletedAt: 1, createdAt: -1 }`, `{ codSettled: 1, status: 1 }` |   **Yes**   |
| `OrderTrackingLog` | `order/order_tracking_log.js`     | `orderId`, `tripId`, `changedBy`                                                           | `{ orderId: 1, createdAt: -1 }`, `{ tripId: 1 }`                                                                                                               |     No      |
| `ShippingRate`     | `pricing/pricing.js`              | `categorySurcharges[].goodsCategoryId`                                                     | `name` (unique), `{ serviceType: 1, isActive: 1 }`                                                                                                             |     No      |
| `Route`            | `route/route.js`                  | `originWarehouseId`, `destinationWarehouseId`, `responsibleWarehouseId`, `createdBy`       | `{ originWarehouseId: 1, destinationWarehouseId: 1 }` (unique partial ObjectId), `{ responsibleWarehouseId: 1, routeKey: 1 }` (unique partial string)          |   **Yes**   |
| `Trip`             | `trip/trip.js`                    | `vehicleId`, `driverId`, `warehouseId`, `routeId`                                          | `tripCode` (unique), `{ driverId: 1, status: 1 }`, `{ vehicleId: 1, status: 1 }`, `{ warehouseId: 1, status: 1 }`                                              |   **Yes**   |
| `TripAssignment`   | `trip/trip_assignment.js`         | `tripId`, `old/newVehicleId`, `old/newDriverId`, `changedBy`                               | `_id` only                                                                                                                                                     |     No      |
| `TripAuditLog`     | `trip/trip_audit_log.js`          | `tripId`, `performedBy`                                                                    | `{ tripId: 1, createdAt: -1 }`                                                                                                                                 |     No      |
| `TripTrackingLog`  | `trip/trip_tracking_log.js`       | `tripId`, `reportedBy`                                                                     | `{ tripId: 1, createdAt: -1 }`                                                                                                                                 |     No      |
| `TripExpense`      | `trip/trip_expenses.js`           | `tripId`, `createdBy`                                                                      | `_id` only                                                                                                                                                     |     No      |
| `FailureReason`    | `failureReason/failure_reason.js` | `orderId`, `tripId`, `reportedBy`                                                          | `{ orderId: 1, createdAt: -1 }`, `{ tripId: 1 }`, `{ failureReasonType: 1 }`                                                                                   |     No      |
| `Feedback`         | `feedback/feedback.js`            | `orderId`, `customerId`, `driverId`, `tripId`, `warehouseId`                               | `orderId` (unique), `{ driverId: 1, rating: -1 }`                                                                                                              |     No      |

### 2.3. Warehouse, Inventory, Fleet & Maintenance

| Model                 | File (`backend/src/modules/...`)      | Key References                                                                   | Notable Unique / Partial / Compound Indexes                                                                                                          | Soft Delete |
| :-------------------- | :------------------------------------ | :------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- | :---------: |
| `Warehouse`           | `warehouse/warehouse.js`              | —                                                                                | `{ warehouseName: 1 }` (unique partial `{ deletedAt: null }`)                                                                                        |   **Yes**   |
| `GoodsCategory`       | `goodsCategory/goodsCategory.js`      | —                                                                                | `{ goodsCategoryName: 1 }` (unique, case-insensitive collation `en` strength `2`, partial `{ deletedAt: null }`)                                     |   **Yes**   |
| `Inventory`           | `inventory/inventory.js`              | `warehouseId`, `orderId`, `goodsCategoryId`                                      | `{ warehouseId: 1, orderId: 1 }` (unique partial `{ deletedAt: null }`), `{ orderId: 1 }` (unique partial `{ status: "in_stock", deletedAt: null }`) |   **Yes**   |
| `WarehouseReceipt`    | `receipt/receipt.js`                  | `orderId`, `goodsCategoryId`, `warehouseId`, `previousWarehouseId`, `receivedBy` | `receiptCode` (unique), `{ orderId: 1, status: 1 }`, `{ warehouseId: 1, createdAt: -1 }`                                                             |     No      |
| `WarehouseIssue`      | `issue/issue.js`                      | `orderId`, `goodsCategoryId`, `warehouseId`, `tripId`, `issuedBy`                | `issueCode` (unique), `{ orderId: 1, status: 1 }`, `{ tripId: 1, createdAt: -1 }`                                                                    |     No      |
| `VehicleType`         | `vehicle/vehicle_type.js`             | —                                                                                | `{ name: 1 }` (unique partial `{ deletedAt: null }`)                                                                                                 |   **Yes**   |
| `Vehicle`             | `vehicle/vehicle.js`                  | `vehicleTypeId`                                                                  | `plateNumber` (unique), `{ registrationExpiryDate: 1 }`, `{ insuranceExpiryDate: 1 }`, `{ status: 1 }`                                               |     No      |
| `VehicleUsageLog`     | `vehicle/vehicle_usage_log.js`        | `vehicleId`, `driverId`, `tripId`                                                | `{ vehicleId: 1 }`, `{ driverId: 1 }`, `{ tripId: 1 }`                                                                                               |   **Yes**   |
| `MaintenanceSchedule` | `maintenance/maintenance_schedule.js` | `vehicleId`                                                                      | `{ vehicleId: 1 }`, `{ nextDueDate: 1 }`, `{ nextDueKm: 1 }`, `{ isActive: 1 }`                                                                      |   **Yes**   |
| `MaintenanceLog`      | `maintenance/maintenance_log.js`      | `vehicleId`, `scheduleId`, `previousLogId` → `MaintenanceLog`                    | `{ previousLogId: 1 }` (unique, sparse — enforces non-branching append-only chain), `{ vehicleId: 1, createdAt: -1, _id: -1 }`                       |     No      |

### 2.4. Finance, Notifications & Infrastructure

| Model               | File (`backend/src/modules/...`)         | Key References                                                                                 | Notable Unique / Partial / TTL Indexes                                                                                                                                       | Notes                                                   |
| :------------------ | :--------------------------------------- | :--------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| `Invoice`           | `invoice/invoice.js`                     | `customerId`, `orderIds[]`, `issuedBy`                                                         | `invoiceCode` (unique), `one_active_invoice_per_order` on `{ orderIds: 1 }` (unique partial for `draft\|issued\|partially_paid\|paid\|overdue`), `{ status: 1, dueDate: 1 }` | Customer & VAT snapshots                                |
| `Payment`           | `payment/payment.js`                     | `invoiceId`, `orderId`, `codOrders[].orderId`, `tripId`, `customerId`, `driverId`, `handledBy` | `paymentCode` (unique), `{ paymentMethod: 1, transactionReference: 1 }` (unique partial `{ purpose: "wallet_top_up" }`)                                                      | `refundHistory[]`, `codOrders[]` snapshots              |
| `WalletTransaction` | `walletTransaction/walletTransaction.js` | `customerId`, `handledBy`, `paymentId`, `orderId`, `settlementId`                              | `transactionCode` (unique), `{ customerId: 1, createdAt: -1 }`                                                                                                               | Ledger `balanceBefore` / `balanceAfter` snapshots       |
| `CodSettlement`     | `codSettlement/codSettlement.js`         | `orderId`, `customerId`, `warehouseId`, `handledBy`                                            | `settlementCode` (unique), `{ orderId: 1 }` (unique partial `status ∈ [draft, confirmed, completed]`)                                                                        | Snapshots `codAmount`, `netPayoutAmount`, `bankDetails` |
| `Notification`      | `notification/notification.js`           | `userId` + domain IDs in `data.*`                                                              | `{ userId: 1, isRead: 1 }`, `{ userId: 1, dedupeKey: 1 }` (unique partial string `dedupeKey`)                                                                                | Deduplicates cron/event notifications                   |
| `Idempotency`       | `idempotency/idempotency.js`             | `userId`                                                                                       | `{ userId: 1, key: 1 }` (unique), **TTL** `{ createdAt: 1 }` (`expireAfterSeconds: 86400` / 24h)                                                                             | Caches `requestHash`, `responseStatus`, `responseBody`  |

_(Code note: In `notification.js`, `data.receiptId` declares `ref: "Receipt"`, whereas the receipt model is registered as `WarehouseReceipt`.)_

---

## 3. Data Conventions, Snapshots & Concurrency Locks

### 3.1. Integer Monetary Fields ([`utils/integerMoneySchema.js`](../backend/src/utils/integerMoneySchema.js))

All VND monetary fields avoid floating-point drift by validating `Number.isSafeInteger`:

- `integerAmount(options)`: allows signed safe integers (used for `Payment.discrepancyAmount`).
- `integerMoney(options)`: enforces non-negative safe integers (`min: 0`), used across **6 models**: `CodSettlement`, `Customer` (`walletBalance`), `Invoice`, `Order` (COD fields), `Payment`, and `WalletTransaction`.

### 3.2. Auto-Generated Code Prefixes ([`utils/generateCode.js`](../backend/src/utils/generateCode.js))

Uses `nanoid` (`customAlphabet("0123456789", 8)`) to generate 8-digit numeric suffixes (and 8-digit email OTPs):

| Prefix  | Model Field                         | Prefix | Model Field                     |
| :------ | :---------------------------------- | :----- | :------------------------------ |
| `ORD-`  | `Order.orderCode`                   | `RC-`  | `WarehouseReceipt.receiptCode`  |
| `TRIP-` | `Trip.tripCode`                     | `IS-`  | `WarehouseIssue.issueCode`      |
| `INV`   | `Invoice.invoiceCode`               | `DR-`  | `Driver.driverCode`             |
| `PAY`   | `Payment.paymentCode`               | `ST-`  | `WarehouseStaff.staffCode`      |
| `WTRX`  | `WalletTransaction.transactionCode` | `DIS-` | `Dispatcher.dispatcherCode`     |
| `SET`   | `CodSettlement.settlementCode`      | `ACC-` | `Accountant.accountantCode`     |
|         |                                     | `FM-`  | `FleetManager.fleetManagerCode` |

### 3.3. Historical Snapshot Fields (Do Not Recompute Retroactively)

These fields are deliberately copied at transaction time so future profile/rate/route edits do not corrupt historical records:

- **`Order`**: sender/recipient contact & address, GPS coordinates, stage distances (`pickupDistanceKm`, `deliveryDistanceKm`, `totalDistanceKm`), `shippingFee`, `shippingFeeBeforeDiscount`, `discountRateApplied`, `discountAmount`, `totalAmount`, `paymentTerms`.
- **`Invoice`**: `companyName`, `taxCode`, `companyAddress`, `paymentTerms`, `vatRate`, `items[]`, `subTotal`, `tax`, `discount`, `totalAmount`.
- **`WarehouseReceipt`**: `previousWarehouseId` and `previousOrderStatus` (enables exact order rollback when a receipt is cancelled).
- **`WalletTransaction`**: `balanceBefore` and `balanceAfter`.
- **`CodSettlement`**: `codAmount`, `netPayoutAmount`, `bankDetails`.
- **`MaintenanceLog`**: append-only copies of `type`, `description`, `cost`, `startDate`, `odometerReading` linked via `previousLogId`.
- **`Feedback`**: denormalized `driverId`, `tripId`, `warehouseId` captured at submission time.

### 3.4. Hidden Concurrency Lock Fields (`select: false`)

To serialize race-prone checks across concurrent MongoDB transactions without external distributed locks, 3 models carry hidden monotonic version counters incremented via atomic `$inc`:

- **`Customer.creditVersion`** (`customerRepository.lockForCreditCheck`): serializes concurrent postpaid B2B order creations for the same customer.
- **`Driver.tripScheduleVersion`** & **`Vehicle.tripScheduleVersion`** (`lockForTripSchedule`): serialize concurrent trip fleet assignments, reassignments, schedule edits, and trip restores against time-overlap races.

---

## 4. MongoDB Transaction Boundaries

MongoDB multi-document transactions (`startSession` + `startTransaction` / `withTransaction`) are used across **20 service files** (44 service functions). As a strict rule across the codebase, **notifications are always dispatched after the transaction commits**.

| Service File                                     | Transactional Workflows                                                  | Coordinated Collections                                                                                                    |
| :----------------------------------------------- | :----------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------- |
| `auth/auth.service.js`                           | `verifyRegisterOtp`                                                      | `RegisterOtp`, `User`, `Customer`                                                                                          |
| `user/user.service.js`                           | `createWithHashedPassword`, `updateRole`, `updateStatus`                 | `User` + role profile models (`Customer`, `Driver`, `WarehouseStaff`, `Dispatcher`, `Accountant`, `FleetManager`)          |
| `address/address.service.js`                     | `create` (default), `updateById` (default), `setDefault`                 | `Address` (reset previous default + set new default)                                                                       |
| `customer/customer.service.js`                   | `updateByAdmin` (when credit fields change)                              | `Customer`, `CustomerCreditLog`                                                                                            |
| `order/order.service.js`                         | `create`, `markAsDelivered`, `cancelOrder`, `deleteById`                 | `Customer` (credit lock / wallet / `totalSpent`), `Order`, `OrderTrackingLog`, `WalletTransaction`, `Trip`, `TripAuditLog` |
| `order/orderAssignment.service.js`               | `assignOrdersToTrip`, `unassignOrdersFromTrip`                           | `Order`, `OrderTrackingLog`, `Trip`, `TripAuditLog`                                                                        |
| `order/orderTrackingLog.service.js`              | `create`                                                                 | `OrderTrackingLog`, `Order`                                                                                                |
| `failureReason/failureReason.service.js`         | `create`                                                                 | `FailureReason`, `Order` (`deliveryAttempts`/status), `OrderTrackingLog`                                                   |
| `feedback/feedback.service.js`                   | `create`                                                                 | `Feedback`, `Order` (`isFeedbacked`), `Driver` (`rating`, `totalReviews`)                                                  |
| `trip/trip.service.js`                           | `create`, `updateById`, `deleteById`, `restoreById`, `syncTotalOrder(s)` | `Trip`, `TripAuditLog`, `Vehicle`/`Driver` (schedule locks)                                                                |
| `trip/tripAssignment.service.js`                 | `assignFleet`, `reassign`                                                | `Trip`, `TripAssignment`, `TripAuditLog`, `Vehicle`/`Driver` (locks), `Order`, `OrderTrackingLog`                          |
| `trip/tripTrackingLog.service.js`                | `addTrackingLog`                                                         | `TripTrackingLog`, `Trip`, `TripAuditLog`, `Vehicle`, `VehicleUsageLog`, `Order`, `OrderTrackingLog`                       |
| `receipt/receipt.service.js`                     | `create`, `updateById`, `cancel`                                         | `WarehouseReceipt`, `Inventory`, `Order`, `OrderTrackingLog`, `Trip`, `TripAuditLog`                                       |
| `issue/issue.service.js`                         | `create`, `cancel`                                                       | `WarehouseIssue`, `Inventory`, `Order`, `OrderTrackingLog`                                                                 |
| `vehicle/vehicle.service.js`                     | `changeStatus` (to `available`)                                          | `VehicleUsageLog` (open check), `Vehicle`                                                                                  |
| `vehicle/vehicleUsageLog.service.js`             | `create`, `updateById`, `checkOut`                                       | `VehicleUsageLog`, `Vehicle` (`status`, `currentOdometer`)                                                                 |
| `maintenance/maintenanceLog.service.js`          | `createEvent`                                                            | `MaintenanceLog` (append-only), `Vehicle`, `MaintenanceSchedule`                                                           |
| `payment/payment.service.js`                     | `create`, `verify` (approve/reject), `refund`                            | `Payment`, `Invoice`, `Order`(s), `Customer`, `WalletTransaction`                                                          |
| `walletTransaction/walletTransaction.service.js` | `topUp`, `adjustWallet`                                                  | `Customer`, `Payment` (`wallet_top_up`), `WalletTransaction`                                                               |
| `codSettlement/codSettlement.service.js`         | `generateSettlement`, `completeSettlement`, `cancelSettlement`           | `CodSettlement`, `Order` (`codSettled`), `Customer`, `WalletTransaction`                                                   |
