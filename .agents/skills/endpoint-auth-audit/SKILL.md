---
name: endpoint-auth-audit
description: >-
  Audit every NestJS controller endpoint for explicit authentication, role
  guards, rate limits, DTO validation, and IDOR protection (/endpoint-auth-audit).
---

# Endpoint Auth & Security Audit

1. Enumerate every controller and route handler in `backend/src/**/*.controller.ts`.
2. Verify each route has EITHER:
   - Default `FirebaseAuthGuard` (+ `@Roles(...)` or `@FlowRoles(...)` where scoped to a Flow/Admin), OR
   - Explicit `@Public()` decorator with documented justification and rate limiting (`@Throttle`) where appropriate.
3. Verify **IDOR protection**:
   - Organiser/collaborator routes assert `FlowCollaborator` / `Flow.ownerId` membership before returning data.
   - Split member routes require hashed `accessToken` verification—never predictable numeric/UUID IDs alone.
   - Public `/public/flows/:slug` returns identical `404` for non-existent and `DRAFT` flows.
   - Raw bank account numbers (`Payee.accountNumberEnc`) and private contributor emails never appear in public DTOs.
4. Output a complete Markdown matrix: `Method | Path | Auth Guard | Role/Scope | Rate Limit | DTO Validated | Status`.
