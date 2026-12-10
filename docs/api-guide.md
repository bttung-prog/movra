# API Integration Guide (Frontend & Consumers)

Complete reference for integrating with the **Movra TMS REST API**: conventions, auth/cookie handling, response envelopes, idempotency, POD uploads, multi-step frontend integration flows, and the full **245-endpoint index** across all **29 mounted routers** (linked directly to route and Joi validator source files).

---

## 1. API Conventions

### 1.1. Base URL & Authentication

- **Base URL:** `http://localhost:5000/api/v1` (static POD uploads served at `/uploads/...`).
- **Access Token:** Send `Authorization: Bearer <accessToken>` on all protected endpoints (every router except public `/auth/*` endpoints sits behind `authMiddleware`).
- **Refresh Token Cookie:**
  - `POST /api/v1/auth/login` sets an HTTP-only cookie named `refreshToken` with `path: "/api/v1/auth"` and returns `{ user, tokens: { accessToken } }` in JSON.
  - Frontend HTTP clients (`fetch` / `axios`) **must** set `credentials: "include"` (`withCredentials: true`) when calling `/auth/login`, `/auth/refresh-token`, and `/auth/logout`.
  - `/auth/login`, `/auth/refresh-token`, and `/auth/logout` enforce `Origin === CLIENT_ORIGIN` (mismatch returns `403`).
  - `POST /api/v1/auth/refresh-token` returns `{ accessToken }`. If it returns `401` or `403`, the server clears the `refreshToken` cookie automatically — redirect the user to login.
  - `PATCH /api/v1/auth/change-password` revokes and clears the `refreshToken` cookie — prompt re-login on the frontend.

### 1.2. Response Envelopes ([`utils/ApiResponse.js`](../backend/src/utils/ApiResponse.js))

**Success (`200 OK`):**

```json
{
  "success": true,
  "message": "...",
  "data": {},
  "meta": {}
}
```

**Created (`201 Created`):**

```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```

**No Content (`204 No Content`):** empty body.

**Error (`4xx` / `5xx`):**

```json
{
  "success": false,
  "message": "...",
  "errors": ["..."]
}
```

| HTTP Status | Typical Meaning in Movra                                                                                                                                                                                      |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `400`       | Joi validation error (`errors[]` in Vietnamese), invalid state transition, insufficient wallet balance, or capacity exceeded                                                                                  |
| `401`       | Missing, malformed, or expired access/refresh token                                                                                                                                                           |
| `403`       | Role not permitted, inactive user/profile/warehouse, cross-warehouse access (`checkWarehouseAccess`), resource ownership violation, or invalid `Origin`                                                       |
| `404`       | Resource not found                                                                                                                                                                                            |
| `409`       | Concurrency/OCC conflict, duplicate unique key (e.g. active invoice per order, schedule overlap lock), B2B credit limit not approved/exceeded, `codSettled` financial lock, or in-flight idempotency conflict |
| `422`       | Reused `Idempotency-Key` with a different `{ method, endpoint, body }` payload                                                                                                                                |
| `429`       | Rate limit exceeded on `/auth` endpoints (`standardHeaders: "draft-8"`)                                                                                                                                       |
| `500`       | Unexpected server error or missing server config (e.g. missing VietQR env vars)                                                                                                                               |

### 1.3. Pagination

Paginated list endpoints accept `page` and `limit` query params and return items alongside `pagination` inside `data`:

```json
{
  "orders": [],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 42,
    "totalPages": 5
  }
}
```

_(Exception: `GET /api/v1/customers` uses `pagination.totalCustomers` instead of `pagination.total`.)_

### 1.4. Idempotency Key (`Idempotency-Key` / `X-Idempotency-Key`)

- Required (`1–255` chars, e.g. `crypto.randomUUID()`) on **9 mutating endpoints**:
  1. `POST /api/v1/orders`
  2. `POST /api/v1/trips/:tripId/expenses`
  3. `POST /api/v1/payments`
  4. `POST /api/v1/payments/driver-remit`
  5. `POST /api/v1/invoices`
  6. `POST /api/v1/wallet-transactions/top-up`
  7. `POST /api/v1/wallet-transactions/adjustment`
  8. `POST /api/v1/cod-settlements/generate`
  9. `POST /api/v1/cod-settlements/:id/complete`
- Scoped per `(userId, key)` with a 24h TTL. Replayed completed responses include headers `X-Cache-Lookup: HIT` and `Idempotent-Replayed: true`. Non-2xx responses clear the key so clients can fix input and retry.

### 1.5. POD Image Uploads (`POST /api/v1/orders/:orderId/delivered`)

- Send `multipart/form-data` with file field `podImage` (or JSON string `podImageUrl`; uploaded file takes precedence).
- Limits: **5 MB** max, MIME types `image/jpeg`, `image/jpg`, `image/png`, `image/webp`, verified via 12-byte magic signature. Stored locally and returned as `/uploads/pod/<filename>`.

---

## 2. Frontend Integration Flows

### 2.1. Auth & Token Refresh Interceptor

1. **Register (Customer):** `POST /auth/register` → user receives 8-digit OTP email (5-min validity) → `POST /auth/register/verify-otp`.
2. **Login:** `POST /auth/login` (with `credentials: "include"`) → store `data.tokens.accessToken` in memory (avoid `localStorage` if possible) and `data.user`.
3. **401 Interceptor:** On `401`, call `POST /auth/refresh-token` (with `credentials: "include"`). If `200`, update `accessToken` and retry the failed request once; if `401`/`403`, clear client state and redirect to login.
4. **Logout / Change Password:** `POST /auth/logout` or `PATCH /auth/change-password` → clear in-memory token and redirect to login.

