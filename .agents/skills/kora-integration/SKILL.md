---
name: kora-integration
description: >-
  Implement Kora Checkout, Dynamic Currency Conversion (DCC), Charge
  Verification, Account Resolve, Webhooks, and Payouts safely per
  docs/KORA_NOTES.md. Use for any code talking to Kora or handling webhooks.
---

# Kora Payment Infrastructure Integration

**Always read `docs/KORA_NOTES.md` before coding any Kora call.**

## Mandatory Safety Rules
1. **Single Gateway Boundary:** Only `PaymentsModule` (`backend/src/payments/`) may perform HTTP requests to Kora (`KORA_BASE_URL`). Never call Kora from frontend code or other backend modules.
2. **Checkout + DCC Initialization:**
   - Endpoint: `POST /merchant/api/v1/charges/initialize`.
   - Always pass `merchant_bears_cost` explicitly (Checkout defaults to `true`, while Bank Transfer API defaults to `false`).
   - Only pass `payment_currency` and `settlement_currency` (DCC) for supported pairs confirmed in `docs/KORA_NOTES.md` §3 (`NGN` does NOT pair directly with `XAF`, `XOF`, or `USDT`).
   - Keep `metadata` <= 5 keys, key names <= 20 chars (`[A-Za-z0-9-]`), never `{}`.
3. **Webhook Verification Order (`POST /webhooks/kora`):**
   - **Step 1:** Verify `x-korapay-signature` HMAC-SHA256 BEFORE any DB lookup (per `docs/KORA_NOTES.md` §5: check exact signed bytes/`data` object canonicalization verified against sandbox). Reject `401/403` + structured log on failure.
   - **Step 2:** Idempotency check (Upstash Redis key + unique `WebhookEvent` / `koraReference` constraint). Always include a code comment explaining Kora retries failed/timed-out deliveries.
   - **Step 3:** Call `GET /merchant/api/v1/charges/:reference` and trust THAT response—never trust webhook body amounts blindly. Credit **`amount_accepted`** (`amount_paid` fallback), flagging mismatches (`amountMismatchFlag = true`).
   - **Step 4:** Execute one atomic Prisma `$transaction` -> emit SSE -> enqueue receipt email via `pg-boss`.
4. **Timeouts & Retries:** Set explicit HTTP timeouts; retry ONLY idempotent `GET` calls with exponential backoff. Never auto-retry `disburse` without checking `GET /api/v1/transactions/:reference` first.
