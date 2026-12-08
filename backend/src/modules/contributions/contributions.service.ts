import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  ContributionSource,
  ContributionStatus,
  DeadlinePolicy,
  FlowStatus,
  OverTargetPolicy,
  PayoutStatus,
  PledgeStatus,
  SettlementStatus,
} from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { hashMemberToken } from '../../common/crypto/account-cipher';
import {
  calculateContributionFees,
  isDccPairSupported,
  minorToMajorNumber,
} from '../../common/money/money.math';
import { PrismaService } from '../../common/prisma/prisma.service';
import { effectiveVisibility } from '../../common/privacy/effective-visibility';
import { LedgerService } from '../ledger/ledger.service';
import { PaymentsService } from '../payments/payments.service';
import {
  CreateContributionDto,
  CreateContributionResponseDto,
  CreatePledgeDto,
  PledgeResponseDto,
  PublicContributionStatusDto,
  PublicFlowDto,
  PublicReceiptVerifyDto,
  QuoteContributionDto,
  QuoteContributionResponseDto,
  UpdatePledgeStatusDto,
} from './contributions.dto';

@Injectable()
export class ContributionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
    @Optional() private readonly ledger?: LedgerService,
  ) {}

  async quoteForFlow(
    slug: string,
    dto: QuoteContributionDto,
  ): Promise<QuoteContributionResponseDto> {
    const flow = await this.findPublicFlowOrThrow(slug);
    const amountMinor = BigInt(dto.amountKobo);
    const paymentCurrency = dto.paymentCurrency.toUpperCase();

    this.assertPaymentCurrencyAllowed(flow.currency, flow.acceptedPaymentCurrencies, paymentCurrency);

    return this.buildPricingQuote({
      flowCurrency: flow.currency,
      paymentCurrency,
      amountMinor,
      feePayer: flow.feePayer,
      reference: `QUOTE-${flow.slug.slice(0, 8)}-${Date.now()}`,
    });
  }

  async initializePublicContribution(
    slug: string,
    dto: CreateContributionDto,
  ): Promise<CreateContributionResponseDto> {
    const flow = await this.findPublicFlowOrThrow(slug);

    if (flow.status === FlowStatus.PAUSED) {
      throw new ConflictException({
        code: 'FLOW_PAUSED',
        message: 'This Flow is currently paused by the organiser.',
      });
    }
    if (flow.status === FlowStatus.CLOSED) {
      throw new ConflictException({
        code: 'FLOW_CLOSED',
        message: 'This Flow has been closed to new contributions.',
      });
    }
    if (flow.status === FlowStatus.UNDER_REVIEW) {
      throw new ConflictException({
        code: 'FLOW_UNDER_REVIEW',
        message: 'This Flow is under review and cannot accept contributions right now.',
      });
    }
    if (flow.status !== FlowStatus.ACTIVE) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    if (
      flow.deadlinePolicy === DeadlinePolicy.HARD_STOP &&
      flow.deadlineAt &&
      flow.deadlineAt.getTime() < Date.now()
    ) {
      throw new ConflictException({
        code: 'FLOW_DEADLINE_PASSED',
        message: 'The contribution deadline for this Flow has passed.',
      });
    }

    if (
      flow.overTargetPolicy === OverTargetPolicy.STOP_AT_TARGET &&
      flow.targetKobo !== null &&
      flow.raisedKobo >= flow.targetKobo
    ) {
      throw new ConflictException({
        code: 'FLOW_TARGET_REACHED',
        message: 'This Flow has already reached its target goal.',
      });
    }

    if (flow.passcodeHash) {
      const suppliedHash = dto.passcode
        ? createHash('sha256').update(dto.passcode.trim()).digest('hex')
        : '';
      if (suppliedHash !== flow.passcodeHash) {
        throw new ForbiddenException({
          code: 'PASSCODE_REQUIRED',
          message: 'Enter the Flow passcode to contribute.',
        });
      }
    }

    const amountMinor = BigInt(dto.amountKobo);
    if (amountMinor < flow.minContributionKobo) {
      throw new BadRequestException({
        code: 'BELOW_MINIMUM_CONTRIBUTION',
        message: `Minimum contribution is ${minorToMajorNumber(flow.minContributionKobo)} ${flow.currency}.`,
      });
    }

    const paymentCurrency = (dto.paymentCurrency ?? flow.currency).toUpperCase();
    this.assertPaymentCurrencyAllowed(flow.currency, flow.acceptedPaymentCurrencies, paymentCurrency);

    let flowMemberId: string | null = null;
    if (dto.memberToken?.trim()) {
      const tokenHash = hashMemberToken(dto.memberToken.trim());
      const member = await this.prisma.flowMember.findFirst({
        where: { flowId: flow.id, accessTokenHash: tokenHash },
        select: { id: true },
      });
      if (!member) {
        throw new BadRequestException({
          code: 'INVALID_MEMBER_TOKEN',
          message: 'Your personal member link is expired or invalid.',
        });
      }
      flowMemberId = member.id;
    }

    const reference = `RF-${randomBytes(5).toString('hex').toUpperCase()}`;
    const receiptCode = `RVR-${randomBytes(4).toString('hex').toUpperCase()}`;

    const pricing = await this.buildPricingQuote({
      flowCurrency: flow.currency,
      paymentCurrency,
      amountMinor,
      feePayer: flow.feePayer,
      reference,
    });

    const appUrl = (process.env.PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
    const apiPublicUrl = (process.env.PUBLIC_API_URL ?? process.env.API_PUBLIC_URL ?? 'http://localhost:4000').replace(
      /\/+$/,
      '',
    );
    const redirectUrl = dto.redirectUrl ?? `${appUrl}/f/${flow.slug}?ref=${reference}`;
    const notificationUrl = `${apiPublicUrl}/webhooks/kora`;

    const isDcc = paymentCurrency !== flow.currency;
    const chargeCurrency = flow.currency;
    const koraInit = await this.payments.initializeCharge({
      reference,
      amountMinor: BigInt(pricing.flowAmountMinor),
      currency: chargeCurrency,
      ...(isDcc
        ? {
            paymentCurrency,
            settlementCurrency: flow.currency,
          }
        : {}),
      merchantBearsCost: flow.feePayer === 'ORGANISER',
      customerEmail: dto.contributorEmail,
      customerName: dto.displayName,
      narration: `Contribution to ${flow.title}`,
      redirectUrl,
      notificationUrl,
      metadata: {
        flowId: flow.id.slice(0, 36),
        flowSlug: flow.slug.slice(0, 40),
        ref: reference,
      },
    });

    await this.prisma.contribution.create({
      data: {
        flowId: flow.id,
        flowMemberId,
        reference,
        receiptCode,
        currency: flow.currency,
        paymentCurrency,
        fxRateApplied: isDcc ? pricing.fxRate : null,
        amountPaidSourceMinor: isDcc ? BigInt(pricing.chargeAmountSourceMinor) : null,
        amountKobo: BigInt(pricing.flowAmountMinor),
        feeKobo: BigInt(pricing.totalFeeMinor),
        netKobo: BigInt(pricing.organiserReceivesMinor),
        source: ContributionSource.KORA,
        status: ContributionStatus.INITIATED,
        settlementStatus: SettlementStatus.PENDING_SETTLEMENT,
        identityMode: dto.identityMode,
        amountHidden: dto.amountHidden ?? false,
        displayName: dto.displayName.trim(),
        contributorEmail: dto.contributorEmail.trim().toLowerCase(),
        message: dto.message?.trim() ?? null,
        attributionSource: dto.attributionSource ?? 'link',
      },
    });

    return {
      reference,
      receiptCode,
      checkoutUrl: koraInit.checkoutUrl,
      publicConfig: koraInit.publicConfig,
      pricing,
    };
  }

  /**
   * Safe status polling payload for S18 Processing screen (ZERO PII).
   */
  async getPublicContributionStatus(reference: string): Promise<PublicContributionStatusDto> {
    let row = await this.prisma.contribution.findUnique({
      where: { reference },
      include: { flow: { select: { slug: true } } },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'CONTRIBUTION_NOT_FOUND',
        message: 'Contribution reference not found.',
      });
    }

    if (
      (row.status === ContributionStatus.INITIATED || row.status === ContributionStatus.PENDING) &&
      row.source === ContributionSource.KORA &&
      this.ledger &&
      this.payments.hasConfiguredCredentials()
    ) {
      try {
        const verified = await this.payments.verifyCharge(row.koraReference ?? row.reference);
        if (verified.status === 'success') {
          await this.ledger.confirmVerifiedKoraContribution({
            reference: row.reference,
            alternateReference: verified.reference,
            verified,
          });
        } else if (verified.status === 'failed') {
          await this.ledger.markKoraChargeFailed({ reference: row.reference });
        }
        row =
          (await this.prisma.contribution.findUnique({
            where: { reference },
            include: { flow: { select: { slug: true } } },
          })) ?? row;
      } catch {
        // Kora may still be processing; return current DB state cleanly for next poll tick
      }
    }

    return {
      reference: row.reference,
      status: row.status,
      settlementStatus: row.settlementStatus,
      amountKobo: row.amountKobo.toString(),
      currency: row.currency,
      paymentCurrency: row.paymentCurrency,
      receiptCode: row.receiptCode,
      flowSlug: row.flow.slug,
      paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    };
  }

  /**
   * QR-scannable Receipt verification (/verify/[code], /r/[code]).
   * Strictly filters contributor name & amount through effectiveVisibility(..., 'PUBLIC').
   */
  async verifyPublicReceipt(receiptCode: string): Promise<PublicReceiptVerifyDto> {
    const contribution = await this.prisma.contribution.findUnique({
      where: { receiptCode },
      include: {
        flow: {
          include: {
            payee: {
              select: { resolvedName: true, accountMasked: true },
            },
          },
        },
      },
    });

    if (!contribution || contribution.flow.status === FlowStatus.DRAFT) {
      throw new NotFoundException({
        code: 'RECEIPT_NOT_FOUND',
        message: 'Receipt not found.',
      });
    }

    const vis = effectiveVisibility(
      contribution.flow,
      {
        displayName: contribution.displayName,
        contributorEmail: contribution.contributorEmail,
        identityMode: contribution.identityMode,
        amountHidden: contribution.amountHidden,
        amountKobo: contribution.amountKobo,
        message: contribution.message,
      },
      'PUBLIC',
    );

    return {
      receiptCode: contribution.receiptCode,
      reference: contribution.reference,
      status: contribution.status,
      source: contribution.source,
      currency: contribution.currency,
      paymentCurrency: contribution.paymentCurrency,
      paymentChannel: contribution.paymentChannel,
      displayName: vis.displayName,
      amountKobo: vis.amountKobo,
      isAnonymous: vis.isAnonymous,
      amountHidden: vis.amountHidden,
      flowTitle: contribution.flow.title,
      flowSlug: contribution.flow.slug,
      payeeName: contribution.flow.payee?.resolvedName ?? null,
      payeeMasked: contribution.flow.payee?.accountMasked ?? null,
      paidAt: contribution.paidAt ? contribution.paidAt.toISOString() : null,
    };
  }

  /**
   * Public Flow read model (GET /public/flows/:slug).
   * - Returns identical 404 for missing or DRAFT slugs.
   * - Filters every contribution strictly through effectiveVisibility(..., 'PUBLIC').
   * - Never leaks contributorEmail, Payee.accountNumberEnc, or member accessTokenHash/contact.
   */
  async getPublicFlow(slug: string): Promise<{ dto: PublicFlowDto; etag: string }> {
    const flow = await this.prisma.flow.findUnique({
      where: { slug },
      include: {
        owner: { select: { displayName: true, kycTier: true } },
        payee: {
          select: {
            rail: true,
            currency: true,
            bankName: true,
            accountMasked: true,
            resolvedName: true,
            nameMatchStatus: true,
            verifiedAt: true,
          },
        },
        contributions: {
          where: { status: ContributionStatus.SUCCESS },
          orderBy: { paidAt: 'desc' },
          take: 50,
          select: {
            id: true,
            receiptCode: true,
            displayName: true,
            contributorEmail: true,
            identityMode: true,
            amountHidden: true,
            amountKobo: true,
            message: true,
            source: true,
            paidAt: true,
            createdAt: true,
          },
        },
        updates: {
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
        payoutRequests: {
          where: { status: PayoutStatus.PAID },
          orderBy: { paidAt: 'desc' },
          take: 20,
          select: {
            id: true,
            amountKobo: true,
            purpose: true,
            paidAt: true,
          },
        },
        members: {
          orderBy: { createdAt: 'asc' },
          select: {
            name: true,
            status: true,
            shareKobo: true,
            paidKobo: true,
          },
        },
        _count: {
          select: {
            contributions: { where: { status: ContributionStatus.SUCCESS } },
          },
        },
      },
    });

    if (!flow || flow.status === FlowStatus.DRAFT) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const dto: PublicFlowDto = {
      id: flow.id,
      slug: flow.slug,
      type: flow.type,
      category: flow.category,
      title: flow.title,
      story: flow.story,
      coverImageUrl: flow.coverImageUrl,
      galleryUrls: flow.galleryUrls,
      currency: flow.currency,
      acceptedPaymentCurrencies: flow.acceptedPaymentCurrencies,
      targetKobo: flow.targetKobo !== null ? flow.targetKobo.toString() : null,
      deadlineAt: flow.deadlineAt ? flow.deadlineAt.toISOString() : null,
      deadlinePolicy: flow.deadlinePolicy,
      status: flow.status,
      overTargetPolicy: flow.overTargetPolicy,
      minContributionKobo: flow.minContributionKobo.toString(),
      suggestedAmounts: flow.suggestedAmounts,
      feePayer: flow.feePayer,
      ledgerVisibility: flow.ledgerVisibility,
      showRoster: flow.showRoster,
      showMessages: flow.showMessages,
      payeeKind: flow.payeeKind,
      hasPasscode: Boolean(flow.passcodeHash),
      raisedKobo: flow.raisedKobo.toString(),
      cashRecordedKobo: flow.cashRecordedKobo.toString(),
      releasedKobo: flow.releasedKobo.toString(),
      contributorCount: flow._count.contributions,
      owner: {
        displayName: flow.owner.displayName,
        kycTier: flow.owner.kycTier,
      },
      payee: flow.payee
        ? {
            rail: flow.payee.rail,
            currency: flow.payee.currency,
            bankName: flow.payee.bankName,
            accountMasked: flow.payee.accountMasked,
            resolvedName: flow.payee.resolvedName,
            nameMatchStatus: flow.payee.nameMatchStatus,
            verifiedAt: flow.payee.verifiedAt.toISOString(),
          }
        : null,
      contributions: flow.contributions.map((c) => {
        const vis = effectiveVisibility(
          flow,
          {
            displayName: c.displayName,
            contributorEmail: c.contributorEmail,
            identityMode: c.identityMode,
            amountHidden: c.amountHidden,
            amountKobo: c.amountKobo,
            message: c.message,
          },
          'PUBLIC',
        );
        return {
          id: c.id,
          receiptCode: c.receiptCode,
          displayName: vis.displayName,
          amountKobo: vis.amountKobo,
          isAnonymous: vis.isAnonymous,
          amountHidden: vis.amountHidden,
          message: vis.message,
          source: c.source,
          paidAt: (c.paidAt ?? c.createdAt).toISOString(),
        };
      }),
      updates: flow.updates.map((u) => ({
        id: u.id,
        body: u.deletedAt ? '[Update removed by organiser]' : u.body,
        imageUrls: u.deletedAt ? [] : u.imageUrls,
        isSystem: u.isSystem,
        isDeleted: Boolean(u.deletedAt),
        createdAt: u.createdAt.toISOString(),
      })),
      payouts: flow.payoutRequests.map((p) => ({
        id: p.id,
        amountKobo: p.amountKobo.toString(),
        purpose: p.purpose,
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
      })),
      roster: flow.showRoster
        ? flow.members.map((m) => ({
            name: m.name,
            status: m.status,
            shareKobo: m.shareKobo !== null ? m.shareKobo.toString() : null,
            paidKobo: m.paidKobo.toString(),
          }))
        : [],
      createdAt: flow.createdAt.toISOString(),
    };

    const etag = `"${createHash('sha256').update(JSON.stringify(dto)).digest('hex').slice(0, 24)}"`;
    return { dto, etag };
  }

  async assertStreamablePublicFlow(slug: string): Promise<void> {
    await this.findPublicFlowOrThrow(slug);
  }

  private async findPublicFlowOrThrow(slug: string) {
    const flow = await this.prisma.flow.findUnique({ where: { slug } });
    if (!flow || flow.status === FlowStatus.DRAFT) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }
    return flow;
  }

  private assertPaymentCurrencyAllowed(
    flowCurrency: string,
    acceptedCurrencies: string[],
    paymentCurrency: string,
  ): void {
    const allowed = new Set(acceptedCurrencies.map((c) => c.toUpperCase()));
    allowed.add(flowCurrency.toUpperCase());

    if (!allowed.has(paymentCurrency)) {
      throw new BadRequestException({
        code: 'PAYMENT_CURRENCY_NOT_ENABLED',
        message: `${paymentCurrency} is not enabled for this Flow.`,
      });
    }

    if (!isDccPairSupported(paymentCurrency, flowCurrency)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_CURRENCY_PAIR',
        message: `${paymentCurrency} cannot convert directly into ${flowCurrency} via Kora DCC.`,
      });
    }
  }

  private async buildPricingQuote(params: {
    flowCurrency: string;
    paymentCurrency: string;
    amountMinor: bigint;
    feePayer: 'CONTRIBUTOR' | 'ORGANISER';
    reference: string;
  }): Promise<QuoteContributionResponseDto> {
    const feeBreakdown = calculateContributionFees({
      amountMinor: params.amountMinor,
      currency: params.flowCurrency,
      feePayer: params.feePayer,
    });

    if (params.paymentCurrency === params.flowCurrency) {
      return {
        flowCurrency: params.flowCurrency,
        paymentCurrency: params.paymentCurrency,
        flowAmountMinor: feeBreakdown.flowAmountMinor.toString(),
        koraFeeMinor: feeBreakdown.koraFeeMinor.toString(),
        riveFeeMinor: feeBreakdown.riveFeeMinor.toString(),
        totalFeeMinor: feeBreakdown.totalFeeMinor.toString(),
        contributorPaysMinor: feeBreakdown.contributorPaysMinor.toString(),
        organiserReceivesMinor: feeBreakdown.organiserReceivesMinor.toString(),
        chargeAmountSourceMinor: feeBreakdown.contributorPaysMinor.toString(),
        chargeCurrency: params.paymentCurrency,
        fxRate: '1',
        fxIsIndicative: false,
        dccSupported: true,
      };
    }

    const quote = await this.payments.getConversionQuote({
      fromCurrency: params.flowCurrency,
      toCurrency: params.paymentCurrency,
      amountMinor: feeBreakdown.contributorPaysMinor,
      reference: params.reference,
    });

    return {
      flowCurrency: params.flowCurrency,
      paymentCurrency: params.paymentCurrency,
      flowAmountMinor: feeBreakdown.flowAmountMinor.toString(),
      koraFeeMinor: feeBreakdown.koraFeeMinor.toString(),
      riveFeeMinor: feeBreakdown.riveFeeMinor.toString(),
      totalFeeMinor: feeBreakdown.totalFeeMinor.toString(),
      contributorPaysMinor: feeBreakdown.contributorPaysMinor.toString(),
      organiserReceivesMinor: feeBreakdown.organiserReceivesMinor.toString(),
      chargeAmountSourceMinor: quote.toAmountMinor.toString(),
      chargeCurrency: params.paymentCurrency,
      fxRate: quote.rate,
      fxIsIndicative: quote.isIndicative,
      dccSupported: true,
    };
  }

  async createPublicPledge(
    slug: string,
    dto: CreatePledgeDto,
  ): Promise<PledgeResponseDto> {
    const flow = await this.findPublicFlowOrThrow(slug);
    if (flow.status !== FlowStatus.ACTIVE) {
      throw new ConflictException({
        code: 'FLOW_NOT_ACCEPTING_PLEDGES',
        message: 'Pledges can only be made while a Flow is active.',
      });
    }

    const promisedDate = new Date(dto.promisedFor);
    if (Number.isNaN(promisedDate.getTime())) {
      throw new BadRequestException({
        code: 'INVALID_DATE',
        message: 'Choose a valid promised date.',
      });
    }

    const pledge = await this.prisma.pledge.create({
      data: {
        flowId: flow.id,
        name: dto.name.trim(),
        contact: dto.contact.trim(),
        amountKobo: BigInt(dto.amountKobo),
        promisedFor: promisedDate,
        status: PledgeStatus.OPEN,
      },
    });

    return {
      id: pledge.id,
      flowId: pledge.flowId,
      name: pledge.name,
      contact: pledge.contact,
      amountKobo: pledge.amountKobo.toString(),
      promisedFor: pledge.promisedFor.toISOString(),
      status: pledge.status,
      createdAt: pledge.createdAt.toISOString(),
    };
  }

  async listFlowPledges(flowId: string): Promise<PledgeResponseDto[]> {
    const rows = await this.prisma.pledge.findMany({
      where: { flowId },
      orderBy: { promisedFor: 'asc' },
      take: 200,
    });
    return rows.map((p) => ({
      id: p.id,
      flowId: p.flowId,
      name: p.name,
      contact: p.contact,
      amountKobo: p.amountKobo.toString(),
      promisedFor: p.promisedFor.toISOString(),
      status: p.status,
      createdAt: p.createdAt.toISOString(),
    }));
  }

  async updatePledgeStatus(
    flowId: string,
    pledgeId: string,
    dto: UpdatePledgeStatusDto,
  ): Promise<PledgeResponseDto> {
    const existing = await this.prisma.pledge.findFirst({
      where: { id: pledgeId, flowId },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'PLEDGE_NOT_FOUND', message: 'Pledge not found.' });
    }
    const updated = await this.prisma.pledge.update({
      where: { id: pledgeId },
      data: { status: dto.status },
    });
    return {
      id: updated.id,
      flowId: updated.flowId,
      name: updated.name,
      contact: updated.contact,
      amountKobo: updated.amountKobo.toString(),
      promisedFor: updated.promisedFor.toISOString(),
      status: updated.status,
      createdAt: updated.createdAt.toISOString(),
    };
  }
}
