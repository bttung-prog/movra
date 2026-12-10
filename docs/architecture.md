# System Architecture & RBAC

This document describes the overall architecture of the Movra backend (`backend/src/`), the HTTP request pipeline, the 30-module map, the 7-role RBAC model, and background schedulers (`node-cron`).

---

## 1. Server Startup & Graceful Shutdown

Application bootstrap lives in [`backend/src/server.js`](../backend/src/server.js):

1. Loads environment variables via `dotenv/config`.
2. Connects to MongoDB via `connectDB()` ([`configs/db.connect.js`](../backend/src/configs/db.connect.js)) — exits with code `1` on failure.
3. Initializes all scheduled cron jobs via `initSchedulers()` ([`jobs/index.js`](../backend/src/jobs/index.js)).
4. Starts the Express HTTP server on `PORT` (default `5000`).
5. **Graceful Shutdown**: On `SIGTERM` or `SIGINT`, calls `stopSchedulers()` to halt all cron tasks, then calls `server.close()` before exiting (`process.exit(0)`).

---

## 2. Layered Architecture & Request Pipeline

### 2.1. Global Middleware Pipeline ([`app.js`](../backend/src/app.js) & [`index.js`](../backend/src/index.js))

```mermaid
flowchart LR
    Req["HTTP Request"] --> Proxy["trust proxy = 1"]
    Proxy --> Sec["helmet + morgan + cors (credentials: true)"]
    Sec --> Parse["json + urlencoded + cookieParser"]
    Parse --> Static["/uploads (static)"]
    Parse --> Api["/api/v1"]
    Api --> AuthRoute["/auth (public + origin check + rate limit)"]
    Api --> AuthMW["authMiddleware (Bearer JWT)"]
    AuthMW --> Modules["28 module routers"]
    Modules --> RouteMW["authorize -> idempotency -> upload -> validate"]
    RouteMW --> Controller["Controller -> Service -> Repository -> Model"]
    Controller --> Res["ApiResponse JSON"]
    RouteMW -. error .-> ErrMW["errorMiddleware (Winston + ApiResponse.error)"]
    Controller -. error .-> ErrMW
```

**Shared middlewares in [`backend/src/middlewares/`](../backend/src/middlewares/):**

