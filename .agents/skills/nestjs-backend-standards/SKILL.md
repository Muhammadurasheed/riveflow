---
name: nestjs-backend-standards
description: >-
  Enforce NestJS DTO validation, fail-closed auth guards, Swagger OpenAPI
  generation, pg-boss background queues, structured JSON logging, and Prisma
  transactions in backend/. Use for any backend feature or refactor.
---

# NestJS Backend Standards

1. **Fail-Closed Auth:** Register `FirebaseAuthGuard` globally (or per-controller with zero gaps); public routes MUST explicitly declare `@Public()` + `@Throttle(...)`.
2. **DTO Validation & OpenAPI:** Every controller input uses `class-validator` + `class-transformer` DTOs (`ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`) with `@ApiProperty({ example })` decorators so `backend/openapi.json` stays accurate.
3. **Uniform Errors:** Throw Nest `HttpException` subclasses or typed domain errors; `HttpExceptionFilter` maps them to `{ code, message, requestId }` and never leaks stack traces in responses.
4. **Database & Queues:** Multi-write operations use `prisma.$transaction`. Long-running/async work (receipt emails, Kora 2-min reconciliation, payout recovery, CSV NUBAN/notification batches) runs via `pg-boss` using Postgres `DIRECT_URL` (never exhaust HTTP request threads).
5. **Structured Logging:** Emit JSON logs with `requestId`, `flowId`, `reference`, and `event` around webhooks, payouts, and auth failures—never log secret keys, raw tokens, or unmasked bank accounts.
