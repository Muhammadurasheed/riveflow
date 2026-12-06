import {
  ContributionSource,
  ContributionStatus,
  DeadlinePolicy,
  FeePayer,
  FlowCategory,
  FlowRole,
  FlowStatus,
  FlowType,
  IdentityMode,
  KycTier,
  LedgerEntryKind,
  LedgerEntryType,
  LedgerVisibility,
  MemberStatus,
  OverTargetPolicy,
  PayeeKind,
  PayeeRail,
  PayoutStatus,
  PledgeStatus,
  PrismaClient,
  ReportStatus,
  SettlementStatus,
  UserRole,
} from '@prisma/client';
import { createCipheriv, createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

// Load backend/.env if invoked directly via `node prisma/seed.mjs`
const envPath = resolve(process.cwd(), '.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const prisma = new PrismaClient();

const DEMO_SLUGS = [
  'school-ss3-grad-demo',
  'medical-care-demo',
  'urgent-aid-review-demo',
  'payout-recovery-demo',
];

function deriveAesKey(rawSecret) {
  if (/^[0-9a-fA-F]{64}$/.test(rawSecret)) {
    return Buffer.from(rawSecret, 'hex');
  }
  return createHash('sha256').update(rawSecret, 'utf8').digest();
}

function encryptAccountNumber(plain) {
  const secret =
    process.env.PAYEE_ENCRYPTION_KEY ||
    'riveflow_dev_seed_fallback_key_replace_in_prod_32chars';
  const key = deriveAesKey(secret);
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${encrypted.toString('hex')}:${authTag.toString('hex')}`;
}

function hashToken(raw) {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

const NIGERIAN_STUDENT_NAMES = [
  'Chinedu Okafor',
  'Amina Ibrahim',
  'Toluwanimi Balogun',
  'Zainab Abubakar',
  'Emeka Nwosu',
  'Kemi Adeleke',
  'Sadiq Mohammed',
  'Favour Okonkwo',
  'Ifeoma Eze',
  'Oluwaseun Ajayi',
  'Hauwa Musa',
  'Babatunde Lawal',
  'Ngozi Uche',
  'Daniel Adebayo',
  'Fatima Bello',
  'Chukwuemeka Obi',
  'Damilola Ogunleye',
  'Aisha Danjuma',
  'Samuel Yakubu',
  'Blessing Udoh',
  'Ibrahim Suleiman',
  'Grace Okpara',
  'Yusuf Abdullahi',
  'Temitope Bakare',
  'Nneka Nnamdi',
  'Victor Chukwu',
  'Halima Garba',
  'Kelechi Iheanacho',
  'Mariam Oladipo',
  'Gideon Peters',
  'Precious Bassey',
  'Abdulrahman Idris',
  'Esther Sunday',
  'Chisom Agu',
  'Mustapha Sani',
  'Folake Akintola',
  'Bright Etim',
  'Rukayat Adesina',
  'Ebuka Nwachukwu',
  'Olamide Johnson',
];

async function cleanExistingDemoFlows() {
  const existing = await prisma.flow.findMany({
    where: { slug: { in: DEMO_SLUGS } },
    select: { id: true },
  });
  const flowIds = existing.map((f) => f.id);
  if (flowIds.length === 0) return;

  await prisma.ledgerEntry.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.payoutRequest.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.contribution.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.report.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.flowUpdate.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.pledge.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.flowMember.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.payee.deleteMany({ where: { flowId: { in: flowIds } } });
  await prisma.flow.deleteMany({ where: { id: { in: flowIds } } });
}

async function seedUsers() {
  const admin = await prisma.user.upsert({
    where: { email: 'admin@riveflow.live' },
    update: {
      displayName: 'Rive Ops Admin',
      role: UserRole.ADMIN,
      kycTier: KycTier.TIER_2,
    },
    create: {
      firebaseUid: 'seed-admin-riveops-001',
      email: 'admin@riveflow.live',
      displayName: 'Rive Ops Admin',
      phone: '+2348000000001',
      kycTier: KycTier.TIER_2,
      role: UserRole.ADMIN,
    },
  });

  const organiser = await prisma.user.upsert({
    where: { email: 'rasheed@riveflow.live' },
    update: {
      displayName: 'Rasheed Organiser',
      kycTier: KycTier.TIER_2,
    },
    create: {
      firebaseUid: 'seed-organiser-rasheed-001',
      email: 'rasheed@riveflow.live',
      displayName: 'Rasheed Organiser',
      phone: '+2348011112222',
      kycTier: KycTier.TIER_2,
      role: UserRole.USER,
    },
  });

  return { admin, organiser };
}

async function seedSchoolSplit(organiserId, adminId) {
  const slug = 'school-ss3-grad-demo';
  const shareKobo = 5_000_000n; // ₦50,000 per student (40 * ₦50k = ₦2,000,000 target)
  const targetKobo = 200_000_000n;

  const flow = await prisma.flow.create({
    data: {
      ownerId: organiserId,
      slug,
      type: FlowType.SPLIT,
      category: FlowCategory.SCHOOL,
      title: 'SS3 Graduation Dinner & Yearbook Split',
      story:
        'Each SS3 graduating student contributes ₦50,000 covering the banquet hall, gown rental, yearbook print run, and official class souvenir.',
      currency: 'NGN',
      acceptedPaymentCurrencies: ['NGN', 'USD', 'GHS'],
      targetKobo,
      deadlineAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      deadlinePolicy: DeadlinePolicy.SOFT_REMINDER,
      status: FlowStatus.ACTIVE,
      overTargetPolicy: OverTargetPolicy.KEEP_OPEN,
      minContributionKobo: 500_000n,
      suggestedAmounts: [2_000_000, 3_000_000, 5_000_000],
      feePayer: FeePayer.CONTRIBUTOR,
      ledgerVisibility: LedgerVisibility.FULL,
      showRoster: true,
      showMessages: true,
      payeeDisplay: 'King’s College Parents Association',
      payeeKind: PayeeKind.INSTITUTION,
      firstPaymentAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.flowCollaborator.create({
    data: {
      flowId: flow.id,
      userId: adminId,
      inviteEmail: 'admin@riveflow.live',
      role: FlowRole.CO_SIGNER,
      acceptedAt: new Date(),
    },
  });

  await prisma.payee.create({
    data: {
      flowId: flow.id,
      rail: PayeeRail.BANK_ACCOUNT,
      countryCode: 'NG',
      currency: 'NGN',
      bankCode: '058',
      bankName: 'GTBank',
      accountNumberEnc: encryptAccountNumber('0123456789'),
      accountMasked: '••••6789',
      resolvedName: 'KINGS COLLEGE GRADUATION COMMITTEE',
      nameMatchStatus: 'EXACT',
    },
  });

  let raisedTotal = 0n;
  let cashTotal = 0n;
  let settledTotal = 0n;
  let chineduMemberId = null;

  for (let i = 0; i < NIGERIAN_STUDENT_NAMES.length; i += 1) {
    const name = NIGERIAN_STUDENT_NAMES[i];
    const rawToken = i === 0 ? 'chinedu-ss3-demo-token' : `ss3-member-token-${i + 1}`;

    let paidKobo = 0n;
    let status = MemberStatus.OWING;
    if (i === 0) {
      // Chinedu Okafor: ₦50,000 share -> ₦20k + ₦30k = ₦50k CLEARED
      paidKobo = 5_000_000n;
      status = MemberStatus.CLEARED;
    } else if (i < 16) {
      paidKobo = 5_000_000n;
      status = MemberStatus.CLEARED;
    } else if (i < 25) {
      paidKobo = 2_500_000n;
      status = MemberStatus.PARTIAL;
    } else if (i === 25) {
      paidKobo = 6_000_000n;
      status = MemberStatus.OVERPAID;
    } else if (i === 39) {
      paidKobo = 0n;
      status = MemberStatus.EXCUSED;
    }

    const member = await prisma.flowMember.create({
      data: {
        flowId: flow.id,
        name,
        contact: `parent.${i + 1}@example.com`,
        shareKobo,
        paidKobo,
        accessTokenHash: hashToken(rawToken),
        status,
      },
    });

    if (i === 0) {
      chineduMemberId = member.id;
      const installments = [2_000_000n, 3_000_000n];
      for (let k = 0; k < installments.length; k += 1) {
        const amt = installments[k];
        const fee = (amt * 150n) / 10_000n;
        raisedTotal += amt;
        settledTotal += amt;
        const c = await prisma.contribution.create({
          data: {
            flowId: flow.id,
            flowMemberId: member.id,
            reference: `RF-SEED-CHINEDU-${k + 1}`,
            koraReference: `KPY-SEED-CHINEDU-${k + 1}`,
            receiptCode: `RVR-CHINEDU${k + 1}`,
            currency: 'NGN',
            paymentCurrency: 'NGN',
            amountKobo: amt,
            feeKobo: fee,
            netKobo: amt,
            source: ContributionSource.KORA,
            status: ContributionStatus.SUCCESS,
            settlementStatus: SettlementStatus.SETTLED,
            paymentChannel: 'bank_transfer',
            identityMode: IdentityMode.PUBLIC_NAME,
            displayName: name,
            contributorEmail: 'chinedu.parent@example.com',
            message: k === 0 ? 'First installment — remaining 30k coming Friday' : 'Balance completed!',
            attributionSource: 'whatsapp',
            paidAt: new Date(Date.now() - (4 - k) * 24 * 60 * 60 * 1000),
          },
        });
        await prisma.ledgerEntry.create({
          data: {
            flowId: flow.id,
            contributionId: c.id,
            type: LedgerEntryType.CREDIT,
            kind: LedgerEntryKind.CONTRIBUTION,
            amountKobo: amt,
            balanceAfterKobo: settledTotal,
            note: `Chinedu installment ${k + 1}`,
          },
        });
      }
    } else if (paidKobo > 0n) {
      const isCash = i % 7 === 0;
      raisedTotal += paidKobo;
      if (isCash) {
        cashTotal += paidKobo;
      } else {
        settledTotal += paidKobo;
      }
      const fee = isCash ? 0n : (paidKobo * 150n) / 10_000n;
      const c = await prisma.contribution.create({
        data: {
          flowId: flow.id,
          flowMemberId: member.id,
          reference: `RF-SEED-SS3-${i + 1}`,
          koraReference: isCash ? null : `KPY-SEED-SS3-${i + 1}`,
          receiptCode: `RVR-SS3M${String(i + 1).padStart(2, '0')}`,
          currency: 'NGN',
          paymentCurrency: 'NGN',
          amountKobo: paidKobo,
          feeKobo: fee,
          netKobo: paidKobo,
          source: isCash ? ContributionSource.CASH_RECORDED : ContributionSource.KORA,
          status: ContributionStatus.SUCCESS,
          settlementStatus: isCash ? SettlementStatus.PENDING_SETTLEMENT : SettlementStatus.SETTLED,
          paymentChannel: isCash ? 'cash' : 'card',
          identityMode: IdentityMode.PUBLIC_NAME,
          displayName: name,
          contributorEmail: `parent.${i + 1}@example.com`,
          attributionSource: i % 2 === 0 ? 'whatsapp' : 'flyer',
          paidAt: new Date(Date.now() - (i % 5) * 20 * 60 * 60 * 1000),
        },
      });
      await prisma.ledgerEntry.create({
        data: {
          flowId: flow.id,
          contributionId: c.id,
          type: LedgerEntryType.CREDIT,
          kind: isCash ? LedgerEntryKind.CASH_RECORDED : LedgerEntryKind.CONTRIBUTION,
          amountKobo: paidKobo,
          balanceAfterKobo: settledTotal,
          note: isCash ? `Offline cash recorded for ${name}` : `Kora payment for ${name}`,
        },
      });
    }
  }

  await prisma.flow.update({
    where: { id: flow.id },
    data: {
      raisedKobo: raisedTotal,
      cashRecordedKobo: cashTotal,
      settledAvailableKobo: settledTotal,
    },
  });

  await prisma.flowUpdate.create({
    data: {
      flowId: flow.id,
      body: 'Banquet hall deposit invoice uploaded. Thank you to everyone who has cleared early!',
    },
  });

  return { flow, chineduMemberId };
}

async function seedMedicalPool(organiserId) {
  const slug = 'medical-care-demo';
  const targetKobo = 250_000_000n; // ₦2,500,000

  const flow = await prisma.flow.create({
    data: {
      ownerId: organiserId,
      slug,
      type: FlowType.POOL,
      category: FlowCategory.MEDICAL,
      title: 'Baba Adewale Kidney Surgery & ICU Support',
      story:
        'Raising ₦2,500,000 directly toward surgical care and post-op dialysis at Lagos University Teaching Hospital (LUTH). Every digital receipt and hospital disbursement is verifiable publicly.',
      currency: 'NGN',
      acceptedPaymentCurrencies: ['NGN', 'USD', 'GHS', 'KES'],
      targetKobo,
      deadlineAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      deadlinePolicy: DeadlinePolicy.SOFT_REMINDER,
      status: FlowStatus.ACTIVE,
      overTargetPolicy: OverTargetPolicy.STRETCH_GOAL,
      minContributionKobo: 100_000n,
      suggestedAmounts: [500_000, 1_500_000, 5_000_000],
      feePayer: FeePayer.CONTRIBUTOR,
      ledgerVisibility: LedgerVisibility.FULL,
      showRoster: false,
      showMessages: true,
      payeeDisplay: 'LUTH Renal Finance Office',
      payeeKind: PayeeKind.INSTITUTION,
      firstPaymentAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.payee.create({
    data: {
      flowId: flow.id,
      rail: PayeeRail.BANK_ACCOUNT,
      countryCode: 'NG',
      currency: 'NGN',
      bankCode: '044',
      bankName: 'Access Bank',
      accountNumberEnc: encryptAccountNumber('0098765432'),
      accountMasked: '••••5432',
      resolvedName: 'LUTH PATIENT TRUST FUND',
      nameMatchStatus: 'THIRD_PARTY',
    },
  });

  const fxPool = [
    { paymentCurrency: 'NGN', fxRate: null, sourceMinor: null, amountKobo: 2_500_000n },
    { paymentCurrency: 'USD', fxRate: '1600.00', sourceMinor: 5_000n, amountKobo: 8_000_000n },
    { paymentCurrency: 'GHS', fxRate: '105.50', sourceMinor: 20_000n, amountKobo: 2_110_000n },
    { paymentCurrency: 'KES', fxRate: '12.40', sourceMinor: 150_000n, amountKobo: 1_860_000n },
  ];

  const identityPool = [
    IdentityMode.PUBLIC_NAME,
    IdentityMode.FIRST_NAME,
    IdentityMode.ANON_TO_PUBLIC,
    IdentityMode.ANON_TO_ALL,
  ];

  let raisedTotal = 0n;
  let cashTotal = 0n;
  let settledTotal = 0n;

  for (let i = 0; i < 60; i += 1) {
    const fx = fxPool[i % fxPool.length];
    const isCash = i % 15 === 0;
    const identityMode = identityPool[i % identityPool.length];
    const amountHidden = i % 6 === 0;
    const amountKobo = isCash ? 1_500_000n : fx.amountKobo;
    const feeKobo = isCash ? 0n : (amountKobo * 150n) / 10_000n;

    raisedTotal += amountKobo;
    if (isCash) {
      cashTotal += amountKobo;
    } else {
      settledTotal += amountKobo;
    }

    const c = await prisma.contribution.create({
      data: {
        flowId: flow.id,
        reference: `RF-SEED-MED-${i + 1}`,
        koraReference: isCash ? null : `KPY-SEED-MED-${i + 1}`,
        receiptCode: `RVR-MED${String(i + 1).padStart(3, '0')}`,
        currency: 'NGN',
        paymentCurrency: isCash ? 'NGN' : fx.paymentCurrency,
        fxRateApplied: isCash ? null : fx.fxRate,
        amountPaidSourceMinor: isCash ? null : fx.sourceMinor,
        amountKobo,
        feeKobo,
        netKobo: amountKobo,
        source: isCash ? ContributionSource.CASH_RECORDED : ContributionSource.KORA,
        status: ContributionStatus.SUCCESS,
        settlementStatus: isCash ? SettlementStatus.PENDING_SETTLEMENT : SettlementStatus.SETTLED,
        paymentChannel: isCash ? 'cash' : fx.paymentCurrency === 'NGN' ? 'bank_transfer' : 'card',
        identityMode,
        amountHidden,
        displayName: `Wellwisher ${i + 1} Family`,
        contributorEmail: `donor.${i + 1}@example.com`,
        message: i % 4 === 0 ? 'Praying for swift and complete healing!' : null,
        attributionSource: i % 3 === 0 ? 'instagram' : 'whatsapp',
        paidAt: new Date(Date.now() - i * 2 * 60 * 60 * 1000),
      },
    });

    await prisma.ledgerEntry.create({
      data: {
        flowId: flow.id,
        contributionId: c.id,
        type: LedgerEntryType.CREDIT,
        kind: isCash ? LedgerEntryKind.CASH_RECORDED : LedgerEntryKind.CONTRIBUTION,
        amountKobo,
        balanceAfterKobo: settledTotal,
        note: `Medical support entry #${i + 1}`,
      },
    });
  }

  await prisma.pledge.createMany({
    data: [
      {
        flowId: flow.id,
        name: 'Engr. Kayode Fashola',
        contact: 'kayode@example.com',
        amountKobo: 10_000_000n,
        promisedFor: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        status: PledgeStatus.OPEN,
      },
      {
        flowId: flow.id,
        name: 'Alhaja Bisi',
        contact: '+2348090001122',
        amountKobo: 5_000_000n,
        promisedFor: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        status: PledgeStatus.OPEN,
      },
    ],
  });

  await prisma.flowUpdate.createMany({
    data: [
      {
        flowId: flow.id,
        body: 'Update #1: Pre-op blood panel cleared. Thank you to diaspora supporters sending USD & GHS!',
      },
      {
        flowId: flow.id,
        body: 'Duplicate draft update removed by organiser',
        deletedAt: new Date(),
      },
    ],
  });

  await prisma.flow.update({
    where: { id: flow.id },
    data: {
      raisedKobo: raisedTotal,
      cashRecordedKobo: cashTotal,
      settledAvailableKobo: settledTotal,
    },
  });

  return flow;
}

