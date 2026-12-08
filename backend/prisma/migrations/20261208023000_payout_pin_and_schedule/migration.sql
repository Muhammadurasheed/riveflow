-- Additive, non-destructive migration for organiser Payout Transaction PIN & Payout Lock/Schedule
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "payoutPinHash" TEXT,
  ADD COLUMN IF NOT EXISTS "payoutPinUpdatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "payoutPinFailedAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "payoutPinLockedUntil" TIMESTAMP(3);

ALTER TABLE "Flow"
  ADD COLUMN IF NOT EXISTS "payoutLockedUntil" TIMESTAMP(3);

ALTER TABLE "PayoutRequest"
  ADD COLUMN IF NOT EXISTS "scheduledFor" TIMESTAMP(3);
