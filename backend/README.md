# Movra TMS — Backend

REST API backend for the **Movra Transportation Management System**, built with Node.js (ESM), Express, and MongoDB/Mongoose.

> Detailed architecture, RBAC permissions, environment variable reference, business workflows, database design, and API integration guides are maintained in [`../docs/`](../docs/README.md) to keep a single source of truth.

## Prerequisites

- **Node.js 22** (matches [`.github/workflows/backend-ci.yml`](../.github/workflows/backend-ci.yml))
- **Yarn** (`yarn.lock` locked dependencies)
- **MongoDB Replica Set** (e.g. `replicaSet=rs0` or MongoDB Atlas) — required for multi-document transactions

## Setup & Commands

```powershell
# Install locked dependencies
yarn install --frozen-lockfile

# Create local environment file and configure required secrets
Copy-Item .env.example .env

# Run in development mode (nodemon)
yarn dev

# Run in production mode
yarn start

# Run unit and integration tests (Vitest + Supertest)
yarn test

# Run tests in watch mode
yarn test:watch
```

Default API base URL: `http://localhost:5000/api/v1` (static POD uploads served at `/uploads`).

## Directory Structure

```text
backend/
├── src/
│   ├── configs/          # MongoDB connection & Winston logger
│   ├── constants/        # Roles, statuses, messages, routing & pricing constants
│   ├── jobs/             # Scheduled cron jobs (invoiceOverdue, maintenanceReminder, vehicleExpiry)
│   ├── middlewares/      # Auth, RBAC authorize, Joi validate, idempotency, rate limit, POD upload, error handler
│   ├── modules/          # 30 domain modules (29 HTTP routers + internal idempotency module)
│   ├── utils/            # JWT, cookies, email OTP, TrackAsia/Haversine distance, volume, storage, ApiError/ApiResponse
│   ├── app.js            # Express middleware and route mounting
│   ├── index.js          # /api/v1 router registration
│   └── server.js         # Env loading, DB connection, cron init, and graceful shutdown
├── tests/
│   ├── integrations/     # API integration tests
│   └── units/            # Service, validator, and utility unit tests
├── logs/                 # Winston log files (error.log, combined.log)
├── uploads/              # Local proof-of-delivery (POD) image uploads
├── .env.example          # Environment variable template
├── package.json          # Scripts and dependencies
└── yarn.lock             # Locked dependency tree
```

## Documentation Links

- **[Documentation Index](../docs/README.md)** — Full map of project docs
- **[Architecture & RBAC](../docs/architecture.md)** — Middleware pipeline, 30-module map, 7-role RBAC matrix, and cron jobs
- **[Runbook & `.env` Reference](../docs/runbook.md)** — Full `.env` table, CI workflow, design decisions (ADRs), deployment checklist, and troubleshooting
- **[Database & Transactions](../docs/database.md)** — Mermaid ERD, 39-model catalog, snapshot fields, and transaction boundaries
- **Business Workflows** — [Order & Dispatch](../docs/business/order-and-dispatch.md) · [Billing & B2B](../docs/business/billing-and-b2b.md) · [Warehouse & Fleet](../docs/business/warehouse-and-fleet.md)
- **[API Integration Guide](../docs/api-guide.md)** — API conventions, 245-endpoint index across 29 routers, and frontend integration flows
