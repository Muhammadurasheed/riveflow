---
name: money-and-ledger
description: >-
  Enforce BigInt minor-unit arithmetic, integer basis-point fee calculation,
  immutable LedgerEntry writes, atomic Prisma transactions, and cash/reversal
  rules. Use whenever touching amounts, fees, FX rates, balances, or ledgers.
---

# Money & Ledger Engineering

## Core Rules
1. **BigInt Minor Units End-to-End:** Store and pass all money in integer minor units (`BigInt` in Prisma, serialized as base-10 strings in JSON DTOs, never IEEE-754 `number`). Format to human currency (`₦10,000.00`) ONLY at the UI display boundary.
2. **Integer Basis-Point Math:** Compute percentage fees with integer rounding:
   ```ts
   // feePercent = 1.5% -> 150 bps
   export function calcBpsFee(amountMinor: bigint, bps: bigint, capMinor?: bigint): bigint {
     const raw = (amountMinor * bps + 5_000n) / 10_000n;
     return capMinor !== undefined && raw > capMinor ? capMinor : raw;
   }
   ```
3. **Atomic Ledger Invariant:** Never update `Flow.raisedKobo`, `Flow.cashRecordedKobo`, `Flow.releasedKobo`, `Flow.settledAvailableKobo`, or `FlowMember.paidKobo` outside a `prisma.$transaction(async (tx) => ...)` that writes the matching immutable `LedgerEntry` (with computed `balanceAfterKobo`).
4. **Cash & Corrections:** Offline cash writes `CASH_RECORDED` (`LedgerEntry` + `AuditLog`), tracked separately from Kora-verified funds. Never mutate or delete a posted `LedgerEntry`—fix mistakes exclusively via a compensating `ADJUSTMENT` entry with a required `note`.
5. **Currency & DCC Tracking:** Store both `paymentCurrency` / `amountPaidSourceMinor` and target `currency` / `amountKobo` on `Contribution`.
