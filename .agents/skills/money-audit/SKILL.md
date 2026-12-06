---
name: money-audit
description: >-
  Audit all monetary calculations, BigInt minor-unit handling, and ledger writes
  (/money-audit). Use before merging Phase 2A, 3A, 4, 6, or 7, or whenever code
  touches balances, fees, FX conversion, cash recording, or payouts.
---

# Money & Ledger Audit

Scan `backend/src/` and `frontend/src/` for every path handling money:

1. **No Floats:** Verify zero `parseFloat`, floating-point multiplication (`amount * 0.015`), or `Number` money arithmetic on server ledger paths. Confirm `BigInt` minor units end-to-end (integer basis-point or integer rounding helpers only).
2. **Ledger Invariant:** Check every write to `Flow.raisedKobo`, `Flow.cashRecordedKobo`, `Flow.releasedKobo`, `Flow.settledAvailableKobo`, and `FlowMember.paidKobo`. Every single one MUST occur inside a Prisma `$transaction` alongside an immutable `LedgerEntry`.
3. **Kora Amount Truth:** Verify webhooks and reconciliation jobs fetch `GET /merchant/api/v1/charges/:reference` and credit `amount_accepted`, flagging mismatches rather than trusting webhook `data.amount`.
4. **Settlement vs. Disbursable:** Verify `PayoutRequest` checks `settledAvailableKobo` (and Kora available balance), never allowing unsettled `pending_balance` card funds to be disbursed.
5. **Idempotency:** Verify webhook ingestion, CSV commit, and payout saga transitions are idempotent under duplicate/concurrent execution.

Output a table of every audited file/function with PASS/FAIL and exact remediation for any failure.