async function seedUnderReviewAndPayoutFlows(organiserId, adminId) {
  // Flow 3: UNDER_REVIEW with 3 open safety reports
  const reviewFlow = await prisma.flow.create({
    data: {
      ownerId: organiserId,
      slug: 'urgent-aid-review-demo',
      type: FlowType.POOL,
      category: FlowCategory.EMERGENCY,
      title: 'Flood Relief Collection (Flagged for Verification)',
      story: 'Auto-paused at 3 independent safety reports awaiting Rive Ops payee document verification.',
      currency: 'NGN',
      acceptedPaymentCurrencies: ['NGN'],
      targetKobo: 50_000_000n,
      status: FlowStatus.UNDER_REVIEW,
      feePayer: FeePayer.CONTRIBUTOR,
      ledgerVisibility: LedgerVisibility.FULL,
    },
  });

  await prisma.report.createMany({
    data: [
      {
        flowId: reviewFlow.id,
        reason: 'Mismatched recipient or bank account',
        details: 'Reporter 1 flagged payee name verification pending NGO certificate.',
        reporterIpHash: hashToken(`${reviewFlow.id}:10.0.0.1`),
        status: ReportStatus.OPEN,
      },
      {
        flowId: reviewFlow.id,
        reason: 'Suspected impersonation or scam',
        details: 'Reporter 2 requested official confirmation of relief coordinator identity.',
        reporterIpHash: hashToken(`${reviewFlow.id}:10.0.0.2`),
        status: ReportStatus.OPEN,
      },
      {
        flowId: reviewFlow.id,
        reason: 'Duplicate or unauthorized group collection',
        details: 'Reporter 3 triggered automatic safety pause threshold.',
        reporterIpHash: hashToken(`${reviewFlow.id}:10.0.0.3`),
        status: ReportStatus.OPEN,
      },
    ],
  });

  // Flow 4: Verified GTBank Payee + APPROVED PayoutRequest ready for live Phase 6 disbursement / Crash Recovery demo
  const payoutFlow = await prisma.flow.create({
    data: {
      ownerId: organiserId,
      slug: 'payout-recovery-demo',
      type: FlowType.POOL,
      category: FlowCategory.EVENT,
      title: 'Community Tech Bootcamp Hardware Grant',
      story: 'Funded pool ready for verified GTBank payout & crash-recovery verification.',
      currency: 'NGN',
      acceptedPaymentCurrencies: ['NGN'],
      targetKobo: 50_000_000n,
      status: FlowStatus.ACTIVE,
      feePayer: FeePayer.ORGANISER,
      ledgerVisibility: LedgerVisibility.FULL,
      raisedKobo: 30_000_000n,
      settledAvailableKobo: 30_000_000n,
      firstPaymentAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    },
  });

  const payee = await prisma.payee.create({
    data: {
      flowId: payoutFlow.id,
      rail: PayeeRail.BANK_ACCOUNT,
      countryCode: 'NG',
      currency: 'NGN',
      bankCode: '058',
      bankName: 'GTBank',
      accountNumberEnc: encryptAccountNumber('0234567891'),
      accountMasked: '••••7891',
      resolvedName: 'RASHEED ORGANISER',
      nameMatchStatus: 'EXACT',
    },
  });

  const contrib = await prisma.contribution.create({
    data: {
      flowId: payoutFlow.id,
      reference: 'RF-SEED-PAYOUT-FUND1',
      koraReference: 'KPY-SEED-PAYOUT-FUND1',
      receiptCode: 'RVR-PAYFUND1',
      currency: 'NGN',
      paymentCurrency: 'NGN',
      amountKobo: 30_000_000n,
      feeKobo: 450_000n,
      netKobo: 30_000_000n,
      source: ContributionSource.KORA,
      status: ContributionStatus.SUCCESS,
      settlementStatus: SettlementStatus.SETTLED,
      paymentChannel: 'bank_transfer',
      identityMode: IdentityMode.PUBLIC_NAME,
      displayName: 'Lagos Tech Sponsors',
      contributorEmail: 'sponsors@example.com',
      paidAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
    },
  });

  await prisma.ledgerEntry.create({
    data: {
      flowId: payoutFlow.id,
      contributionId: contrib.id,
      type: LedgerEntryType.CREDIT,
      kind: LedgerEntryKind.CONTRIBUTION,
      amountKobo: 30_000_000n,
      balanceAfterKobo: 30_000_000n,
      note: 'Initial settled grant balance',
    },
  });

  const payout = await prisma.payoutRequest.create({
    data: {
      flowId: payoutFlow.id,
      payeeId: payee.id,
      amountKobo: 12_000_000n, // ₦120,000 ready to trigger execute or crash-recover
      feeKobo: 0n,
      purpose: 'Purchase 3 refurbished developer laptops',
      status: PayoutStatus.APPROVED,
      idempotencyKey: `seed-payout-${payoutFlow.id}-001`,
      requestedById: organiserId,
      approvedById: adminId,
    },
  });

  return { reviewFlow, payoutFlow, payout };
}