### 2.2. Customer Quote → Order → Payment → Tracking → Feedback

1. _(Optional)_ Manage saved addresses via `GET/POST /addresses` and goods categories via `GET /goods-categories`.
2. **Quote:** `POST /pricing/calculate` with `weight` (kg), `length`/`width`/`height` (cm), `quantity`, `shippingMode`, `serviceType`, and pickup/delivery coordinates.
3. **Create Order:** `POST /orders` with `Idempotency-Key` (creates order with `status: "created"`, `paymentStatus: "pending"` — wallet is **not** charged yet).
4. **Pay Shipping Fee** (once an invoice exists, or via staff/billing flow):
   - **Wallet (`wallet_balance`):** `POST /payments` with `Idempotency-Key` → completes immediately and debits wallet.
   - **VietQR (`bank`):** `POST /payments` with `Idempotency-Key` → render returned VietQR URL; status remains `pending` until `admin`/`accountant` calls `PATCH /payments/:paymentId/verify`.
5. **Track:** `GET /orders/my-orders`, `GET /orders/:orderId/tracking-logs`, or `GET /orders/public/tracking/:orderCode`.
6. **Feedback:** After `delivered`, submit `POST /feedbacks`.

### 2.3. B2B Postpaid (`net_15` / `net_30`) & Consolidated Invoicing

1. `admin` configures `creditLimit`, `defaultPaymentTerms`, and `contractDiscountRate` via `PATCH /customers/:customerId` (audit logged at `GET /customers/:customerId/credit-history`).
2. Customer creates multiple orders (`POST /orders`) — each checks `invoicedDebt + unbilledCommitment + shippingFee <= creditLimit` (`409` if unapproved or exceeded).
3. `admin`/`accountant` generates a consolidated invoice via `POST /invoices` (`Idempotency-Key`) with `orderIds` or `billingPeriod: { fromDate, toDate }`, then issues it via `PATCH /invoices/:invoiceId/issue`.
4. Payments (`POST /payments`) against the invoice allocate oldest-first across linked orders; partial/full refunds (`POST /payments/:paymentId/refund`, `admin` only) recompute allocations.

### 2.4. End-to-End Dispatch, Warehouse, Delivery & COD Flow

1. **Route & Trip (`dispatcher`/`admin`):** Create/ensure route (`POST /routes`), create trip (`POST /trips` → `pending_assignment`), assign orders (`POST /orders/assign-trip`).
2. **Assign Fleet (`fleet_manager`/`admin`):** `POST /trips/:tripId/assign-fleet` → trip becomes `planned`, orders on `pickup`/`direct` trips become `driver_assigned`.
3. **Depart & Pickup (`driver`):** `POST /trips/:tripId/tracking` (`status: "departed"` → trip `in_progress`, opens `VehicleUsageLog`) → `POST /orders/:orderId/pickup` (`outcome: "picked_up"` or `"failed"`).
4. **Warehouse Inbound & Outbound (`warehouse_staff`):** `POST /receipts` (`picked_up`/`transporting` → `stored`, detaches trip) → dispatcher assigns to `transfer`/`delivery` trip → `POST /issues` (`stored` → `transporting`/`out_for_delivery`).
5. **Deliver or Fail (`driver`):**
   - Delivered: `POST /orders/:orderId/delivered` (multipart `podImage` + exact `codCollectedAmount` if `codAmount > 0`).
   - Failed attempt: `POST /failure-reasons` (auto-marks `returned` at `>= 3` attempts on non-pickup trips).
6. **Complete Trip (`driver`/`dispatcher`):** `POST /trips/:tripId/tracking` (`status: "completed"` → closes `VehicleUsageLog`, detaches failed/returned orders).
7. **COD Remit & Settle:** Driver calls `POST /payments/driver-remit` (`Idempotency-Key`) → `admin`/`accountant` verifies (`PATCH /payments/:paymentId/verify`) → `POST /cod-settlements/generate` → `PATCH /cod-settlements/:id/confirm` → `POST /cod-settlements/:id/complete` (`Idempotency-Key`).

---

## 3. Complete Endpoint Index (245 Endpoints / 29 Routers)

> **Role shorthand:** `ALL` = all 7 roles, `AUTH` = any authenticated user (no `authorize()` middleware), `ADM` = `admin`, `DIS` = `dispatcher`, `WHS` = `warehouse_staff`, `DRV` = `driver`, `FLT` = `fleet_manager`, `ACC` = `accountant`, `CUS` = `customer`.
> Request/query/param field schemas are maintained in the linked `*.validator.js` files.

### 3.1. Auth, Users & Administration

#### `/api/v1/auth` — [routes](../backend/src/modules/auth/auth.routes.js) · [validator](../backend/src/modules/auth/auth.validator.js)

| Method  | Path                   | Access | Notes                                                         |
| :------ | :--------------------- | :----- | :------------------------------------------------------------ |
| `POST`  | `/register`            | Public | Rate limit `10/15m`; sends OTP email                          |
| `POST`  | `/register/verify-otp` | Public | Rate limit `15/15m`; creates User + Customer                  |
| `POST`  | `/forgot-password`     | Public | Rate limit `10/15m`; sends OTP email                          |
| `POST`  | `/reset-password`      | Public | Rate limit `15/15m`                                           |
| `PATCH` | `/change-password`     | `ALL`  | Clears refresh cookie                                         |
| `POST`  | `/login`               | Public | Origin check; rate limit `20/15m`; sets `refreshToken` cookie |
| `POST`  | `/refresh-token`       | Public | Origin check; reads `refreshToken` cookie                     |
| `POST`  | `/logout`              | Public | Origin check; revokes & clears `refreshToken` cookie          |

