# Business Rules — Billing, Payments, B2B Credit & COD Settlements

This document covers Movra's financial workflows: shipping-fee payments (wallet vs. VietQR), B2B credit limits and contract discounts, single/consolidated VAT invoicing, oldest-first multi-order payment allocation, wallet ledger, COD settlements, idempotency requirements, and the overdue invoice cron job.

---

## 1. Idempotency on Financial Mutations

All mutating financial endpoints require an `Idempotency-Key` (or `X-Idempotency-Key`) header (1–255 chars, uniquely scoped per `(userId, key)`, 24h TTL):

- `POST /api/v1/payments`
- `POST /api/v1/payments/driver-remit`
- `POST /api/v1/invoices`
- `POST /api/v1/wallet-transactions/top-up`
- `POST /api/v1/wallet-transactions/adjustment`
- `POST /api/v1/cod-settlements/generate`
- `POST /api/v1/cod-settlements/:id/complete`

_(Outside finance, `POST /api/v1/orders` and `POST /api/v1/trips/:tripId/expenses` also require `Idempotency-Key`.)_

Reusing a key with a mismatched payload returns `422`; concurrent duplicate in-flight requests return `409`; completed keys replay the cached status/body with headers `X-Cache-Lookup: HIT` and `Idempotent-Replayed: true`. Non-2xx responses delete the record so retries remain possible.

---

## 2. B2B Credit Limit & Contract Discounts

### 2.1. Payment Terms & Contract Discounts ([`customer.js`](../../backend/src/modules/customer/customer.js), [`discount.util.js`](../../backend/src/utils/discount.util.js))

- `Customer.defaultPaymentTerms`: `immediate` (default), `net_15`, `net_30`.
- `Customer.creditLimit`: non-negative VND limit (default `0`).
- `Customer.contractDiscountRate`: percentage `0–100` (default `0`), applied to the gross shipping fee before credit checks. Orders snapshot `paymentTerms`, `shippingFeeBeforeDiscount`, `discountRateApplied`, `discountAmount`, and `shippingFee` so later contract edits never alter historical orders.

### 2.2. Credit Limit Check Formula ([`customerCredit.service.js`](../../backend/src/modules/customer/customerCredit.service.js))

Executed inside the `POST /orders` transaction whenever `paymentTerms !== "immediate"` (`net_15` or `net_30`) and `shippingFee > 0`:

1. **Serialize concurrent orders:** Calls `customerRepository.lockForCreditCheck(customerId, session)` (`$inc: { creditVersion: 1 }`) to prevent parallel orders from bypassing the credit limit.
2. **Zero-limit guard:** `creditLimit === 0` means no postpaid credit has been approved → rejects with HTTP **`409`**.
3. **Exposure formula:**
   ```text
   totalDebt = invoicedDebt + unbilledCommitment
   availableCredit = Math.max(0, creditLimit - totalDebt)
   Required: totalDebt + newOrderShippingFee <= creditLimit   (else HTTP 409)
   ```

   - **`invoicedDebt`:** Sum of `remainingAmount > 0` across the customer's invoices with `status ∈ [issued, partially_paid, overdue]`.
   - **`unbilledCommitment`:** Sum of `Math.max(0, shippingFee - shippingFeePaidAmount)` across non-deleted, non-cancelled, unpaid orders (`shippingFeePaid !== true`) whose `_id` is **not** in any invoice with `status ∈ [issued, partially_paid, overdue, paid]`. _(Draft-invoice orders remain in `unbilledCommitment`, preventing double counting while preserving full exposure.)_

### 2.3. Credit Audit Trail (`CustomerCreditLog`)

Whenever an `admin` updates any field in `CREDIT_AUDIT_FIELDS` (`creditLimit`, `defaultPaymentTerms`, `contractDiscountRate`) via `PATCH /api/v1/customers/:customerId`, the update and a `CustomerCreditLog` diff record (`{ from, to }`, `changedBy`, optional `creditNote`) are committed atomically in a transaction. Viewable via `GET /api/v1/customers/:customerId/credit-history` (`admin`, `accountant`).

---

## 3. Invoices & Multi-Order Payment Allocation ([`modules/invoice/`](../../backend/src/modules/invoice/))

### 3.1. Invoice Creation (`POST /api/v1/invoices` — `admin`, `accountant`)

Supports 3 billing modes:

1. **`orderIds`:** Explicit unique list of one or more orders (single or consolidated).
2. **`billingPeriod: { fromDate, toDate }` + `customerId`:** Auto-collects all non-deleted, non-cancelled, unpaid orders (`shippingFeePaid !== true`) created within `[fromDate, toDate]` that are not already on any non-cancelled invoice, sorted by `{ createdAt: 1, _id: 1 }`.
3. **Manual invoice:** `customerId` + custom `items` / `subTotal`.

**Strict invariants:**