async function main() {
  console.log('[RiveFlow Seed] Cleaning previously seeded -demo flows...');
  await cleanExistingDemoFlows();

  console.log('[RiveFlow Seed] Upserting demo Admin & Organiser accounts...');
  const { admin, organiser } = await seedUsers();

  console.log('[RiveFlow Seed] Seeding School Split (40 students, Chinedu cleared)...');
  const { flow: schoolFlow } = await seedSchoolSplit(organiser.id, admin.id);

  console.log('[RiveFlow Seed] Seeding Medical Pool (60 multi-FX + cash + pledges)...');
  const medicalFlow = await seedMedicalPool(organiser.id);

  console.log('[RiveFlow Seed] Seeding UNDER_REVIEW & Payout Recovery demo flows...');
  const { reviewFlow, payoutFlow, payout } = await seedUnderReviewAndPayoutFlows(
    organiser.id,
    admin.id,
  );

  console.log('\n[RiveFlow Seed] Complete! Deterministic demo URLs:');
  console.log(`  - School Split:    /f/${schoolFlow.slug}`);
  console.log(`  - Chinedu Card:    /f/${schoolFlow.slug}/m/chinedu-ss3-demo-token`);
  console.log(`  - Chinedu Receipt: /r/RVR-CHINEDU1 (and /verify/RVR-CHINEDU1)`);
  console.log(`  - Medical Pool:    /f/${medicalFlow.slug}`);
  console.log(`  - Flagged Flow:    /f/${reviewFlow.slug} (${reviewFlow.status})`);
  console.log(`  - Payout Flow:     /f/${payoutFlow.slug} (APPROVED Payout ${payout.id})`);
}

main()
  .catch((err) => {
    console.error('[RiveFlow Seed] Failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