#### `/api/v1/users` — [routes](../backend/src/modules/user/user.routes.js) · [validator](../backend/src/modules/user/user.validator.js)

| Method  | Path  | Access | Notes                       |
| :------ | :---- | :----- | :-------------------------- |
| `GET`   | `/me` | `ALL`  | Current user profile        |
| `PATCH` | `/me` | `ALL`  | Update current user profile |

#### `/api/v1/admin` — [routes](../backend/src/modules/admin/admin.routes.js) · [validator](../backend/src/modules/admin/admin.validator.js)

_(Router-wide `authorize(ROLES.ADMIN)`)_

| Method  | Path                            | Access | Notes                                         |
| :------ | :------------------------------ | :----- | :-------------------------------------------- |
| `POST`  | `/users`                        | `ADM`  | Create user + role profile                    |
| `GET`   | `/users`                        | `ADM`  | List/search users                             |
| `GET`   | `/users/:userId`                | `ADM`  | User detail                                   |
| `PATCH` | `/users/:userId/role`           | `ADM`  | Change user role (transactional profile sync) |
| `PATCH` | `/users/:userId/status`         | `ADM`  | Activate/deactivate user & role profile       |
| `PATCH` | `/users/:userId/reset-password` | `ADM`  | Admin password reset                          |
| `PATCH` | `/users/:userId`                | `ADM`  | Update user fields                            |

---

### 3.2. Role Profiles, Customers & Addresses

#### `/api/v1/customers` — [routes](../backend/src/modules/customer/customer.routes.js) · [validator](../backend/src/modules/customer/customer.validator.js)

| Method  | Path                          | Access       | Notes                                                   |
| :------ | :---------------------------- | :----------- | :------------------------------------------------------ |
| `GET`   | `/me`                         | `CUS`        | Own B2B customer profile                                |
| `PATCH` | `/me`                         | `CUS`        | Update own profile                                      |
| `GET`   | `/`                           | `ADM`, `ACC` | Search by company/taxCode (`pagination.totalCustomers`) |
| `GET`   | `/:customerId/credit-history` | `ADM`, `ACC` | `CustomerCreditLog` audit list                          |
| `GET`   | `/:customerId`                | `ADM`, `ACC` | Customer detail + contact info                          |
| `PATCH` | `/:customerId`                | `ADM`        | Update customer & B2B credit terms (audited)            |

#### `/api/v1/addresses` — [routes](../backend/src/modules/address/address.routes.js) · [validator](../backend/src/modules/address/address.validator.js)

| Method   | Path                  | Access | Notes                                        |
| :------- | :-------------------- | :----- | :------------------------------------------- |
| `POST`   | `/`                   | `CUS`  | Create address (first address auto-default)  |
| `GET`    | `/`                   | `CUS`  | List own addresses                           |
| `GET`    | `/:addressId`         | `CUS`  | Address detail                               |
| `PATCH`  | `/:addressId/default` | `CUS`  | Switch default address (transactional)       |
| `PATCH`  | `/:addressId`         | `CUS`  | Update address (cannot unset active default) |
| `DELETE` | `/:addressId`         | `CUS`  | Delete non-default address                   |

#### `/api/v1/dispatchers` — [routes](../backend/src/modules/dispatcher/dispatcher.routes.js) · [validator](../backend/src/modules/dispatcher/dispatcher.validator.js)

| Method  | Path                      | Access | Notes                                    |
| :------ | :------------------------ | :----- | :--------------------------------------- |
| `GET`   | `/me`                     | `DIS`  | Own dispatcher profile                   |
| `GET`   | `/me/dashboard`           | `DIS`  | Warehouse-scoped dispatch stats          |
| `GET`   | `/me/resources`           | `DIS`  | Available dispatch resources             |
| `POST`  | `/`                       | `ADM`  | Create dispatcher profile                |
| `GET`   | `/`                       | `ADM`  | List dispatchers                         |
| `GET`   | `/code/:dispatcherCode`   | `ADM`  | Lookup by `DIS-` code                    |
| `GET`   | `/user/:userId`           | `ADM`  | Lookup by `userId`                       |
| `GET`   | `/:dispatcherId`          | `ADM`  | Detail by ID                             |
| `PATCH` | `/:dispatcherId/transfer` | `ADM`  | Transfer dispatcher to another warehouse |
| `PATCH` | `/:dispatcherId`          | `ADM`  | Update dispatcher                        |

#### `/api/v1/staffs` — [routes](../backend/src/modules/staff/staff.routes.js) · [validator](../backend/src/modules/staff/staff.validator.js)

| Method  | Path                 | Access | Notes                               |
| :------ | :------------------- | :----- | :---------------------------------- |
| `GET`   | `/me`                | `WHS`  | Own warehouse staff profile         |
| `POST`  | `/`                  | `ADM`  | Create staff profile                |
| `GET`   | `/`                  | `ADM`  | List staff                          |
| `GET`   | `/user/:userId`      | `ADM`  | Lookup by `userId`                  |
| `GET`   | `/code/:staffCode`   | `ADM`  | Lookup by `ST-` code                |
| `GET`   | `/:staffId`          | `ADM`  | Detail by ID                        |
| `PATCH` | `/:staffId/transfer` | `ADM`  | Transfer staff to another warehouse |

#### `/api/v1/drivers` — [routes](../backend/src/modules/driver/driver.routes.js) · [validator](../backend/src/modules/driver/driver.validator.js)