- All linked orders must belong to the same `customerId`, must not be deleted or `cancelled`, must not have `shippingFeePaid === true`, and must not belong to another active invoice (also enforced at DB level by partial unique index `one_active_invoice_per_order` → `409`).
- Snapshots `companyName`, `taxCode`, and `companyAddress` from `Customer` at creation time.
- **VAT & Totals:**
  - Every line item must satisfy `quantity × unitPrice === amount` (safe integer).
  - `vatRate` defaults to `DEFAULT_VAT_RATE = 10` (%).
  - `tax = Math.round((subTotal × vatRate) / 100)` unless explicitly supplied.
  - `discount <= subTotal + tax`; `totalAmount = subTotal + tax - discount`.
- **Due Date:** Explicit `dueDate`, or derived from `paymentTerms`: `net_15` → `+15 days`, `net_30` → `+30 days`, `immediate` → `+3 days`.
- Initial state: `status: "draft"`, `paidAmount: 0`, `remainingAmount: totalAmount`, `pendingAmount: 0`, code `INV`.

### 3.2. Invoice Lifecycle (`draft` → `issued` → `partially_paid` / `overdue` → `paid` / `cancelled`)

- **Update (`PATCH /invoices/:invoiceId`):** Allowed only in `draft` (OCC guarded on `{ status: "draft", updatedAt }`).
- **Issue (`PATCH /invoices/:invoiceId/issue`):** Transitions `draft → issued`, sets `issueDate = now`. Also auto-triggered inside a payment transaction if a payment is created against a `draft` invoice.
- **Cancel (`PATCH /invoices/:invoiceId/cancel`):** Blocked if `paid`, `partially_paid`, `paidAmount > 0`, `pendingAmount > 0`, or already `cancelled`. Emits cancellation notification only if prior status was `issued` or `overdue` (silent for `draft`).

### 3.3. Oldest-First Payment Allocation (`orderService.applyInvoicePayment`)

When an invoice links multiple orders (`orderIds.length > 1`), cumulative `invoice.paidAmount` is allocated across its orders in **deterministic oldest-first order** (`createdAt` ascending, tie-broken by `String(_id)` ascending):

- Each order receives `allocation = Math.min(order.shippingFee, remainingPaidAmount)`.
- Updates `shippingFeePaidAmount = allocation`, `shippingFeePaid = allocation >= shippingFee`, and `paymentStatus = isFullyPaid ? "completed" : "pending"`.
- **Refund guard:** Re-runs the same allocation with the reduced `paidAmount`. If reducing `paidAmount` would lower `shippingFeePaidAmount` or clear `shippingFeePaid` on any order where `codSettled === true`, the transaction aborts with HTTP **`409`** (`CANNOT_MODIFY_SETTLED_FINANCIALS`).

---

## 4. Payments, VietQR, Driver COD Remittance & Refunds ([`modules/payment/`](../../backend/src/modules/payment/))

### 4.1. Payment Creation (`POST /api/v1/payments` — `admin`, `accountant`, `customer`)

- Invoice must be in `draft`, `issued`, `partially_paid`, or `overdue`.
- **Overpayment protection:** `availableInvoiceAmount = invoice.remainingAmount - (invoice.pendingAmount || 0)`; `paymentAmount > availableInvoiceAmount` is rejected (`400`).
- **Pending reservation (`invoice.pendingAmount`):** When a `pending` payment (e.g. VietQR `bank`) is created against an invoice, the transaction sets `invoiceAmountReserved = true` and atomically increments `invoice.pendingAmount` so concurrent pending payments cannot over-commit the invoice (`409` on race).
- **Completion paths:**
  - **`wallet_balance`:** Pre-checks `customer.walletBalance >= paymentAmount`, completes immediately inside the transaction, atomically debits `customer.walletBalance`, creates a `WalletTransaction` (`type: "payment"`, `direction: "debit"`), and updates invoice & order(s).
  - **`bank` (VietQR) for `customer`:** Generates a static VietQR image URL using `VIETQR_BANK_ID`, `VIETQR_ACCOUNT_NUMBER`, `VIETQR_TEMPLATE` (default `compact2`), and `paymentCode` as `addInfo` (`500` if bank env vars are missing). Remains `pending` until verified by `admin` or `accountant`.
  - **Staff immediate verify:** `admin` / `accountant` passing `isImmediateVerify: true` completes the payment immediately inside the same transaction.

### 4.2. Manual Payment Verification (`PATCH /api/v1/payments/:paymentId/verify` — `admin`, `accountant`)

Only `pending` payments can be verified (`completed` or `failed`, OCC guarded on `paymentStatus: "pending"` → `409` on race):

- **`failed`:** Marks payment `failed` and releases `invoice.pendingAmount` if `invoiceAmountReserved === true`.
- **`completed`:** Runs in a transaction:
  - If `purpose === "wallet_top_up"` → credits `customer.walletBalance` and creates `WalletTransaction` (`top_up`/`credit`).
  - If standard customer payment → updates invoice (`paidAmount`, `remainingAmount`, releases `pendingAmount` reservation, transitions to `paid` or `partially_paid`) and allocates to order(s).
  - If `payerType === "driver"` (COD remittance) → validates each order is `delivered`, `codSettled !== true`, `collectedAfter <= codAmount`, and `remittedAfter <= collectedAfter`; bulk-updates `codCollectedAmount`, `codRemittedAmount`, and `codCollected` with OCC guards.

