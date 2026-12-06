---
name: testing-strategy
description: >-
  Write and run RiveFlow unit, integration, concurrency, and privacy-leakage
  tests. Use when implementing tests for money math, webhooks, effectiveVisibility,
  payout sagas, or end-to-end flows.
---

# Testing Strategy

## Required Coverage Tiers
1. **100% Branch Coverage on Money & Privacy:**
   - `calcBpsFee` / BigInt rounding edge cases (0, odd amounts, cap boundary).
   - `effectiveVisibility` matrix across every Flow setting × contributor choice × `amountHidden`.
   - `parse-list` & CSV validation edge cases (bad phones, duplicates, malformed amounts).
2. **Webhook & Concurrency Correctness (Phase 3A):**
   - Invalid `x-korapay-signature` -> `401/403` and **zero** DB queries/writes.
   - Duplicate webhook replay -> `200`, credits **once**.
   - **Concurrent race test (`Promise.all` of 2+ identical webhooks)** -> `LedgerEntry` created **exactly once**.
   - Amount mismatch (`amount_accepted !== amountKobo`) -> credits `amount_accepted`, sets `amountMismatchFlag = true`.
   - Payment landing after Flow `PAUSED`/`CLOSED` -> still credited cleanly.
3. **Payout Saga Recovery (Phase 6):**
   - Simulated crash after Kora transfer before ledger write -> recovery job queries Kora, writes `DEBIT` once, transitions to `COMPLETED`; second run is a strict no-op.
4. **UI Verification:** Check `360px` & `1280px` viewports, dark mode, reduced motion, and Slow 4G loading states.