| Method  | Path                       | Access       | Notes                       |
| :------ | :------------------------- | :----------- | :-------------------------- |
| `GET`   | `/me`                      | `DRV`        | Own driver profile          |
| `POST`  | `/`                        | `ADM`        | Create driver profile       |
| `GET`   | `/`                        | `ADM`, `FLT` | List drivers                |
| `GET`   | `/code/:driverCode`        | `ADM`, `FLT` | Lookup by `DR-` code        |
| `GET`   | `/:driverId`               | `ADM`, `FLT` | Detail by ID                |
| `PATCH` | `/:driverId/renew-license` | `ADM`, `FLT` | Renew driver license expiry |
| `PATCH` | `/:driverId`               | `ADM`, `FLT` | Update driver profile       |

#### `/api/v1/accountants` — [routes](../backend/src/modules/accountant/accountant.routes.js) · [validator](../backend/src/modules/accountant/accountant.validator.js)

| Method | Path                    | Access | Notes                     |
| :----- | :---------------------- | :----- | :------------------------ |
| `GET`  | `/me`                   | `ACC`  | Own accountant profile    |
| `POST` | `/`                     | `ADM`  | Create accountant profile |
| `GET`  | `/`                     | `ADM`  | List accountants          |
| `GET`  | `/code/:accountantCode` | `ADM`  | Lookup by `ACC-` code     |
| `GET`  | `/user/:userId`         | `ADM`  | Lookup by `userId`        |
| `GET`  | `/:accountantId`        | `ADM`  | Detail by ID              |

#### `/api/v1/fleet-managers` — [routes](../backend/src/modules/fleetManager/fleetManager.routes.js) · [validator](../backend/src/modules/fleetManager/fleetManager.validator.js)

| Method | Path                      | Access | Notes                        |
| :----- | :------------------------ | :----- | :--------------------------- |
| `GET`  | `/me`                     | `FLT`  | Own fleet manager profile    |
| `POST` | `/`                       | `ADM`  | Create fleet manager profile |
| `GET`  | `/`                       | `ADM`  | List fleet managers          |
| `GET`  | `/code/:fleetManagerCode` | `ADM`  | Lookup by `FM-` code         |
| `GET`  | `/user/:userId`           | `ADM`  | Lookup by `userId`           |
| `GET`  | `/:fleetManagerId`        | `ADM`  | Detail by ID                 |

---

### 3.3. Orders, Routes & Trips

#### `/api/v1/orders` — [routes](../backend/src/modules/order/order.routes.js) · [validator](../backend/src/modules/order/order.validator.js)

| Method   | Path                             | Access                            | Notes                                                                    |
| :------- | :------------------------------- | :-------------------------------- | :----------------------------------------------------------------------- |
| `GET`    | `/public/tracking/:orderCode`    | `AUTH`                            | Public-fields tracking lookup by `ORD-` code                             |
| `POST`   | `/`                              | `ADM`, `CUS`                      | **`Idempotency-Key` required**; checks B2B credit for postpaid           |
| `GET`    | `/stats`                         | `ADM`, `DIS`                      | Order statistics                                                         |
| `GET`    | `/my-orders`                     | `CUS`                             | Customer's own orders                                                    |
| `GET`    | `/trip/:tripId`                  | `ADM`, `DIS`, `FLT`, `ACC`, `DRV` | Orders assigned to a trip                                                |
| `POST`   | `/assign-trip`                   | `ADM`, `DIS`                      | Bulk assign orders to trip (checks capacity `cm³ ↔ m³`)                  |
| `POST`   | `/unassign-trip`                 | `ADM`, `DIS`                      | Bulk unassign orders from trip                                           |
| `POST`   | `/:orderId/pickup`               | `ADM`, `DIS`, `DRV`               | Confirm `picked_up` or log `failed` pickup                               |
| `POST`   | `/:orderId/delivered`            | `ADM`, `DIS`, `DRV`               | **POD upload** (`podImage`, 5 MB); enforces exact COD collection         |
| `POST`   | `/:orderId/cancel`               | `ADM`, `DIS`, `CUS`               | Cancel (`created`/`driver_assigned`/`pickup_scheduled`) + wallet refund  |
| `GET`    | `/code/:orderCode`               | `ADM`, `DIS`, `ACC`, `DRV`, `CUS` | Lookup by `ORD-` code                                                    |
| `GET`    | `/:orderId/tracking-logs/latest` | `ADM`, `DIS`, `DRV`, `CUS`        | Latest tracking log                                                      |
| `GET`    | `/:orderId/tracking-logs`        | `ADM`, `DIS`, `DRV`, `CUS`        | Tracking log history                                                     |
| `POST`   | `/:orderId/tracking-logs`        | `ADM`, `DIS`, `DRV`               | Add tracking log (blocks direct `stored`/`picked_up`)                    |
| `GET`    | `/:orderId`                      | `ADM`, `DIS`, `ACC`, `DRV`, `CUS` | Order detail                                                             |
| `GET`    | `/`                              | `ADM`, `DIS`, `ACC`               | List orders (`warehouseScope`: `origin`\|`destination`\|`all` for `DIS`) |
| `PATCH`  | `/:orderId`                      | `ADM`, `DIS`                      | Update order (respects terminal & `codSettled` locks)                    |
| `DELETE` | `/:orderId`                      | `ADM`, `DIS`                      | Soft delete (`created` only)                                             |

#### `/api/v1/routes` — [routes](../backend/src/modules/route/route.routes.js) · [validator](../backend/src/modules/route/route.validator.js)

