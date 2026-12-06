---
name: pr-review
description: >-
  Review a RiveFlow branch diff or PR (/pr-review). Use before merging any
  feature or phase branch to check architecture boundaries, money invariants,
  auth guards, privacy filtering, and UI standards.
---

# Principal Code & PR Review

1. Inspect `git diff main...HEAD` (or current staged/unstaged diff).
2. Check **Architecture & Contracts:**
   - Any `schema.prisma` change migrated cleanly and reflected in `backend/openapi.json`?
   - Any cross-module internal repository import in `backend/`? (Must use exported services only.)
   - Any cross-folder import between `frontend/` and `backend/`? (Forbidden.)
3. Check **Money & Kora Safety:**
   - All amounts `BigInt` minor units? Zero `Number`/`float` math?
   - Every balance cache update inside the same `$transaction` as a `LedgerEntry`?
   - Any direct Kora HTTP call outside `PaymentsModule`?
4. Check **Security & Privacy:**
   - Every new route explicitly guarded or `@Public()`?
   - Every public read model routed through `effectiveVisibility`?
   - Zero secrets, tokens, or raw account numbers logged or serialized?
5. Check **UI & Accessibility:**
   - `360px` safe, `48×48px` targets, `tabular-nums`, `transform`/`opacity` animations only, error/empty/loading states present?
6. Report findings grouped as **Blocker**, **Should Fix**, or **Clean**.
