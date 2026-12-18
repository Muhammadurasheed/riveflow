---
name: riveflow-architecture
description: >-
  Enforce RiveFlow module boundaries, exact Prisma model/enum names, OpenAPI
  contract generation, and independent frontend/backend repo structure. Use when
  scaffolding modules, changing schema.prisma, or modifying API contracts.
---

# RiveFlow Architecture & Contracts

## Repo & Contract Rules
- `backend/` (NestJS, port `4000`) and `frontend/` (Next.js 16) are completely separate apps with NO npm workspaces and NO direct TypeScript imports across folders.
- **Single Contract:** `backend/openapi.json` emitted by Swagger in dev; `frontend/` generates typed client definitions via `npm run gen:api` (`openapi-typescript ../backend/openapi.json` -> `src/lib/api/schema.d.ts`).
- **Schema Changes:** `backend/prisma/schema.prisma` must use exact model and enum names from `docs/RIVEFLOW_BLUEPRINT.md` §2. Never abbreviate (`FlowMember` not `FM`). Any schema change requires migration + OpenAPI regeneration + coordinating with teammate.

## NestJS Module Boundaries
- Modules (`auth`, `users`, `flows`, `members`, `contributions`, `ledger`, `payments`, `webhooks`, `payouts`, `payees`, `updates`, `documents`, `notifications`, `shares`, `reports`, `admin`, `health`) communicate ONLY via exported NestJS services—never import another module's Prisma queries or private helpers directly.
- Uniform error shape across all controllers via global `HttpExceptionFilter`: `{ code, message, requestId }`.