| Method   | Path                | Access       | Notes                                                                  |
| :------- | :------------------ | :----------- | :--------------------------------------------------------------------- |
| `POST`   | `/`                 | `ADM`, `DIS` | Create/reactivate route (`DIS` cannot create `warehouse_to_warehouse`) |
| `GET`    | `/`                 | `ADM`, `DIS` | List routes (`DIS` warehouse-scoped)                                   |
| `GET`    | `/:routeId`         | `ADM`, `DIS` | Route detail                                                           |
| `PATCH`  | `/:routeId`         | `ADM`, `DIS` | Update unreferenced route                                              |
| `PATCH`  | `/:routeId/status`  | `ADM`, `DIS` | Toggle `active`/`inactive`                                             |
| `DELETE` | `/:routeId`         | `ADM`        | Soft delete unreferenced route                                         |
| `PATCH`  | `/:routeId/restore` | `ADM`        | Restore soft-deleted route                                             |

#### `/api/v1/trips` — [routes](../backend/src/modules/trip/trip.routes.js) · [validator](../backend/src/modules/trip/trip.validator.js)

| Method   | Path                       | Access                            | Notes                                                      |
| :------- | :------------------------- | :-------------------------------- | :--------------------------------------------------------- |
| `POST`   | `/`                        | `ADM`, `DIS`                      | Create `pending_assignment` trip (`TRIP-`)                 |
| `GET`    | `/`                        | `ADM`, `DIS`, `FLT`, `ACC`, `DRV` | List trips (scoped by role)                                |
| `GET`    | `/code/:tripCode`          | `ADM`, `DIS`, `FLT`, `ACC`, `DRV` | Lookup by `TRIP-` code                                     |
| `GET`    | `/:tripId`                 | `ADM`, `DIS`, `FLT`, `ACC`, `DRV` | Trip detail                                                |
| `PATCH`  | `/:tripId`                 | `ADM`, `DIS`                      | Update trip (re-checks schedule overlap)                   |
| `DELETE` | `/:tripId`                 | `ADM`, `DIS`                      | Soft delete (blocked if `in_progress` or has orders)       |
| `PATCH`  | `/:tripId/restore`         | `ADM`, `DIS`                      | Restore trip (re-checks overlap)                           |
| `POST`   | `/:tripId/assign-fleet`    | `ADM`, `FLT`                      | Assign driver & vehicle (`pending_assignment` → `planned`) |
| `POST`   | `/:tripId/reassign`        | `ADM`, `FLT`                      | Reassign driver/vehicle (`planned` only, reason required)  |
| `GET`    | `/:tripId/assignments`     | `ADM`, `FLT`                      | Assignment history                                         |
| `GET`    | `/:tripId/audit-logs`      | `ADM`, `DIS`, `FLT`               | Trip audit trail                                           |
| `POST`   | `/:tripId/tracking`        | `ADM`, `DIS`, `FLT`, `DRV`        | Drives `departed`/`completed`/`cancelled` lifecycle hooks  |
| `GET`    | `/:tripId/tracking`        | `ADM`, `DIS`, `FLT`, `DRV`        | Trip tracking logs                                         |
| `GET`    | `/:tripId/tracking/latest` | `ADM`, `DIS`, `FLT`, `DRV`        | Latest trip tracking log                                   |
| `POST`   | `/:tripId/expenses`        | `ADM`, `DIS`, `DRV`               | **`Idempotency-Key` required**                             |
| `GET`    | `/:tripId/expenses`        | `ADM`, `DIS`, `FLT`, `ACC`, `DRV` | List trip expenses                                         |
| `GET`    | `/:tripId/expenses/total`  | `ADM`, `DIS`, `FLT`, `ACC`        | Aggregated trip expense total                              |
| `PATCH`  | `/expenses/:expenseId`     | `ADM`, `ACC`                      | Update trip expense                                        |
| `DELETE` | `/expenses/:expenseId`     | `ADM`, `ACC`                      | Delete trip expense                                        |

---

### 3.4. Fleet, Vehicles & Maintenance

#### `/api/v1/vehicles` — [routes](../backend/src/modules/vehicle/vehicle.routes.js) · [validator](../backend/src/modules/vehicle/vehicle.validator.js)

_(All 30 routes require `ADM` or `FLT`)_

| Group                 | Endpoints                                                                                                                                                                                                                                                                                                                                       |
| :-------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vehicle Types (8)** | `POST /types`, `GET /types`, `GET /types/deleted`, `GET /types/name/:vehicleTypeName`, `GET /types/:vehicleTypeId`, `PATCH /types/:vehicleTypeId/restore`, `PATCH /types/:vehicleTypeId`, `DELETE /types/:vehicleTypeId`                                                                                                                        |
| **Vehicles (13)**     | `POST /`, `GET /`, `GET /expired-registration`, `GET /expired-insurance`, `GET /plate/:plateNumber`, `GET /:vehicleId`, `PATCH /:vehicleId/status`, `PATCH /:vehicleId/odometer`, `PATCH /:vehicleId/renew-registration`, `PATCH /:vehicleId/renew-insurance`, `PATCH /:vehicleId`, `GET /:vehicleId/usage-logs`, `GET /:vehicleId/usage-stats` |
| **Usage Logs (9)**    | `POST /usage-logs`, `GET /usage-logs`, `GET /usage-logs/trip/:tripId`, `GET /usage-logs/driver/:driverId`, `GET /usage-logs/:logId`, `PATCH /usage-logs/:logId/checkout`, `PATCH /usage-logs/:logId`, `DELETE /usage-logs/:logId`, `PATCH /usage-logs/:logId/restore`                                                                           |

#### `/api/v1/maintenance` — [routes](../backend/src/modules/maintenance/maintenance.routes.js) · [validator](../backend/src/modules/maintenance/maintenance.validator.js)

