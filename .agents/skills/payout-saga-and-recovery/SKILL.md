---
name: payout-saga-and-recovery
description: >-
  Implement the idempotent PayoutRequest saga, settlement-balance checks,
  Kora disbursement calls, startup/scheduled recovery jobs, and dev-only crash
  harness. Use when building or auditing Phase 6 payout code.
---

# Payout Saga & Crash Recovery

## State Machine (`PayoutSagaState`)
`INITIATED` -> `TRANSFER_CONFIRMED` -> `LEDGER_UPDATED` -> `COMPLETED`  
Failure / reversal branch: `COMPENSATING` -> `COMPENSATED` (or `FAILED`).

## Engineering Rules
1. **Pre-Flight Checks:** Payee must be verified (`Payee.verifiedAt != null`), Tier & Co-signer approvals satisfied, and `amountKobo <= Flow.settledAvailableKobo` (also confirm Kora `GET /merchant/api/v1/balances` `available_balance`). Never attempt disbursement against unsettled `pending_balance`.
2. **Idempotent Transitions:** Persist `idempotencyKey` (`koraPayoutRef`) BEFORE calling `POST /merchant/api/v1/transactions/disburse`. Each transition checks current `sagaState` inside a DB transaction so re-running a step is a safe no-op.
3. **5xx / Timeout Discipline:** Per `kora_docs/payouts/payout_api.md`, NEVER mark a `500/502/503/504` or timeout as failed—leave in `PROCESSING` / `INITIATED` for the recovery job.
4. **Recovery Job (`OnModuleInit` + every 5 min `pg-boss`):** Find every `PayoutRequest` in non-terminal `sagaState`, query Kora `GET /api/v1/transactions/:reference`, and deterministically either finish the atomic `DEBIT` `LedgerEntry` + `Flow.releasedKobo` update (`COMPLETED`) or transition to `COMPENSATED`/`FAILED`.
5. **Dev Crash Harness:** Guard any simulated crash route/flag strictly behind `NODE_ENV !== 'production' && process.env.ENABLE_DEMO_CRASH_HARNESS === 'true'`.
