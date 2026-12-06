-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "KycTier" AS ENUM ('TIER_0', 'TIER_1', 'TIER_2');

-- CreateEnum
CREATE TYPE "FlowType" AS ENUM ('POOL', 'SPLIT');

-- CreateEnum
CREATE TYPE "FlowCategory" AS ENUM ('SCHOOL', 'MEDICAL', 'RENT_BILLS', 'EVENT', 'COMMUNITY', 'FAMILY', 'GROUP_PURCHASE', 'EMERGENCY', 'OTHER');

-- CreateEnum
CREATE TYPE "FlowStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'CLOSED', 'UNDER_REVIEW');

-- CreateEnum
CREATE TYPE "DeadlinePolicy" AS ENUM ('NONE', 'SOFT_REMINDER', 'HARD_STOP');

-- CreateEnum
CREATE TYPE "OverTargetPolicy" AS ENUM ('KEEP_OPEN', 'STOP_AT_TARGET', 'STRETCH_GOAL');

-- CreateEnum
CREATE TYPE "FeePayer" AS ENUM ('CONTRIBUTOR', 'ORGANISER');

-- CreateEnum
CREATE TYPE "LedgerVisibility" AS ENUM ('FULL', 'NAMES_ONLY', 'AMOUNTS_ONLY', 'TOTALS_ONLY');

-- CreateEnum
CREATE TYPE "PayeeKind" AS ENUM ('INDIVIDUAL', 'BUSINESS', 'INSTITUTION');

-- CreateEnum
CREATE TYPE "FlowRole" AS ENUM ('OWNER', 'CO_ORGANISER', 'CO_SIGNER');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('OWING', 'PARTIAL', 'CLEARED', 'OVERPAID', 'EXCUSED');

-- CreateEnum
CREATE TYPE "ContributionSource" AS ENUM ('KORA', 'CASH_RECORDED');

-- CreateEnum
CREATE TYPE "ContributionStatus" AS ENUM ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'ABANDONED', 'REFUNDED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('PENDING_SETTLEMENT', 'SETTLED');

-- CreateEnum
CREATE TYPE "IdentityMode" AS ENUM ('PUBLIC_NAME', 'FIRST_NAME', 'ANON_TO_PUBLIC', 'ANON_TO_ALL');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('CREDIT', 'DEBIT');