| Method   | Path                             | Access              | Notes                                                                 |
| :------- | :------------------------------- | :------------------ | :-------------------------------------------------------------------- |
| `POST`   | `/schedules`                     | `ADM`, `FLT`        | Create maintenance schedule (`frequencyMonths` / `frequencyKm`)       |
| `GET`    | `/schedules`                     | `ADM`, `FLT`        | List schedules                                                        |
| `GET`    | `/schedules/upcoming`            | `ADM`, `FLT`        | Upcoming schedules (`daysAhead`, default `7` or `<= 500` km)          |
| `GET`    | `/schedules/vehicles/:vehicleId` | `ADM`, `FLT`        | Schedules by vehicle                                                  |
| `GET`    | `/schedules/:scheduleId`         | `ADM`, `FLT`        | Schedule detail                                                       |
| `PATCH`  | `/schedules/:scheduleId`         | `ADM`, `FLT`        | Update schedule & recalculate due date/km                             |
| `DELETE` | `/schedules/:scheduleId`         | `ADM`, `FLT`        | Soft delete schedule                                                  |
| `PATCH`  | `/schedules/:scheduleId/restore` | `ADM`, `FLT`        | Restore schedule                                                      |
| `POST`   | `/logs`                          | `ADM`, `FLT`        | Create initial `scheduled` maintenance log                            |
| `GET`    | `/logs`                          | `ADM`, `FLT`        | List maintenance logs                                                 |
| `GET`    | `/logs/:logId`                   | `ADM`, `FLT`        | Maintenance log detail                                                |
| `POST`   | `/logs/:logId/events`            | `ADM`, `FLT`        | Append immutable status event (`in_progress`/`completed`/`cancelled`) |
| `GET`    | `/costs/total`                   | `ADM`, `FLT`, `ACC` | Total completed maintenance cost                                      |
| `GET`    | `/costs/vehicles/:vehicleId`     | `ADM`, `FLT`, `ACC` | Completed maintenance cost by vehicle                                 |

---

### 3.5. Warehouses, Goods & Inventory

#### `/api/v1/warehouses` — [routes](../backend/src/modules/warehouse/warehouse.routes.js) · [validator](../backend/src/modules/warehouse/warehouse.validator.js)

| Method   | Path                    | Access       | Notes                                             |
| :------- | :---------------------- | :----------- | :------------------------------------------------ |
| `POST`   | `/`                     | `ADM`        | Create warehouse                                  |
| `GET`    | `/`                     | `ADM`        | List warehouses                                   |
| `GET`    | `/:warehouseId`         | `ADM`, `WHS` | Detail (`WHS` scoped to own warehouse)            |
| `PATCH`  | `/:warehouseId/status`  | `ADM`        | Change status (checks personnel/inventory guards) |
| `PATCH`  | `/:warehouseId/restore` | `ADM`        | Restore soft-deleted warehouse                    |
| `PATCH`  | `/:warehouseId`         | `ADM`        | Update warehouse                                  |
| `DELETE` | `/:warehouseId`         | `ADM`        | Soft delete (checks personnel/inventory guards)   |

#### `/api/v1/goods-categories` — [routes](../backend/src/modules/goodsCategory/goodsCategory.routes.js) · [validator](../backend/src/modules/goodsCategory/goodsCategory.validator.js)

| Method   | Path                        | Access | Notes                |
| :------- | :-------------------------- | :----- | :------------------- |
| `POST`   | `/`                         | `ADM`  | Create category      |
| `GET`    | `/`                         | `AUTH` | List categories      |
| `GET`    | `/:goodsCategoryId`         | `AUTH` | Category detail      |
| `PATCH`  | `/:goodsCategoryId`         | `ADM`  | Update category      |
| `DELETE` | `/:goodsCategoryId`         | `ADM`  | Soft delete category |
| `PATCH`  | `/:goodsCategoryId/restore` | `ADM`  | Restore category     |

#### `/api/v1/inventories` — [routes](../backend/src/modules/inventory/inventory.routes.js) · [validator](../backend/src/modules/inventory/inventory.validator.js)

| Method  | Path                      | Access       | Notes                                          |
| :------ | :------------------------ | :----------- | :--------------------------------------------- |
| `GET`   | `/`                       | `ADM`, `WHS` | List inventory (`WHS` forced to own warehouse) |
| `GET`   | `/order/:orderId`         | `ADM`, `WHS` | Inventory by order                             |
| `PATCH` | `/:inventoryId/location`  | `ADM`, `WHS` | Update rack/zone (`in_stock` only)             |
| `PATCH` | `/:inventoryId/condition` | `ADM`, `WHS` | Update `good`/`damaged` (`in_stock` only)      |
| `GET`   | `/summary`                | `ADM`, `WHS` | Warehouse inventory summary                    |
| `GET`   | `/:inventoryId`           | `ADM`, `WHS` | Inventory detail                               |

#### `/api/v1/receipts` — [routes](../backend/src/modules/receipt/receipt.routes.js) · [validator](../backend/src/modules/receipt/receipt.validator.js)

| Method  | Path                 | Access       | Notes                                                        |
| :------ | :------------------- | :----------- | :----------------------------------------------------------- |
| `POST`  | `/`                  | `ADM`, `WHS` | Create `RC-` receipt (`picked_up`/`transporting` → `stored`) |
| `GET`   | `/`                  | `ADM`, `WHS` | List receipts (`WHS` warehouse-scoped)                       |
| `GET`   | `/code/:receiptCode` | `ADM`, `WHS` | Lookup by `RC-` code                                         |
| `GET`   | `/order/:orderId`    | `ADM`, `WHS` | Receipts for an order                                        |
| `GET`   | `/:receiptId`        | `ADM`, `WHS` | Receipt detail                                               |
| `PATCH` | `/:receiptId/cancel` | `ADM`, `WHS` | Cancel & rollback order (`WHS` must be `receivedBy`)         |
| `PATCH` | `/:receiptId`        | `ADM`, `WHS` | Update `note` / `condition`                                  |

