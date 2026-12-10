# Runbook — Setup, Operations & Design Decisions

Quick-reference guide for setting up the **Movra Backend**, understanding every `.env` variable, running tests and CI, recalling key Architecture Decision Records (ADRs), and resolving common environment issues.

---

## 1. Prerequisites & Local Setup

### Prerequisites

- **Node.js:** Recommended **Node.js 22** (matches CI in [`.github/workflows/backend-ci.yml`](../.github/workflows/backend-ci.yml)).
- **Yarn:** Locked dependency tree via `backend/yarn.lock` (or `corepack yarn`).
- **MongoDB Replica Set:** Must support **multi-document transactions** (e.g., local MongoDB initialized with `replicaSet=rs0` or MongoDB Atlas), required by order, payment, invoice, and warehouse workflows.

### First-Time Startup

```powershell
cd backend
yarn install --frozen-lockfile
Copy-Item .env.example .env
```

Edit `backend/.env` and set at least the required values (`MONGODB_CONNECTION_STR`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_ORIGIN`), then start the server:

```powershell
# Development mode (auto-restart with nodemon)
yarn dev

# Production mode
yarn start
```

- Default API URL: `http://localhost:5000/api/v1`.
- Uploaded POD images are stored locally in `backend/uploads/pod/` and served statically under `/uploads/...`.
- Winston writes logs to the console and to `backend/logs/error.log` and `backend/logs/combined.log`.

---

## 2. Testing & CI

### Running Tests Locally

```powershell
cd backend
yarn test         # Run full unit & integration test suites (vitest run)
yarn test:watch   # Watch mode during development
```

- Unit tests live under `backend/tests/units/`; integration tests live under `backend/tests/integrations/`.
- Under `NODE_ENV=test`, [`utils/distance.util.js`](../backend/src/utils/distance.util.js) **automatically forces `haversine`** so the test suite stays completely offline without calling TrackAsia.

### GitHub Actions CI ([`backend-ci.yml`](../.github/workflows/backend-ci.yml))

- **Triggers:** `pull_request` or `push` to `main` touching `backend/**` or `.github/workflows/backend-ci.yml`.
- **Pipeline:** Node.js 22 + Yarn cache → `corepack yarn install --frozen-lockfile` → `corepack yarn test`.

---

## 3. Environment Variables Reference ([`backend/.env.example`](../backend/.env.example))

### 3.1. Server, CORS & Database

| Variable                 | Default / Example                              |  Required   | Notes                                                                                                                                                                     |
| :----------------------- | :--------------------------------------------- | :---------: | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PORT`                   | `5000`                                         |     No      | HTTP listening port                                                                                                                                                       |
| `NODE_ENV`               | `development`                                  | Recommended | `development` \| `production` \| `test`. Forces `secure: true` on refresh cookies in `production`; forces `haversine` routing in `test`                                   |
| `CLIENT_ORIGIN`          | `http://localhost:5173`                        | Yes (prod)  | Exact trusted frontend origin allowed by CORS (`credentials: true`) **and** checked by `validateClientOrigin` on `/auth/login`, `/auth/refresh-token`, and `/auth/logout` |
| `MONGODB_CONNECTION_STR` | `mongodb://localhost:27017/tms?replicaSet=rs0` |   **Yes**   | MongoDB connection string (must support transactions)                                                                                                                     |

### 3.2. Security, JWT & Refresh Cookie

| Variable                         | Default / Example |  Required   | Notes                                                                                                                               |
| :------------------------------- | :---------------- | :---------: | :---------------------------------------------------------------------------------------------------------------------------------- |
| `BCRYPT_SALT_ROUNDS`             | `12`              |     No      | Bcrypt hashing rounds (defaults to `12` in [`utils/password.js`](../backend/src/utils/password.js))                                 |
| `JWT_ACCESS_SECRET`              | —                 |   **Yes**   | Secret key for signing access tokens (never use placeholder values outside local dev)                                               |
| `JWT_REFRESH_SECRET`             | —                 |   **Yes**   | Secret key for signing refresh tokens (should differ from `JWT_ACCESS_SECRET`)                                                      |
| `ACCESS_TOKEN_EXPIRES`           | `15m`             |   **Yes**   | Access token TTL passed directly to `jwt.sign`                                                                                      |
| `REFRESH_TOKEN_EXPIRES`          | `30d`             |   **Yes**   | Refresh token TTL passed directly to `jwt.sign`                                                                                     |
| `REFRESH_TOKEN_EXPIRES_MS`       | `2592000000`      | Recommended | Cookie `maxAge` in milliseconds for `refreshToken` (30 days = `2592000000`)                                                         |
| `REFRESH_TOKEN_COOKIE_SAME_SITE` | `lax`             |     No      | Set to `none` **only** when frontend and API are cross-site (setting `none` automatically enforces `secure: true`, requiring HTTPS) |

### 3.3. File Storage (POD Uploads)

| Variable       | Default / Example | Required | Notes                                                                                                                                                                                                                                                                         |
| :------------- | :---------------- | :------: | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STORAGE_TYPE` | `local`           |    No    | `local` \| `cloudinary` \| `s3`. **Note:** Only `local` disk storage (`multer.diskStorage` → `uploads/pod/`) is currently wired in `upload.middleware.js`; `storage.util.js` already resolves URLs for `cloudinary`/`s3`, but external upload providers are not yet connected |

### 3.4. Email / SMTP (OTP Delivery)

| Variable         | Default / Example | Required | Notes                                                                            |
| :--------------- | :---------------- | :------: | :------------------------------------------------------------------------------- |
| `SMTP_HOST`      | `smtp.gmail.com`  | For OTP  | SMTP server hostname                                                             |
| `SMTP_PORT`      | `587`             | For OTP  | SMTP port (`465` enables `secure: true`; `587` uses STARTTLS)                    |
| `SMTP_FROM_NAME` | `Movra`           |    No    | Display name used in OTP email headers and templates                             |
| `EMAIL_USER`     | —                 | For OTP  | Sender email address                                                             |
| `EMAIL_CODE`     | —                 | For OTP  | App Password (whitespace is automatically stripped before passing to Nodemailer) |

### 3.5. VietQR Bank Transfers

| Variable                | Default / Example |     Required      | Notes                                        |
| :---------------------- | :---------------- | :---------------: | :------------------------------------------- |
| `VIETQR_BANK_ID`        | —                 | For bank payments | Bank identifier supported by `img.vietqr.io` |
| `VIETQR_ACCOUNT_NUMBER` | —                 | For bank payments | Receiving bank account number                |
| `VIETQR_ACCOUNT_NAME`   | —                 |        No         | Account holder name rendered on QR image     |
| `VIETQR_TEMPLATE`       | `compact2`        |        No         | VietQR visual template name                  |

### 3.6. Routing & Distance Lookup (TrackAsia / Haversine)

| Variable                  | Code Default                                           |    Required     | Notes                                                                                                                           |
| :------------------------ | :----------------------------------------------------- | :-------------: | :------------------------------------------------------------------------------------------------------------------------------ |
| `ROUTING_PROVIDER`        | `trackasia`                                            |       No        | `trackasia` (road driving distance) or `haversine` (straight-line distance)                                                     |
| `TRACKASIA_API_KEY`       | —                                                      | For `trackasia` | If missing, logs a warning and falls back to `Haversine × ROUTING_FALLBACK_FACTOR`                                              |
| `TRACKASIA_DIRECTION_URL` | `https://maps.track-asia.com/route/v2/directions/json` |       No        | TrackAsia Directions v2 endpoint                                                                                                |
| `TRACKASIA_MODE`          | `truck`                                                |       No        | Routing vehicle profile                                                                                                         |
| `ROUTING_TIMEOUT_MS`      | `5000`                                                 |       No        | Per-request timeout in ms (`AbortSignal.timeout`)                                                                               |
| `ROUTING_CACHE_TTL_MS`    | `300000` (5 min)                                       |       No        | In-memory TTL cache for driving distances (capped at **1,000 entries**, FIFO eviction, coordinates rounded to 5 decimal places) |
| `ROUTING_FALLBACK_FACTOR` | `1.3`                                                  |       No        | Road-distance multiplier applied when falling back to Haversine                                                                 |

---

## 4. Architecture Decision Records (Condensed ADRs)

Intentional design choices worth keeping in mind before refactoring:

1. **Refresh cookie scoped to `path: "/api/v1/auth"` ([`utils/cookies.js`](../backend/src/utils/cookies.js))**
   - Browsers only send the `refreshToken` cookie on `/api/v1/auth/*` requests (such as `/refresh-token` and `/logout`), minimizing CSRF exposure on all business endpoints.
   - `auth.routes.js` additionally checks `Origin === CLIENT_ORIGIN` on `/login`, `/refresh-token`, and `/logout`.
2. **Live DB verification in `authorize.middleware.js` rather than trusting JWT claims alone**
   - Access tokens live for `15m`, but checking `User`, role profiles, and assigned `Warehouse` status on each request ensures account suspension, role changes, or warehouse deactivation take effect immediately (`403`).
3. **In-memory caching + graceful Haversine fallback for TrackAsia ([`utils/distance.util.js`](../backend/src/utils/distance.util.js))**
   - A 5-minute cache keeps distances identical between quote calculation (`POST /pricing/calculate`) and order creation (`POST /orders`) while saving API quota.
   - On timeout, missing key, or network errors, order creation stays available by falling back to `Haversine × 1.3`, with `TRACKASIA_API_KEY` redacted (`[REDACTED]`) from warning logs.
4. **Magic-byte validation for POD images ([`middlewares/upload.middleware.js`](../backend/src/middlewares/upload.middleware.js))**
   - Beyond checking client MIME types, `validatePodImage` reads the first 12 bytes of each uploaded file to verify genuine JPEG/PNG/WebP signatures and removes spoofed files immediately.
5. **Static VietQR codes require manual payment verification**
   - VietQR only generates static transfer QR images without bank webhook confirmation, so customer `bank` payments stay pending until verified by an `admin` or `accountant`.
6. **Express `trust proxy` set to `1` ([`app.js`](../backend/src/app.js))**
   - Ensures `express-rate-limit` reads the true client IP behind a reverse proxy (Nginx, Render, Railway, etc.) rather than the proxy IP.

---

## 5. Production Deployment Checklist

- [ ] Set `NODE_ENV=production`, `PORT`, and strong unique `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` values.
- [ ] Point `MONGODB_CONNECTION_STR` to a transaction-capable MongoDB deployment (Replica Set / Atlas).
- [ ] Set `CLIENT_ORIGIN` to the exact trusted frontend origin (never `*`).
- [ ] Terminate HTTPS at the platform or reverse proxy; if frontend and API are cross-site, set `REFRESH_TOKEN_COOKIE_SAME_SITE=none`.
- [ ] Mount persistent storage for `backend/uploads/` and `backend/logs/`, or wire an external object store (Cloudinary/S3) into `upload.middleware.js` before horizontal scaling.
- [ ] **Multi-instance caveat:** The 3 `node-cron` schedulers currently run in-process per Node instance — run a single instance or add a distributed lock before scaling horizontally so scheduled jobs do not run multiple times simultaneously.

---

## 6. Common Troubleshooting

| Symptom / Error                                                                       | Likely Cause                                                                                                                           | Fix                                                                                                                                  |
| :------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| `Transaction numbers are only allowed on a replica set member or mongos`              | Local MongoDB is running standalone instead of as a Replica Set                                                                        | Initialize local MongoDB as a replica set (`rs0`) or connect to MongoDB Atlas, keeping `?replicaSet=rs0` in `MONGODB_CONNECTION_STR` |
| `403 Forbidden` on `/auth/login`, `/auth/refresh-token`, or `/auth/logout`            | Browser `Origin` header does not exactly match `CLIENT_ORIGIN` (e.g., `localhost` vs `127.0.0.1`, different port, or trailing slash)   | Match `CLIENT_ORIGIN` in `.env` exactly to the frontend URL without a trailing slash                                                 |
| Browser does not store or send the `refreshToken` cookie                              | Frontend omits `credentials: "include"` (`withCredentials: true`), or cross-site requests use `lax`, or `none` is used over plain HTTP | Enable `credentials: "include"` on the client; use `lax` for same-site local dev and `none` + HTTPS for cross-site production        |
| OTP email fails with `EMAIL_USER` / `EMAIL_CODE` error                                | SMTP credentials missing or regular Gmail password used instead of an App Password                                                     | Configure `SMTP_HOST`, `SMTP_PORT`, `EMAIL_USER`, and `EMAIL_CODE` (App Password)                                                    |
| Quoted distances differ slightly from road maps                                       | Missing `TRACKASIA_API_KEY` or TrackAsia timeout triggered the `Haversine × 1.3` fallback                                              | Check `backend/logs/combined.log` for `falling back to Haversine estimate` warnings and verify `TRACKASIA_API_KEY`                   |
| `warehouse_staff` or `dispatcher` can log in, but all protected requests return `403` | Staff/dispatcher profile lacks `warehouseId`, is inactive, or the assigned warehouse is inactive/soft-deleted                          | Verify `status: "active"` across `User`, `WarehouseStaff`/`Dispatcher`, and `Warehouse` (and ensure `Warehouse.deletedAt` is null)   |