| Middleware                  | Responsibility                                                                                                                                                                                                                                                                                                                                                                                        |
| :-------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth.middleware.js`        | Extracts `Authorization: Bearer <token>`, verifies the JWT access token, and attaches the decoded payload to `req.user`. Returns `401` if missing, expired, or invalid.                                                                                                                                                                                                                               |
| `authorize.middleware.js`   | Enforces `allowedRoles` **with live database verification** (see Section 4.2).                                                                                                                                                                                                                                                                                                                        |
| `validate.middleware.js`    | Validates `req.body` / `req.query` / `req.params` using Joi (`abortEarly: false`, `stripUnknown: true`) with Vietnamese error messages (`JOI_VI_MESSAGES`), returning HTTP `400` with an `errors` array.                                                                                                                                                                                              |
| `idempotency.middleware.js` | Prevents duplicate mutating requests scoped by `(userId, Idempotency-Key / X-Idempotency-Key)`. Hashes `{ method, endpoint, body }`: payload mismatch returns `422`, in-flight request returns `409`, completed record replays the cached JSON response with `X-Cache-Lookup: HIT` and `Idempotent-Replayed: true`. Deletes the record if status `>= 300` or the connection closes before completion. |
| `rateLimit.middleware.js`   | Wrapper around `express-rate-limit` (`standardHeaders: "draft-8"`), throwing `ApiError(429)` on limit exceeded. Applied on `/auth`: OTP request (`10 req / 15m`), OTP verify (`15 req / 15m`), login (`20 req / 15m`).                                                                                                                                                                                |
| `upload.middleware.js`      | Multer disk storage saving POD images into `backend/uploads/pod/`, max **5 MB**, allowing `jpeg`/`jpg`/`png`/`webp`. `validatePodImage` inspects the first 12 bytes (magic bytes) to verify true image headers and deletes invalid files immediately with `400`.                                                                                                                                      |
| `error.middleware.js`       | Centralized error handler: logs via Winston (`warn` for `< 500`, `error` with stack trace for `>= 500`). Formats `ApiError` with its explicit status/message/errors; masks unexpected errors as generic `500`.                                                                                                                                                                                        |

### 2.2. Five-Layer Module Pattern

Each feature module under [`backend/src/modules/`](../backend/src/modules/) follows a 5-layer structure (supported by Joi validators in the route chain):

1. **Routes (`*.routes.js`)**: Defines HTTP endpoints and chains `authorize`, `idempotency`, `upload`, and `validate` middlewares before controllers.
2. **Controllers (`*.controller.js`)**: Handles the HTTP boundary (reads `params`, `query`, `body`, `user`, `file`), invokes services, and returns standardized `ApiResponse` payloads.
3. **Services (`*.service.js`)**: Implements domain rules, permission/scope checks, MongoDB transaction boundaries, and cross-module coordination.
4. **Repositories (`*.repository.js`)**: Encapsulates Mongoose queries and writes, isolating persistence details from business logic.
5. **Models (`*.js`)**: Defines Mongoose schemas, validation constraints, `ObjectId` references, timestamps, and indexes.

---

## 3. 30-Module Map (`backend/src/modules/`)

Out of 30 module directories, **29 modules mount HTTP routers under `/api/v1`** (in [`backend/src/index.js`](../backend/src/index.js): `/auth` plus 28 routers behind `authMiddleware`) and **1 internal module** (`idempotency`) backs the idempotency middleware.

| Domain Group                | Module              | Base Path (`/api/v1/...`) | Summary                                                                                                                     |
| :-------------------------- | :------------------ | :------------------------ | :-------------------------------------------------------------------------------------------------------------------------- |
| **Auth & Accounts**         | `auth`              | `/auth`                   | Registration + email OTP, forgot/reset password, change password, login, refresh cookie, logout                             |
|                             | `user`              | `/users`                  | Current user profile endpoints (`/me`)                                                                                      |
|                             | `admin`             | `/admin`                  | System-wide user administration (`/admin/users`)                                                                            |
| **Profiles & Customers**    | `customer`          | `/customers`              | B2B customer profiles (company, tax code, credit limits, payment terms, contract discounts, credit history)                 |
|                             | `address`           | `/addresses`              | Customer reusable pickup/delivery address book with GPS coordinates                                                         |
|                             | `dispatcher`        | `/dispatchers`            | Warehouse-assigned dispatcher profiles, dispatcher dashboard & resources (`/me/dashboard`, `/me/resources`)                 |
|                             | `staff`             | `/staffs`                 | Warehouse-assigned staff profiles (`warehouse_staff`)                                                                       |
|                             | `driver`            | `/drivers`                | Driver profiles, license renewal, active status                                                                             |
|                             | `accountant`        | `/accountants`            | Accountant profiles                                                                                                         |
|                             | `fleetManager`      | `/fleet-managers`         | Fleet manager profiles                                                                                                      |
| **Orders & Dispatch**       | `order`             | `/orders`                 | Order creation/cancellation, fee snapshots, trip assignment, pickup/delivery updates, POD, tracking logs                    |
|                             | `route`             | `/routes`                 | Shipping routes, distance lookup (TrackAsia / Haversine), transit hubs                                                      |
|                             | `trip`              | `/trips`                  | Trip scheduling (`pickup`, `delivery`, `transfer`), fleet assignment, capacity checks, trip expenses, tracking & audit logs |
| **Fleet & Maintenance**     | `vehicle`           | `/vehicles`               | Vehicles, vehicle types (`vehicleType`), registration/insurance expiry, usage logs & stats                                  |
|                             | `maintenance`       | `/maintenance`            | Maintenance schedules, logs, events, and vehicle maintenance cost queries                                                   |
| **Warehouse & Goods**       | `warehouse`         | `/warehouses`             | Warehouse records and coordinates                                                                                           |
|                             | `goodsCategory`     | `/goods-categories`       | Goods category catalog                                                                                                      |
|                             | `inventory`         | `/inventories`            | Warehouse inventory tracking (location, condition, summary)                                                                 |
|                             | `receipt`           | `/receipts`               | Warehouse inbound receipts                                                                                                  |
|                             | `issue`             | `/issues`                 | Warehouse outbound issues                                                                                                   |
| **Billing & Finance**       | `pricing`           | `/pricing`                | Shipping rate tables (`shippingRate`) and shipping fee calculation                                                          |
|                             | `payment`           | `/payments`               | Wallet & VietQR bank payments, manual transfer verification, refunds, driver COD remittance                                 |
|                             | `invoice`           | `/invoices`               | Single & consolidated period invoices, VAT calculation, payment allocation, overdue checks                                  |
|                             | `walletTransaction` | `/wallet-transactions`    | Customer wallet top-ups, manual adjustments, and transaction ledger                                                         |
|                             | `codSettlement`     | `/cod-settlements`        | COD collection & customer settlement lifecycle                                                                              |
| **Reporting & Support**     | `dashboard`         | `/dashboard`              | System overview (`/overview`), driver performance (`/driver-performance`), fleet status (`/fleet-status`)                   |
|                             | `notification`      | `/notifications`          | Per-user in-app notifications                                                                                               |
|                             | `feedback`          | `/feedbacks`              | Customer order feedback & admin replies                                                                                     |
|                             | `failureReason`     | `/failure-reasons`        | Delivery/pickup failure records & statistics                                                                                |
| **Internal Infrastructure** | `idempotency`       | _(not mounted)_           | Persistence & hashing for `idempotency.middleware.js`                                                                       |

---

## 4. Role-Based Access Control (RBAC — 7 Roles)

### 4.1. Defined Roles ([`constants/roles.js`](../backend/src/constants/roles.js))

1. `admin` — Full system administrator.
2. `dispatcher` — Dispatches orders, routes, and trips, and views COD settlements **within their assigned warehouse**.
3. `warehouse_staff` — Manages warehouse inventory, receipts, and issues **within their assigned warehouse**.
4. `driver` — Executes assigned trips, updates pickup/delivery/POD status, views trip issues, and submits COD remittances.
5. `fleet_manager` — Manages drivers, vehicles, vehicle types/usage logs, maintenance schedules/logs, fleet assignments on trips, and fleet dashboards.
6. `accountant` — Manages invoices, payments, wallet adjustments, COD settlements, trip expenses, and views customer credit history, maintenance costs, and dashboards.
7. `customer` — Manages addresses, creates orders, views quotes/rates, pays via wallet/VietQR, tracks orders/invoices/wallet transactions, and submits feedback.

### 4.2. Live Database Verification in `authorize.middleware.js`

`authorize.middleware.js` **does not rely solely on JWT claims**. On every protected route calling `authorize(...)`, it queries MongoDB to verify:

- The `User` record exists and has `status === "active"`.
- The current DB `user.role` is included in `allowedRoles` (role changes or account suspension take effect immediately without waiting for the 15-minute access token to expire).
- **Role-specific active profile & warehouse checks**:
  - `driver`: `Driver.status === "active"`.
  - `accountant`: `Accountant.status === "active"` → attaches `req.user.accountantId`.
  - `fleet_manager`: `FleetManager.status === "active"` → attaches `req.user.fleetManagerId`.
  - `warehouse_staff`: `WarehouseStaff.status === "active"`, non-null `warehouseId`, and referenced `Warehouse` is `active` and not soft-deleted → attaches `req.user.staffId` & `req.user.warehouseId`.
  - `dispatcher`: `Dispatcher.status === "active"`, non-null `warehouseId`, and referenced `Warehouse` is `active` and not soft-deleted → attaches `req.user.dispatcherId` & `req.user.warehouseId`.

For warehouse-scoped roles (`warehouse_staff` and `dispatcher`), services additionally enforce [`checkWarehouseAccess.js`](../backend/src/utils/checkWarehouseAccess.js) to reject cross-warehouse resource access with HTTP `403`.

### 4.3. Module Permission Matrix

> Legend: **Full / Manage** (full module CRUD or management), **Ops** (role-specific operational actions), **Read** (read-only access), **Self (`/me`)** (own records only), **—** (no route access).

| Module / Base Path                                                              | `admin` |             `dispatcher`             |  `warehouse_staff`   |    `driver`    |    `fleet_manager`     |  `accountant`   |   `customer`    |
| :------------------------------------------------------------------------------ | :-----: | :----------------------------------: | :------------------: | :------------: | :--------------------: | :-------------: | :-------------: |
| `/admin`                                                                        |  Full   |                  —                   |          —           |       —        |           —            |        —        |        —        |
| `/users` _(`/me` only; user admin lives in `/admin/users`)_                     |  Self   |                 Self                 |         Self         |      Self      |          Self          |      Self       |      Self       |
| `/notifications` _(all authenticated users)_                                    |  Self   |                 Self                 |         Self         |      Self      |          Self          |      Self       |      Self       |
| `/customers`                                                                    |  Full   |                  —                   |          —           |       —        |           —            |      Read       |      Self       |
| `/addresses`                                                                    |    —    |                  —                   |          —           |       —        |           —            |        —        |      Self       |
| `/dispatchers`                                                                  |  Full   |           Self + Dashboard           |          —           |       —        |           —            |        —        |        —        |
| `/staffs`                                                                       |  Full   |                  —                   |         Self         |       —        |           —            |        —        |        —        |
| `/drivers`                                                                      |  Full   |                  —                   |          —           |      Self      |         Manage         |        —        |        —        |
| `/accountants`                                                                  |  Full   |                  —                   |          —           |       —        |           —            |      Self       |        —        |
| `/fleet-managers`                                                               |  Full   |                  —                   |          —           |       —        |          Self          |        —        |        —        |
| `/orders` _(`GET /public/tracking/:orderCode` open to all authenticated users)_ |  Full   |           Ops (warehouse)            | Tracking code lookup |      Ops       |     Read (by trip)     |      Read       |      Self       |
| `/routes`                                                                       |  Full   |                 Ops                  |          —           |       —        |           —            |        —        |        —        |
| `/trips`                                                                        |  Full   |           Ops (warehouse)            |          —           |      Ops       | Ops (fleet & tracking) | Read + Expenses |        —        |
| `/vehicles`                                                                     |  Full   |                  —                   |          —           |       —        |         Manage         |        —        |        —        |
| `/maintenance`                                                                  |  Full   |                  —                   |          —           |       —        |         Manage         |   Read costs    |        —        |
| `/warehouses`                                                                   |  Full   |                  —                   |   Read (warehouse)   |       —        |           —            |        —        |        —        |
| `/inventories`                                                                  |  Full   |                  —                   |   Ops (warehouse)    |       —        |           —            |        —        |        —        |
| `/receipts`                                                                     |  Full   |                  —                   |   Ops (warehouse)    |       —        |           —            |        —        |        —        |
| `/issues`                                                                       |  Full   |                  —                   |   Ops (warehouse)    | Read (by trip) |           —            |        —        |        —        |
| `/goods-categories` _(`GET` open to all authenticated users)_                   |  Full   |                 Read                 |         Read         |      Read      |          Read          |      Read       |      Read       |
| `/pricing` _(`calculate` & `GET /rates` open to all authenticated users)_       |  Full   |             Read / Quote             |     Read / Quote     |  Read / Quote  |      Read / Quote      |  Read / Quote   |  Read / Quote   |
| `/payments`                                                                     |  Full   |                  —                   |          —           |      Ops       |           —            |       Ops       |      Self       |
| `/invoices`                                                                     |  Full   |                  —                   |          —           |       —        |           —            |     Manage      |      Self       |
| `/wallet-transactions`                                                          |  Full   |                  —                   |          —           |       —        |           —            |       Ops       |      Self       |
| `/cod-settlements`                                                              |  Full   |                 Read                 |          —           |       —        |           —            |     Manage      |      Self       |
| `/dashboard` (`/overview`, `/driver-performance`, `/fleet-status`)              |  Full   | _(uses `/dispatchers/me/dashboard`)_ |          —           |       —        |     Driver + Fleet     |      Full       |        —        |
| `/feedbacks`                                                                    |  Full   |                 Read                 |          —           |      Read      |           —            |        —        |      Self       |
| `/failure-reasons`                                                              |  Full   |         Read + Create/Update         |          —           | Read + Create  |           —            |        —        | Read (by order) |

_(Key boundary: `dispatcher` has **no** access to warehouse operations `/warehouses`, `/inventories`, `/receipts`, `/issues`, and uses `/dispatchers/me/dashboard` and `/dispatchers/me/resources` instead of `/dashboard`.)_

---

## 5. Background Schedulers (`node-cron`)

All cron jobs are registered in [`backend/src/jobs/index.js`](../backend/src/jobs/index.js) using timezone **`Asia/Ho_Chi_Minh`** and stopped cleanly on server shutdown:

| Job File                     | Schedule (`cron`) | Run Time (VN) | Purpose                                                                  |
| :--------------------------- | :---------------- | :------------ | :----------------------------------------------------------------------- |
| `invoiceOverdue.job.js`      | `0 0 * * *`       | 00:00 daily   | Scans and marks overdue invoices, dispatching overdue notifications      |
| `maintenanceReminder.job.js` | `0 6 * * *`       | 06:00 daily   | Scans upcoming/overdue vehicle maintenance schedules and sends reminders |
| `vehicleExpiry.job.js`       | `0 6 * * *`       | 06:00 daily   | Scans expiring/expired vehicle registrations and insurance policies      |

_(See detailed trigger conditions, alert phases, recipients, and deduplication keys in [`business/billing-and-b2b.md`](./business/billing-and-b2b.md#6-scheduled-job--invoice-overdue-check) and [`business/warehouse-and-fleet.md`](./business/warehouse-and-fleet.md#5-scheduled-jobs--maintenance--vehicle-expiry).)_