#### `/api/v1/issues` — [routes](../backend/src/modules/issue/issue.routes.js) · [validator](../backend/src/modules/issue/issue.validator.js)

| Method  | Path               | Access              | Notes                                                               |
| :------ | :----------------- | :------------------ | :------------------------------------------------------------------ |
| `POST`  | `/`                | `ADM`, `WHS`        | Create `IS-` issue (`stored` → `transporting`/`out_for_delivery`)   |
| `GET`   | `/`                | `ADM`, `WHS`        | List issues (`WHS` warehouse-scoped)                                |
| `GET`   | `/code/:issueCode` | `ADM`, `WHS`        | Lookup by `IS-` code                                                |
| `GET`   | `/order/:orderId`  | `ADM`, `WHS`        | Issues for an order                                                 |
| `GET`   | `/trip/:tripId`    | `ADM`, `WHS`, `DRV` | Issues linked to a trip                                             |
| `GET`   | `/:issueId`        | `ADM`, `WHS`        | Issue detail                                                        |
| `PATCH` | `/:issueId/cancel` | `ADM`, `WHS`        | Cancel (`trip.status === "planned"` only; `WHS` must be `issuedBy`) |
| `PATCH` | `/:issueId`        | `ADM`, `WHS`        | Update `note`                                                       |

---

### 3.6. Pricing, Payments, Invoices, Wallet & COD Settlements

#### `/api/v1/pricing` — [routes](../backend/src/modules/pricing/pricing.routes.js) · [validator](../backend/src/modules/pricing/pricing.validator.js)

| Method   | Path         | Access | Notes                                                           |
| :------- | :----------- | :----- | :-------------------------------------------------------------- |
| `POST`   | `/calculate` | `AUTH` | Calculate shipping fee (volumetric weight + routing + discount) |
| `GET`    | `/rates`     | `AUTH` | List shipping rates                                             |
| `GET`    | `/rates/:id` | `AUTH` | Shipping rate detail                                            |
| `POST`   | `/rates`     | `ADM`  | Create shipping rate                                            |
| `PUT`    | `/rates/:id` | `ADM`  | Update shipping rate                                            |
| `DELETE` | `/rates/:id` | `ADM`  | Delete shipping rate                                            |

#### `/api/v1/payments` — [routes](../backend/src/modules/payment/payment.routes.js) · [validator](../backend/src/modules/payment/payment.validator.js)

| Method  | Path                 | Access                     | Notes                                                                |
| :------ | :------------------- | :------------------------- | :------------------------------------------------------------------- |
| `POST`  | `/`                  | `ADM`, `ACC`, `CUS`        | **`Idempotency-Key` required**; wallet immediate or VietQR `pending` |
| `POST`  | `/driver-remit`      | `DRV`                      | **`Idempotency-Key` required**; exact COD remittance sum             |
| `PATCH` | `/:paymentId/verify` | `ADM`, `ACC`               | Approve (`completed`) or reject (`failed`) pending payment           |
| `POST`  | `/:paymentId/refund` | `ADM`                      | Partial/full refund + invoice/order/wallet reversal                  |
| `GET`   | `/stats`             | `ADM`, `ACC`               | Payment statistics                                                   |
| `GET`   | `/my-payments`       | `CUS`, `DRV`               | Own payments / remittances                                           |
| `GET`   | `/code/:paymentCode` | `ADM`, `ACC`, `CUS`, `DRV` | Lookup by `PAY` code                                                 |
| `GET`   | `/:paymentId`        | `ADM`, `ACC`, `CUS`, `DRV` | Payment detail                                                       |
| `GET`   | `/`                  | `ADM`, `ACC`               | List all payments                                                    |

#### `/api/v1/invoices` — [routes](../backend/src/modules/invoice/invoice.routes.js) · [validator](../backend/src/modules/invoice/invoice.validator.js)

| Method  | Path                     | Access              | Notes                                                                  |
| :------ | :----------------------- | :------------------ | :--------------------------------------------------------------------- |
| `POST`  | `/`                      | `ADM`, `ACC`        | **`Idempotency-Key` required**; `orderIds`, `billingPeriod`, or manual |
| `GET`   | `/stats`                 | `ADM`, `ACC`        | Invoice statistics                                                     |
| `POST`  | `/trigger-overdue-check` | `ADM`, `ACC`        | Manual trigger for `invoiceOverdue` job                                |
| `GET`   | `/my-invoices`           | `CUS`               | Customer's own invoices                                                |
| `GET`   | `/code/:invoiceCode`     | `ADM`, `ACC`, `CUS` | Lookup by `INV` code                                                   |
| `GET`   | `/:invoiceId`            | `ADM`, `ACC`, `CUS` | Invoice detail                                                         |
| `GET`   | `/`                      | `ADM`, `ACC`        | List all invoices                                                      |
| `PATCH` | `/:invoiceId/issue`      | `ADM`, `ACC`        | Transition `draft` → `issued`                                          |
| `PATCH` | `/:invoiceId/cancel`     | `ADM`, `ACC`        | Cancel unpaid invoice with `pendingAmount === 0`                       |
| `PATCH` | `/:invoiceId`            | `ADM`, `ACC`        | Update `draft` invoice                                                 |

#### `/api/v1/wallet-transactions` — [routes](../backend/src/modules/walletTransaction/walletTransaction.routes.js) · [validator](../backend/src/modules/walletTransaction/walletTransaction.validator.js)