-- CreateEnum
CREATE TYPE "LedgerEntryKind" AS ENUM ('CONTRIBUTION', 'CASH_RECORDED', 'PAYOUT', 'PAYOUT_REVERSAL', 'REFUND', 'FEE', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "PledgeStatus" AS ENUM ('OPEN', 'FULFILLED', 'LAPSED');

-- CreateEnum
CREATE TYPE "PayeeRail" AS ENUM ('BANK_ACCOUNT', 'MOBILE_MONEY');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('REQUESTED', 'UNDER_REVIEW', 'AWAITING_COSIGN', 'APPROVED', 'PROCESSING', 'PAID', 'FAILED', 'REJECTED', 'CANCELED');

-- CreateEnum
CREATE TYPE "PayoutSagaState" AS ENUM ('INITIATED', 'TRANSFER_CONFIRMED', 'LEDGER_UPDATED', 'COMPLETED', 'COMPENSATING', 'COMPENSATED');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('PROOF', 'INVOICE', 'RECEIPT', 'ID');

-- CreateEnum
CREATE TYPE "DocumentVisibility" AS ENUM ('PUBLIC', 'CONTRIBUTORS', 'REVIEWERS_ONLY');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'REVIEWED', 'DISMISSED', 'ACTIONED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'WHATSAPP_LINK');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "firebaseUid" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatarUrl" TEXT,
    "phone" TEXT,
    "kycTier" "KycTier" NOT NULL DEFAULT 'TIER_0',
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Flow" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "FlowType" NOT NULL DEFAULT 'POOL',
    "category" "FlowCategory" NOT NULL DEFAULT 'OTHER',
    "title" TEXT NOT NULL,
    "story" TEXT NOT NULL,
    "coverImageUrl" TEXT,
    "galleryUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "acceptedPaymentCurrencies" TEXT[] DEFAULT ARRAY['NGN']::TEXT[],
    "targetKobo" BIGINT,
    "deadlineAt" TIMESTAMP(3),
    "deadlinePolicy" "DeadlinePolicy" NOT NULL DEFAULT 'NONE',
    "status" "FlowStatus" NOT NULL DEFAULT 'DRAFT',
    "overTargetPolicy" "OverTargetPolicy" NOT NULL DEFAULT 'KEEP_OPEN',
    "minContributionKobo" BIGINT NOT NULL DEFAULT 50000,
    "suggestedAmounts" INTEGER[] DEFAULT ARRAY[200000, 500000, 1000000]::INTEGER[],
    "feePayer" "FeePayer" NOT NULL DEFAULT 'CONTRIBUTOR',
    "ledgerVisibility" "LedgerVisibility" NOT NULL DEFAULT 'FULL',
    "showRoster" BOOLEAN NOT NULL DEFAULT false,
    "showMessages" BOOLEAN NOT NULL DEFAULT true,
    "payeeDisplay" TEXT,
    "payeeKind" "PayeeKind" NOT NULL DEFAULT 'INDIVIDUAL',
    "invoiceDocumentId" TEXT,
    "passcodeHash" TEXT,
    "raisedKobo" BIGINT NOT NULL DEFAULT 0,
    "cashRecordedKobo" BIGINT NOT NULL DEFAULT 0,
    "releasedKobo" BIGINT NOT NULL DEFAULT 0,
    "settledAvailableKobo" BIGINT NOT NULL DEFAULT 0,
    "firstPaymentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Flow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FlowCollaborator" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "userId" TEXT,
    "inviteEmail" TEXT NOT NULL,
    "role" "FlowRole" NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlowCollaborator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FlowMember" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT,
    "expectedCurrency" TEXT,
    "shareKobo" BIGINT,
    "paidKobo" BIGINT NOT NULL DEFAULT 0,
    "accessTokenHash" TEXT NOT NULL,
    "status" "MemberStatus" NOT NULL DEFAULT 'OWING',
    "lastNudgedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FlowMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Contribution" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "flowMemberId" TEXT,
    "reference" TEXT NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "paymentCurrency" TEXT NOT NULL DEFAULT 'NGN',
    "fxRateApplied" TEXT,
    "amountPaidSourceMinor" BIGINT,
    "amountKobo" BIGINT NOT NULL,
    "feeKobo" BIGINT NOT NULL DEFAULT 0,
    "netKobo" BIGINT NOT NULL,
    "source" "ContributionSource" NOT NULL DEFAULT 'KORA',
    "status" "ContributionStatus" NOT NULL DEFAULT 'INITIATED',
    "settlementStatus" "SettlementStatus" NOT NULL DEFAULT 'PENDING_SETTLEMENT',
    "paymentChannel" TEXT,
    "identityMode" "IdentityMode" NOT NULL DEFAULT 'PUBLIC_NAME',
    "amountHidden" BOOLEAN NOT NULL DEFAULT false,
    "displayName" TEXT NOT NULL,
    "contributorEmail" TEXT,
    "message" TEXT,
    "attributionSource" TEXT,
    "koraReference" TEXT,
    "amountMismatchFlag" BOOLEAN NOT NULL DEFAULT false,
    "receiptCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "Contribution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "contributionId" TEXT,
    "payoutId" TEXT,
    "type" "LedgerEntryType" NOT NULL,
    "kind" "LedgerEntryKind" NOT NULL,
    "amountKobo" BIGINT NOT NULL,
    "balanceAfterKobo" BIGINT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pledge" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "amountKobo" BIGINT NOT NULL,
    "promisedFor" TIMESTAMP(3) NOT NULL,
    "status" "PledgeStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Pledge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payee" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "rail" "PayeeRail" NOT NULL DEFAULT 'BANK_ACCOUNT',
    "countryCode" TEXT NOT NULL DEFAULT 'NG',
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "bankCode" TEXT NOT NULL,
    "bankName" TEXT,
    "accountNumberEnc" TEXT NOT NULL,
    "accountMasked" TEXT NOT NULL,
    "resolvedName" TEXT NOT NULL,
    "nameMatchStatus" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PayoutRequest" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "payeeId" TEXT NOT NULL,
    "amountKobo" BIGINT NOT NULL,
    "feeKobo" BIGINT NOT NULL DEFAULT 0,
    "purpose" TEXT NOT NULL,
    "proofDocumentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "PayoutStatus" NOT NULL DEFAULT 'REQUESTED',
    "sagaState" "PayoutSagaState",
    "koraPayoutRef" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "requestedById" TEXT NOT NULL,
    "approvedById" TEXT,
    "cosignedById" TEXT,
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "PayoutRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FlowUpdate" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "imageUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FlowUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "cloudinaryId" TEXT NOT NULL,
    "visibility" "DocumentVisibility" NOT NULL DEFAULT 'CONTRIBUTORS',
    "mimeType" TEXT,
    "sizeBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "flowId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "reporterContact" TEXT,
    "reporterIpHash" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookEvent" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "template" TEXT NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_firebaseUid_key" ON "User"("firebaseUid");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Flow_slug_key" ON "Flow"("slug");

-- CreateIndex
CREATE INDEX "Flow_ownerId_status_idx" ON "Flow"("ownerId", "status");

-- CreateIndex
CREATE INDEX "Flow_status_createdAt_idx" ON "Flow"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FlowCollaborator_userId_idx" ON "FlowCollaborator"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FlowCollaborator_flowId_inviteEmail_key" ON "FlowCollaborator"("flowId", "inviteEmail");

-- CreateIndex
CREATE UNIQUE INDEX "FlowMember_accessTokenHash_key" ON "FlowMember"("accessTokenHash");

-- CreateIndex
CREATE INDEX "FlowMember_flowId_status_idx" ON "FlowMember"("flowId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_reference_key" ON "Contribution"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_koraReference_key" ON "Contribution"("koraReference");

-- CreateIndex
CREATE UNIQUE INDEX "Contribution_receiptCode_key" ON "Contribution"("receiptCode");

-- CreateIndex
CREATE INDEX "Contribution_flowId_status_createdAt_idx" ON "Contribution"("flowId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Contribution_flowMemberId_idx" ON "Contribution"("flowMemberId");

-- CreateIndex
CREATE INDEX "Contribution_status_createdAt_idx" ON "Contribution"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Contribution_contributorEmail_idx" ON "Contribution"("contributorEmail");

-- CreateIndex
CREATE INDEX "LedgerEntry_flowId_createdAt_idx" ON "LedgerEntry"("flowId", "createdAt");

-- CreateIndex
CREATE INDEX "LedgerEntry_contributionId_idx" ON "LedgerEntry"("contributionId");

-- CreateIndex
CREATE INDEX "LedgerEntry_payoutId_idx" ON "LedgerEntry"("payoutId");

-- CreateIndex
CREATE INDEX "Pledge_flowId_status_idx" ON "Pledge"("flowId", "status");

-- CreateIndex
CREATE INDEX "Pledge_status_promisedFor_idx" ON "Pledge"("status", "promisedFor");

-- CreateIndex
CREATE UNIQUE INDEX "Payee_flowId_key" ON "Payee"("flowId");

-- CreateIndex
CREATE UNIQUE INDEX "PayoutRequest_koraPayoutRef_key" ON "PayoutRequest"("koraPayoutRef");

-- CreateIndex
CREATE UNIQUE INDEX "PayoutRequest_idempotencyKey_key" ON "PayoutRequest"("idempotencyKey");

-- CreateIndex
CREATE INDEX "PayoutRequest_flowId_status_idx" ON "PayoutRequest"("flowId", "status");

-- CreateIndex
CREATE INDEX "PayoutRequest_sagaState_idx" ON "PayoutRequest"("sagaState");

-- CreateIndex
CREATE INDEX "FlowUpdate_flowId_createdAt_idx" ON "FlowUpdate"("flowId", "createdAt");

-- CreateIndex
CREATE INDEX "Document_flowId_kind_idx" ON "Document"("flowId", "kind");

-- CreateIndex
CREATE INDEX "Report_flowId_status_idx" ON "Report"("flowId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookEvent_eventId_key" ON "WebhookEvent"("eventId");

-- CreateIndex
CREATE INDEX "WebhookEvent_provider_processedAt_idx" ON "WebhookEvent"("provider", "processedAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "Notification_status_createdAt_idx" ON "Notification"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "Flow" ADD CONSTRAINT "Flow_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FlowCollaborator" ADD CONSTRAINT "FlowCollaborator_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FlowCollaborator" ADD CONSTRAINT "FlowCollaborator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FlowMember" ADD CONSTRAINT "FlowMember_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Contribution" ADD CONSTRAINT "Contribution_flowMemberId_fkey" FOREIGN KEY ("flowMemberId") REFERENCES "FlowMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_contributionId_fkey" FOREIGN KEY ("contributionId") REFERENCES "Contribution"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_payoutId_fkey" FOREIGN KEY ("payoutId") REFERENCES "PayoutRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pledge" ADD CONSTRAINT "Pledge_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payee" ADD CONSTRAINT "Payee_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutRequest" ADD CONSTRAINT "PayoutRequest_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutRequest" ADD CONSTRAINT "PayoutRequest_payeeId_fkey" FOREIGN KEY ("payeeId") REFERENCES "Payee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutRequest" ADD CONSTRAINT "PayoutRequest_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutRequest" ADD CONSTRAINT "PayoutRequest_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PayoutRequest" ADD CONSTRAINT "PayoutRequest_cosignedById_fkey" FOREIGN KEY ("cosignedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FlowUpdate" ADD CONSTRAINT "FlowUpdate_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_flowId_fkey" FOREIGN KEY ("flowId") REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
