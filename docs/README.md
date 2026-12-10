# Movra TMS Documentation

The `docs/` directory serves as the single source of truth for **Movra**'s architecture, business logic, data model, API integration, and operations — designed for both frontend integration and long-term solo maintenance.

---

## Documentation Index

### Foundation & Operations

- **[`architecture.md`](./architecture.md)** — Startup & graceful shutdown, middleware pipeline, 5-layer module pattern, 30-module map, 7-role RBAC matrix, and 3 scheduled cron jobs.
- **[`runbook.md`](./runbook.md)** — Local setup, complete `.env` variable reference, Vitest & CI workflow, Architecture Decision Records (ADRs), production deployment checklist, and common troubleshooting.

### Data Model & Core Business Workflows

- **[`database.md`](./database.md)** — Mermaid ERD, 39-model catalog, soft-delete conventions, historical snapshot fields, concurrency locks, and MongoDB transaction boundaries.
- **[`business/order-and-dispatch.md`](./business/order-and-dispatch.md)** — Order & trip lifecycles, pricing (actual vs. volumetric weight), capacity conversion (`cm³ ↔ m³`), cancellations, 3-attempt auto-return rule, POD uploads, and addresses.
- **[`business/billing-and-b2b.md`](./business/billing-and-b2b.md)** — Wallet vs. VietQR payments, B2B credit limits (`net_15`/`net_30`), contract discounts, consolidated invoices & VAT, oldest-first payment allocation, refunds, COD settlements, and overdue invoice cron job.
- **[`business/warehouse-and-fleet.md`](./business/warehouse-and-fleet.md)** — Warehouses, receipts, issues, inventory rules, vehicles & usage logs, append-only maintenance logs, and maintenance/vehicle expiry cron jobs.

### API Integration (Frontend)

- **[`api-guide.md`](./api-guide.md)** — API conventions (JWT + refresh cookie, response/error envelope, pagination, idempotency keys, POD uploads), 245-endpoint index across 29 routers linked directly to route/validator files, and multi-step frontend integration flows.

---

## Quick Reading Guide

| If you need to...                                                            | Open                                                                                                                                                                              |
| :--------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Review module layout, middleware order, or role permissions                  | [`architecture.md`](./architecture.md)                                                                                                                                            |
| Set up a new machine, check `.env` vars, or debug cookie/DB/TrackAsia issues | [`runbook.md`](./runbook.md)                                                                                                                                                      |
| Check schema relations, snapshot fields, or transaction flows                | [`database.md`](./database.md)                                                                                                                                                    |
| Modify order/trip, B2B billing/VAT, or warehouse/fleet rules                 | [`order-and-dispatch.md`](./business/order-and-dispatch.md), [`billing-and-b2b.md`](./business/billing-and-b2b.md), [`warehouse-and-fleet.md`](./business/warehouse-and-fleet.md) |
| Integrate endpoints from the frontend                                        | [`api-guide.md`](./api-guide.md)                                                                                                                                                  |

---

## Maintenance Principles

1. **Do not duplicate Joi schemas in Markdown**: Request field validation lives in `backend/src/modules/<module>/<module>.validator.js`; docs explain conventions, workflows, and link directly to the source files.
2. **Keep one source of truth**: Update [`architecture.md`](./architecture.md) when permissions or modules change, and update [`runbook.md`](./runbook.md) whenever new variables are added to [`backend/.env.example`](../backend/.env.example).