| Method | Path               | Access              | Notes                                                                   |
| :----- | :----------------- | :------------------ | :---------------------------------------------------------------------- |
| `POST` | `/top-up`          | `CUS`               | **`Idempotency-Key` required**; creates pending `wallet_top_up` Payment |
| `POST` | `/adjustment`      | `ADM`, `ACC`        | **`Idempotency-Key` required**; manual `credit`/`debit` with reason     |
| `GET`  | `/my-transactions` | `CUS`               | Customer's wallet ledger                                                |
| `GET`  | `/code/:code`      | `ADM`, `ACC`, `CUS` | Lookup by `WTRX` code                                                   |
| `GET`  | `/:id`             | `ADM`, `ACC`, `CUS` | Transaction detail                                                      |
| `GET`  | `/`                | `ADM`, `ACC`        | List all wallet transactions                                            |

#### `/api/v1/cod-settlements` — [routes](../backend/src/modules/codSettlement/codSettlement.routes.js) · [validator](../backend/src/modules/codSettlement/codSettlement.validator.js)

| Method  | Path              | Access                     | Notes                                                                       |
| :------ | :---------------- | :------------------------- | :-------------------------------------------------------------------------- |
| `POST`  | `/generate`       | `ADM`, `ACC`               | **`Idempotency-Key` required**; creates `draft` `SET` & claims `codSettled` |
| `PATCH` | `/:id/confirm`    | `ADM`, `ACC`               | `draft` → `confirmed`                                                       |
| `POST`  | `/:id/complete`   | `ADM`, `ACC`               | **`Idempotency-Key` required**; `confirmed` → `completed` (+ wallet credit) |
| `POST`  | `/:id/cancel`     | `ADM`, `ACC`               | Cancel `draft`/`confirmed` & release `codSettled`                           |
| `GET`   | `/my-settlements` | `CUS`                      | Customer's own COD settlements                                              |
| `GET`   | `/code/:code`     | `ADM`, `DIS`, `ACC`, `CUS` | Lookup by `SET` code (`DIS` warehouse-scoped)                               |
| `GET`   | `/:id`            | `ADM`, `DIS`, `ACC`, `CUS` | Settlement detail                                                           |
| `GET`   | `/`               | `ADM`, `DIS`, `ACC`        | List settlements                                                            |

---

### 3.7. Dashboards, Notifications, Feedback & Failure Reasons

#### `/api/v1/dashboard` — [routes](../backend/src/modules/dashboard/dashboard.routes.js) · [validator](../backend/src/modules/dashboard/dashboard.validator.js)

| Method | Path                  | Access              | Notes                                  |
| :----- | :-------------------- | :------------------ | :------------------------------------- |
| `GET`  | `/overview`           | `ADM`, `ACC`        | System KPI overview                    |
| `GET`  | `/driver-performance` | `ADM`, `ACC`, `FLT` | Driver metrics                         |
| `GET`  | `/fleet-status`       | `ADM`, `ACC`, `FLT` | Fleet availability & maintenance stats |

#### `/api/v1/notifications` — [routes](../backend/src/modules/notification/notification.routes.js) · [validator](../backend/src/modules/notification/notification.validator.js)

| Method  | Path        | Access | Notes                              |
| :------ | :---------- | :----- | :--------------------------------- |
| `GET`   | `/`         | `AUTH` | Own notifications                  |
| `PATCH` | `/read-all` | `AUTH` | Mark all own notifications as read |
| `PATCH` | `/:id/read` | `AUTH` | Mark one notification as read      |

#### `/api/v1/feedbacks` — [routes](../backend/src/modules/feedback/feedback.routes.js) · [validator](../backend/src/modules/feedback/feedback.validator.js)

| Method | Path              | Access                     | Notes                                                            |
| :----- | :---------------- | :------------------------- | :--------------------------------------------------------------- |
| `POST` | `/`               | `CUS`                      | Submit feedback once per delivered order (updates driver rating) |
| `POST` | `/:id/reply`      | `ADM`                      | Admin reply                                                      |
| `GET`  | `/order/:orderId` | `ADM`, `DIS`, `DRV`, `CUS` | Feedback by order                                                |
| `GET`  | `/:id`            | `ADM`, `DIS`, `DRV`, `CUS` | Feedback detail                                                  |
| `GET`  | `/`               | `ADM`, `DIS`, `DRV`, `CUS` | List feedback                                                    |

#### `/api/v1/failure-reasons` — [routes](../backend/src/modules/failureReason/failureReason.routes.js) · [validator](../backend/src/modules/failureReason/failureReason.validator.js)

| Method   | Path                | Access                     | Notes                                                                        |
| :------- | :------------------ | :------------------------- | :--------------------------------------------------------------------------- |
| `POST`   | `/`                 | `ADM`, `DIS`, `DRV`        | Log failure (+1 `deliveryAttempts`; auto-`returned` at `>= 3` on non-pickup) |
| `GET`    | `/stats`            | `ADM`, `DIS`               | Failure reason stats                                                         |
| `GET`    | `/`                 | `ADM`, `DIS`, `DRV`        | List failure reasons                                                         |
| `GET`    | `/order/:orderId`   | `ADM`, `DIS`, `DRV`, `CUS` | Failure history for an order                                                 |
| `GET`    | `/trip/:tripId`     | `ADM`, `DIS`, `DRV`        | Failure history for a trip                                                   |
| `GET`    | `/:failureReasonId` | `ADM`, `DIS`, `DRV`        | Detail                                                                       |
| `PATCH`  | `/:failureReasonId` | `ADM`, `DIS`               | Update failure reason                                                        |
| `DELETE` | `/:failureReasonId` | `ADM`                      | Delete failure reason                                                        |
