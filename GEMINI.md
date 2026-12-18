# RiveFlow — Always-On Engineering Rules

> **Canonical Sources:** `docs/RIVEFLOW_BLUEPRINT.md` (architecture, schema, phases), `DESIGN.md` (UI/UX tokens & components), `docs/KORA_NOTES.md` (verified Kora API rules), `docs/DECISIONS.md` (ADRs).

## 1. Repo Layout
- `frontend/` — Active Next.js 16 App Router (`cd frontend && npm run dev`, port `3101`).
- `frontend/` — Retired frontend; do not use for builds, deployment, or new UI work.
- `backend/` — NestJS API (`cd backend && npm run start:dev`, port `4000`).
- `docs/`, `assets/`, `.agents/` — Blueprint, Kora notes, generated images, skills.
- **NO npm workspaces.** **NO imports across `frontend/` and `backend/`.** The sole shared contract is `backend/openapi.json`, consumed via `cd frontend && npm run gen:api`.

## 2. Non-Negotiable Engineering & Money Standards
- **BigInt Minor Units Only:** Store and calculate all money as `BigInt` minor units (`kobo`, `cents`, `pesewas`). Never use JavaScript `number` floats for money; format to display units only at the UI edge.
- **Ledger Invariant:** `LedgerEntry` is immutable and is the single source of truth. `Flow.raisedKobo`, `Flow.releasedKobo`, `Flow.settledAvailableKobo`, and `FlowMember.paidKobo` may ONLY be updated inside the same Prisma `$transaction` that writes the corresponding `LedgerEntry`.
- **Kora Boundary:** `PaymentsModule` (`backend/src/payments/`) is the ONLY module allowed to call Kora APIs. Verify `x-korapay-signature` BEFORE any database query, deduplicate via Redis + `WebhookEvent`, re-query `GET /merchant/api/v1/charges/:reference`, and credit `amount_accepted`.
- **Fail-Closed Auth & Privacy:** Every endpoint requires an explicit auth guard or an explicit `@Public()` decorator. Every public/organiser read model MUST pass through `effectiveVisibility`.
- **No Silent Stubs or Secrets:** Never add `TODO` stubs for skipped scope or paste secrets into code/chat. Always maintain `.env.example` comments.
- **Apple/Google UI Bar:** Mobile-first at `360px`, `48×48px` touch targets, `tabular-nums` on every number, `transform`/`opacity`-only motion, loading/empty/error/offline states on every screen.

## 3. Mandatory Agent Workflow
1. Before starting any task, read matching skills in `.agents/skills/` and explain your plan (files, tests, blueprint sections) before editing code.
2. At the end of every phase, stop coding, execute `/phase-gate <id>` to write `docs/phase-gates/PHASE-<id>-GATE.md`, and wait for `GATE PASSED`.
3. Never run destructive DB/filesystem commands (`migrate reset`, `rm -rf`, `git push --force`) without explicit user confirmation.