### 4.3. Driver COD Remittance (`POST /api/v1/payments/driver-remit` — `driver`)

- Accepts `paymentMethod` (`cash` | `bank`) and unique `orderIds` (all `delivered`, `codSettled !== true`, assigned to the driver, `codAmount > 0`, `codRemittedAmount < codAmount`, and not already in another `pending` remittance).
- `paymentAmount` must **strictly equal** the sum of remaining unremitted COD (`codAmount - codRemittedAmount`) across all submitted orders (`400` otherwise).
- Creates a `pending` `Payment` (`payerType: "driver"`) awaiting verification by `admin`/`accountant`.

### 4.4. Payment Refund (`POST /api/v1/payments/:paymentId/refund` — `admin` only)

- Allowed on `completed` or `partially_refunded` payments (`0 < refundAmount <= paymentAmount - refundedAmount`).
- Updates payment to `partially_refunded` or `refunded` and appends to `refundHistory` (OCC guarded).
- **Reversals inside transaction:**
  - Linked invoice: decreases `paidAmount`, increases `remainingAmount`, transitions status to `issued` (if `0`) or `partially_paid`, and re-allocates linked orders (`409` if any reduced order is `codSettled`).
  - `wallet_top_up` refund: atomically debits `customer.walletBalance` (`400` if insufficient) and logs `WalletTransaction` (`refund`/`debit`).
  - Standard payment refund: reverses `customer.totalSpent` **only if** the linked order is `delivered` (or unlinked); if `paymentMethod === "wallet_balance"`, credits `customer.walletBalance` and logs `WalletTransaction` (`refund`/`credit`).

---

## 5. Customer Wallet & COD Settlements

### 5.1. Wallet Ledger ([`modules/walletTransaction/`](../../backend/src/modules/walletTransaction/))

- **Top-up (`POST /wallet-transactions/top-up` — `customer`):** Requires `amount >= 1`, `paymentMethod` (`bank` default or `e_wallet`), and unique `transactionReference` (enforced by partial unique index `(paymentMethod, transactionReference)` for `wallet_top_up` → `409`). Creates a **`pending`** `Payment` (`credited: false`); balance is only credited after staff verification.
- **Adjustment (`POST /wallet-transactions/adjustment` — `admin`, `accountant`):** Supports `credit` or `debit` with mandatory `reason`; guards against negative balance (`400` / `409` on race); logs `balanceBefore` and `balanceAfter`.

### 5.2. COD Settlement Lifecycle ([`modules/codSettlement/`](../../backend/src/modules/codSettlement/))

Statuses: `draft` → `confirmed` → `completed` (or `cancelled` from `draft`/`confirmed`). Payout methods: `wallet` | `bank_transfer`.

1. **Generate (`POST /cod-settlements/generate` — `admin`, `accountant`):**
   - Order must be `delivered`, `codCollected === true`, `codAmount > 0`, `codSettled !== true`, `codCollectedAmount >= codAmount`, `codRemittedAmount >= codAmount`, **and** shipping fee fully paid (`shippingFeePaidAmount >= shippingFee`).
   - `netPayoutAmount = Math.min(codAmount, codCollectedAmount, codRemittedAmount)`.
   - Transaction creates `draft` settlement (`SET` code, protected by partial unique index on `orderId` for active statuses) and atomically sets `order.codSettled = true` (`409` on race).
2. **Confirm (`PATCH /cod-settlements/:id/confirm`):** `draft → confirmed` (OCC), notifies customer.
3. **Complete (`POST /cod-settlements/:id/complete`):** `confirmed → completed`, sets `settledAt = now`.
   - `bank_transfer`: requires non-empty `bankTransferReference` and complete `bankDetails`.
   - `wallet`: atomically credits `customer.walletBalance` and records `WalletTransaction` (`type: "cod_payout"`, `direction: "credit"`).
4. **Cancel (`POST /cod-settlements/:id/cancel`):** Allowed from `draft` or `confirmed`; marks settlement `cancelled` and releases `order.codSettled = false`.

---

## 6. Scheduled Job — Invoice Overdue Check

- **Job file:** [`backend/src/jobs/invoiceOverdue.job.js`](../../backend/src/jobs/invoiceOverdue.job.js) → `invoiceService.processOverdueInvoices`
- **Schedule:** Daily at **00:00** (`0 0 * * *`, timezone `Asia/Ho_Chi_Minh`)
- **Manual trigger:** `POST /api/v1/invoices/trigger-overdue-check` (`admin`, `accountant`)
- **Query condition:** `Invoice` where `status ∈ ["issued", "partially_paid"]` and `dueDate < now`
- **Action:** Bulk `updateMany` setting `status: "overdue"` (re-checking `status ∈ ["issued", "partially_paid"]`), then sends `INVOICE` / `INVOICE_OVERDUE` notifications to each affected customer (`dedupeKey` / `eventKey: "invoice:${invoice._id}:INVOICE_OVERDUE"`).
