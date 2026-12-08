import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';
import {
  INDICATIVE_NGN_PER_UNIT,
  convertMinorByRate,
  isDccPairSupported,
  majorToMinorBigInt,
  minorToMajorNumber,
} from '../../common/money/money.math';

export interface KoraBankItem {
  name: string;
  slug: string;
  code: string;
  country: string;
}

export interface KoraMobileMoneyItem {
  name: string;
  slug: string;
  code: string;
  country: string;
}

export interface ResolvedPayeeAccount {
  accountName: string;
  bankCode: string;
  bankName?: string;
  accountNumber: string;
}

export interface InitializeKoraChargeInput {
  reference: string;
  amountMinor: bigint;
  currency: string;
  paymentCurrency?: string;
  settlementCurrency?: string;
  merchantBearsCost: boolean;
  customerEmail: string;
  customerName?: string;
  narration: string;
  redirectUrl: string;
  notificationUrl: string;
  channels?: string[];
  defaultChannel?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface KoraPublicInitConfig {
  key: string;
  reference: string;
  amount: number;
  currency: string;
  paymentCurrency?: string;
  settlementCurrency?: string;
  merchantBearsCost: boolean;
  channels: string[];
  narration: string;
  redirectUrl: string;
  notificationUrl: string;
  customer: {
    name: string;
    email: string;
  };
  metadata?: Record<string, string | number | boolean>;
}

export interface InitializeKoraChargeResult {
  reference: string;
  checkoutUrl: string;
  publicConfig: KoraPublicInitConfig;
}

export interface VerifiedKoraCharge {
  reference: string;
  status: string;
  currency: string;
  amountMinor: bigint;
  amountPaidMinor: bigint;
  amountAcceptedMinor: bigint;
  feeMinor: bigint;
  settlementAmountMinor: bigint | null;
  settlementCurrency: string | null;
  paymentMethod: string | null;
  paymentEvent: string | null;
  raw: Record<string, unknown>;
}

export interface ConversionQuoteResult {
  fromCurrency: string;
  toCurrency: string;
  fromAmountMinor: bigint;
  toAmountMinor: bigint;
  rate: string;
  rateReference: string | null;
  expiresAt: string | null;
  isIndicative: boolean;
}

export interface KoraCurrencyBalance {
  availableMinor: bigint;
  pendingMinor: bigint;
}

export interface DisbursePayoutInput {
  reference: string;
  amountMinor: bigint;
  currency: string;
  rail: 'BANK_ACCOUNT' | 'MOBILE_MONEY';
  bankCode: string;
  accountNumber: string;
  recipientName: string;
  recipientEmail: string;
  narration: string;
  notificationUrl: string;
}

export interface DisbursePayoutResult {
  reference: string;
  status: 'success' | 'processing' | 'pending';
  feeMinor: bigint;
  raw: Record<string, unknown>;
}

export interface VerifiedKoraPayout {
  reference: string;
  status: 'success' | 'failed' | 'processing' | 'pending';
  amountMinor: bigint;
  feeMinor: bigint;
  currency: string;
  message: string | null;
  traceId: string | null;
}

export class DisburseUncertainError extends ServiceUnavailableException {}

interface KoraEnvelope<T> {
  status: boolean;
  message: string;
  data?: T;
  customer?: T;
}

const METADATA_KEY_REGEX = /^[A-Za-z0-9-]{1,20}$/;

/**
 * Sole module allowed to communicate with Kora APIs (GEMINI.md & docs/KORA_NOTES.md).
 * Converts all monetary payloads between RiveFlow BigInt minor units and Kora major units
 * at this HTTP boundary.
 */
@Injectable()
export class PaymentsService {
  private readonly baseUrl: string;

  constructor(private readonly logger: StructuredLoggerService) {
    this.baseUrl = (process.env.KORA_BASE_URL ?? 'https://api.korapay.com').replace(/\/+$/, '');
  }

  hasConfiguredCredentials(): boolean {
    const key = process.env.KORA_SECRET_KEY?.trim();
    return Boolean(key && key !== 'sk_test_replace_me');
  }

  isTestMode(): boolean {
    const key = process.env.KORA_SECRET_KEY?.trim() ?? '';
    return key.startsWith('sk_test_');
  }

  private getSecretKey(): string {
    const key = process.env.KORA_SECRET_KEY?.trim();
    if (!key || key === 'sk_test_replace_me') {
      throw new ServiceUnavailableException({
        code: 'KORA_NOT_CONFIGURED',
        message: 'Kora credentials are not configured yet.',
      });
    }
    return key;
  }

  private getPublicKey(): string {
    return process.env.KORA_PUBLIC_KEY?.trim() ?? '';
  }

  private sanitizeMetadata(
    metadata?: Record<string, string | number | boolean>,
  ): Record<string, string | number | boolean> | undefined {
    if (!metadata) return undefined;
    const entries = Object.entries(metadata).filter(
      ([k, v]) => METADATA_KEY_REGEX.test(k) && v !== undefined && v !== null,
    );
    if (entries.length === 0) return undefined;
    return Object.fromEntries(entries.slice(0, 5));
  }

  private resolveDefaultChannels(paymentCurrency: string): string[] {
    const cur = paymentCurrency.toUpperCase();
    if (cur === 'NGN') return ['bank_transfer', 'card', 'pay_with_bank'];
    if (cur === 'KES' || cur === 'GHS') return ['card', 'mobile_money'];
    return ['card'];
  }

  private async requestKora<T>(
    path: string,
    init: { method: 'GET' | 'POST'; body?: unknown; usePublicKey?: boolean },
  ): Promise<T> {
    const token = init.usePublicKey
      ? process.env.KORA_PUBLIC_KEY?.trim() || this.getSecretKey()
      : this.getSecretKey();

    // Retry ONLY idempotent GET calls with exponential backoff (kora-integration rule).
    const maxAttempts = init.method === 'GET' ? 3 : 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(`${this.baseUrl}${path}`, {
          method: init.method,
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
          signal: AbortSignal.timeout(12_000),
        });

        const json = (await res.json()) as KoraEnvelope<T>;
        const payloadData = json.data ?? json.customer;
        if (!res.ok || !json.status || payloadData === undefined) {
          this.logger.warn('kora_api_rejected', {
            path,
            httpStatus: res.status,
            message: json?.message,
          });
          if (init.method === 'GET' && res.status >= 500 && attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 250 * attempt));
            continue;
          }
          throw new BadRequestException({
            code: 'KORA_REQUEST_FAILED',
            message: json?.message || 'Could not process request with Kora right now.',
          });
        }
        return payloadData;
      } catch (err) {
        lastError = err;
        if (err instanceof BadRequestException || err instanceof ServiceUnavailableException) {
          throw err;
        }
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 250 * attempt));
        }
      }
    }

    this.logger.error('kora_network_error', {
      path,
      error: lastError instanceof Error ? lastError.message : String(lastError),
    });
    throw new ServiceUnavailableException({
      code: 'KORA_UNREACHABLE',
      message: 'Could not reach Kora right now. Please try again shortly.',
    });
  }

  /**
   * Verifies incoming Kora webhook requests BEFORE any DB query.
   * Per kora_docs/getting_started/webhook.md:
   * x-korapay-signature = HMAC-SHA256 hex digest of JSON.stringify(req.body.data) signed with Kora Secret Key.
   */
  verifyWebhookSignature(signatureHeader: string | undefined, bodyData: unknown): boolean {
    const secret =
      process.env.KORA_WEBHOOK_SECRET?.trim() || process.env.KORA_SECRET_KEY?.trim();

    if (!secret || secret === 'sk_test_replace_me') {
      return false;
    }
    if (
      typeof signatureHeader !== 'string' ||
      signatureHeader.trim().length === 0 ||
      bodyData === undefined ||
      bodyData === null ||
      typeof bodyData !== 'object'
    ) {
      return false;
    }

    const expectedHex = createHmac('sha256', secret)
      .update(JSON.stringify(bodyData))
      .digest('hex');

    const expectedBuf = Buffer.from(expectedHex.toLowerCase(), 'utf8');
    const providedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), 'utf8');
    if (expectedBuf.length !== providedBuf.length) {
      return false;
    }
    return timingSafeEqual(expectedBuf, providedBuf);
  }

  async initializeCharge(
    input: InitializeKoraChargeInput,
  ): Promise<InitializeKoraChargeResult> {
    const currency = input.currency.toUpperCase();
    const paymentCurrency = (input.paymentCurrency ?? currency).toUpperCase();
    const settlementCurrency = (input.settlementCurrency ?? currency).toUpperCase();

    if (paymentCurrency !== settlementCurrency && !isDccPairSupported(paymentCurrency, settlementCurrency)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_CURRENCY_PAIR',
        message: `${paymentCurrency} cannot settle directly into ${settlementCurrency}.`,
      });
    }

    const majorAmount = minorToMajorNumber(input.amountMinor);
    const channels =
      input.channels && input.channels.length > 0
        ? input.channels
        : this.resolveDefaultChannels(paymentCurrency);
    const cleanMeta = this.sanitizeMetadata(input.metadata);

    const requestBody: Record<string, unknown> = {
      amount: majorAmount,
      currency,
      reference: input.reference,
      redirect_url: input.redirectUrl,
      notification_url: input.notificationUrl,
      narration: input.narration.slice(0, 100),
      channels,
      merchant_bears_cost: input.merchantBearsCost,
      customer: {
        name: (input.customerName?.trim() || 'RiveFlow Contributor').slice(0, 80),
        email: input.customerEmail.trim().toLowerCase(),
      },
    };

    if (input.defaultChannel && channels.includes(input.defaultChannel)) {
      requestBody.default_channel = input.defaultChannel;
    }

    if (paymentCurrency !== settlementCurrency) {
      requestBody.payment_currency = paymentCurrency;
      requestBody.settlement_currency = settlementCurrency;
    }

    if (cleanMeta) {
      requestBody.metadata = cleanMeta;
    }

    const data = await this.requestKora<{
      reference?: string;
      checkout_url?: string;
    }>('/merchant/api/v1/charges/initialize', {
      method: 'POST',
      body: requestBody,
    });

    if (!data.checkout_url) {
      this.logger.error('kora_initialize_missing_checkout_url', {
        reference: input.reference,
      });
      throw new ServiceUnavailableException({
        code: 'KORA_INVALID_RESPONSE',
        message: 'Kora did not return a checkout URL.',
      });
    }

    return {
      reference: data.reference ?? input.reference,
      checkoutUrl: data.checkout_url,
      publicConfig: {
        key: this.getPublicKey(),
        reference: data.reference ?? input.reference,
        amount: majorAmount,
        currency,
        ...(paymentCurrency !== settlementCurrency
          ? { paymentCurrency, settlementCurrency }
          : {}),
        merchantBearsCost: input.merchantBearsCost,
        channels,
        narration: input.narration.slice(0, 100),
        redirectUrl: input.redirectUrl,
        notificationUrl: input.notificationUrl,
        customer: {
          name: (input.customerName?.trim() || 'RiveFlow Contributor').slice(0, 80),
          email: input.customerEmail.trim().toLowerCase(),
        },
        ...(cleanMeta ? { metadata: cleanMeta } : {}),
      },
    };
  }

  /**
   * Authoritative charge verification via GET /merchant/api/v1/charges/:reference.
   * Always credits amount_accepted (falling back to amount_paid / amount) per KORA_NOTES §4.
   */
  async verifyCharge(reference: string): Promise<VerifiedKoraCharge> {
    const data = await this.requestKora<Record<string, unknown>>(
      `/merchant/api/v1/charges/${encodeURIComponent(reference)}`,
      { method: 'GET' },
    );

    const amountMinor = majorToMinorBigInt(data.amount as number | string | undefined);
    const amountPaidMinor = majorToMinorBigInt(
      (data.amount_paid ?? data.amount) as number | string | undefined,
    );
    const amountAcceptedMinor = majorToMinorBigInt(
      (data.amount_accepted ?? data.amount_paid ?? data.amount) as number | string | undefined,
    );
    const feeMinor = majorToMinorBigInt(data.fee as number | string | undefined);
    const settlementAmountMinor =
      data.settlement_amount !== undefined && data.settlement_amount !== null
        ? majorToMinorBigInt(data.settlement_amount as number | string)
        : null;

    const bankTransfer =
      typeof data.bank_transfer === 'object' && data.bank_transfer !== null
        ? (data.bank_transfer as Record<string, unknown>)
        : null;

    const inferredMethod =
      typeof data.payment_method === 'string' && data.payment_method.trim()
        ? data.payment_method.toLowerCase()
        : typeof data.channel === 'string' && data.channel.trim()
          ? data.channel.toLowerCase()
          : bankTransfer
            ? 'bank_transfer'
            : data.pay_with_bank
              ? 'pay_with_bank'
              : data.mobile_money
                ? 'mobile_money'
                : data.card
                  ? 'card'
                  : null;

    return {
      reference: String(data.reference ?? reference),
      status: String(data.status ?? '').toLowerCase(),
      currency: String(data.currency ?? 'NGN').toUpperCase(),
      amountMinor,
      amountPaidMinor,
      amountAcceptedMinor,
      feeMinor,
      settlementAmountMinor,
      settlementCurrency:
        typeof data.settlement_currency === 'string'
          ? data.settlement_currency.toUpperCase()
          : null,
      paymentMethod: inferredMethod,
      paymentEvent:
        bankTransfer && typeof bankTransfer.payment_event === 'string'
          ? bankTransfer.payment_event
          : null,
      raw: data,
    };
  }

  /**
   * Queries Kora Conversion Rate API when credentials are configured,
   * or falls back to clearly labelled indicative preview rates when pre-sandbox.
   */
  async getConversionQuote(params: {
    fromCurrency: string;
    toCurrency: string;
    amountMinor: bigint;
    reference: string;
  }): Promise<ConversionQuoteResult> {
    const fromCurrency = params.fromCurrency.toUpperCase();
    const toCurrency = params.toCurrency.toUpperCase();

    if (fromCurrency === toCurrency) {
      return {
        fromCurrency,
        toCurrency,
        fromAmountMinor: params.amountMinor,
        toAmountMinor: params.amountMinor,
        rate: '1',
        rateReference: null,
        expiresAt: null,
        isIndicative: false,
      };
    }

    if (!isDccPairSupported(fromCurrency, toCurrency)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_CURRENCY_PAIR',
        message: `${fromCurrency} cannot be converted directly to ${toCurrency}.`,
      });
    }

    if (this.hasConfiguredCredentials()) {
      try {
        const live = await this.requestKora<{
          from_currency: string;
          to_currency: string;
          from_amount: number | string;
          to_amount: number | string;
          rate: number | string;
          reference: string;
          expiry_date?: string;
        }>('/api/v1/conversions/rates', {
          method: 'POST',
          body: {
            amount: minorToMajorNumber(params.amountMinor),
            from_currency: fromCurrency,
            to_currency: toCurrency,
            reference: params.reference,
          },
        });

        return {
          fromCurrency,
          toCurrency,
          fromAmountMinor: majorToMinorBigInt(live.from_amount),
          toAmountMinor: majorToMinorBigInt(live.to_amount),
          rate: String(live.rate),
          rateReference: live.reference,
          expiresAt: live.expiry_date ?? null,
          isIndicative: false,
        };
      } catch (err) {
        this.logger.warn('kora_rate_quote_fallback_indicative', {
          fromCurrency,
          toCurrency,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    const fromToNgn = INDICATIVE_NGN_PER_UNIT[fromCurrency] ?? '1';
    const toToNgn = INDICATIVE_NGN_PER_UNIT[toCurrency] ?? '1';
    const amountInNgn = convertMinorByRate(params.amountMinor, fromToNgn, 'MULTIPLY');
    const convertedMinor = convertMinorByRate(amountInNgn, toToNgn, 'DIVIDE');
    const approxRate =
      fromCurrency === 'NGN'
        ? (1 / Number(toToNgn)).toFixed(6)
        : toCurrency === 'NGN'
          ? fromToNgn
          : (Number(fromToNgn) / Number(toToNgn)).toFixed(6);

    return {
      fromCurrency,
      toCurrency,
      fromAmountMinor: params.amountMinor,
      toAmountMinor: convertedMinor,
      rate: approxRate,
      rateReference: null,
      expiresAt: null,
      isIndicative: true,
    };
  }

  private normalizeResolveCurrency(code: string): string {
    const upper = code.trim().toUpperCase();
    if (upper === 'NG') return 'NGN';
    if (upper === 'KE') return 'KES';
    if (upper === 'GH') return 'GHS';
    if (upper === 'ZA') return 'ZAR';
    return upper;
  }

  async listBanks(countryCode = 'NG'): Promise<KoraBankItem[]> {
    return this.requestKora<KoraBankItem[]>(
      `/merchant/api/v1/misc/banks?countryCode=${encodeURIComponent(countryCode.trim().toUpperCase())}`,
      { method: 'GET', usePublicKey: true },
    );
  }

  async listMobileMoney(countryCode = 'KE'): Promise<KoraMobileMoneyItem[]> {
    return this.requestKora<KoraMobileMoneyItem[]>(
      `/merchant/api/v1/misc/mobile-money?countryCode=${encodeURIComponent(countryCode.trim().toUpperCase())}`,
      { method: 'GET', usePublicKey: true },
    );
  }

  async resolveBankAccount(
    bankCode: string,
    accountNumber: string,
    currencyOrCountry = 'NGN',
  ): Promise<ResolvedPayeeAccount> {
    const currency = this.normalizeResolveCurrency(currencyOrCountry);
    const data = await this.requestKora<{
      bank_name: string;
      bank_code: string;
      account_number: string;
      account_name: string;
    }>('/merchant/api/v1/misc/banks/resolve', {
      method: 'POST',
      body: { bank: bankCode, account: accountNumber, currency },
    });

    return {
      accountName: data.account_name,
      bankCode: data.bank_code,
      bankName: data.bank_name,
      accountNumber: data.account_number,
    };
  }

  async resolveMobileMoney(
    mobileMoneyCode: string,
    phoneNumber: string,
    currencyOrCountry = 'GHS',
  ): Promise<ResolvedPayeeAccount> {
    const currency = this.normalizeResolveCurrency(currencyOrCountry);
    const data = await this.requestKora<{
      mobile_money_operator: string;
      mobile_money_code: string;
      phone_number: string;
      account_name: string;
    }>('/merchant/api/v1/misc/mobile-money/resolve', {
      method: 'POST',
      body: { mobileMoneyCode, phoneNumber, currency },
    });

    return {
      accountName: data.account_name,
      bankCode: data.mobile_money_code,
      bankName: data.mobile_money_operator,
      accountNumber: data.phone_number,
    };
  }

  /**
   * Queries Kora GET /merchant/api/v1/balances to confirm settled available_balance before payout.
   */
  async getMerchantBalances(): Promise<Record<string, KoraCurrencyBalance>> {
    const raw = await this.requestKora<
      Record<string, { available_balance?: number | string; pending_balance?: number | string }>
    >('/merchant/api/v1/balances', { method: 'GET' });

    const out: Record<string, KoraCurrencyBalance> = {};
    for (const [currency, entry] of Object.entries(raw)) {
      if (!entry || typeof entry !== 'object') continue;
      out[currency.toUpperCase()] = {
        availableMinor: majorToMinorBigInt(entry.available_balance),
        pendingMinor: majorToMinorBigInt(entry.pending_balance),
      };
    }
    return out;
  }

  /**
   * Initiates single payout via POST /merchant/api/v1/transactions/disburse.
   * Per kora_docs/payouts/payout_api.md: any 5xx or timeout throws DisburseUncertainError
   * so the Saga keeps the payout in PROCESSING for GET /api/v1/transactions/:reference recovery.
   */
  async disbursePayout(input: DisbursePayoutInput): Promise<DisbursePayoutResult> {
    const secret = this.getSecretKey();
    const majorAmount = minorToMajorNumber(input.amountMinor);
    const currency = input.currency.toUpperCase();

    const destination: Record<string, unknown> = {
      type: input.rail === 'MOBILE_MONEY' ? 'mobile_money' : 'bank_account',
      amount: majorAmount,
      currency,
      narration: input.narration.slice(0, 100),
      customer: {
        name: input.recipientName.slice(0, 80),
        email: input.recipientEmail.trim().toLowerCase(),
      },
    };

    if (input.rail === 'MOBILE_MONEY') {
      destination.mobile_money = {
        operator: input.bankCode,
        mobile_number: input.accountNumber,
      };
    } else {
      destination.bank_account = {
        bank: input.bankCode,
        account: input.accountNumber,
      };
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}/merchant/api/v1/transactions/disburse`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reference: input.reference,
          destination,
          notification_url: input.notificationUrl,
        }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (err) {
      this.logger.warn('kora_disburse_network_uncertain', {
        reference: input.reference,
        error: err instanceof Error ? err.message : String(err),
      });
      throw new DisburseUncertainError({
        code: 'PAYOUT_STATUS_UNCERTAIN',
        message: 'Payout request timed out; recovery job will verify status with Kora.',
      });
    }

    if (res.status >= 500) {
      this.logger.warn('kora_disburse_5xx_uncertain', {
        reference: input.reference,
        httpStatus: res.status,
      });
      throw new DisburseUncertainError({
        code: 'PAYOUT_STATUS_UNCERTAIN',
        message: `Kora returned HTTP ${res.status}; payout queued for status verification.`,
      });
    }

    const json = (await res.json()) as KoraEnvelope<Record<string, unknown>>;
    if (!res.ok || !json.status || !json.data) {
      this.logger.warn('kora_disburse_rejected', {
        reference: input.reference,
        httpStatus: res.status,
        message: json?.message,
      });
      throw new BadRequestException({
        code: 'KORA_DISBURSE_REJECTED',
        message: json?.message || 'Kora rejected this payout request.',
      });
    }

    const statusStr = String(json.data.status ?? 'processing').toLowerCase();
    const normalized =
      statusStr === 'success' ? 'success' : statusStr === 'pending' ? 'pending' : 'processing';

    return {
      reference: String(json.data.reference ?? input.reference),
      status: normalized,
      feeMinor: majorToMinorBigInt(json.data.fee as number | string | undefined),
      raw: json.data,
    };
  }

  /**
   * Queries authoritative single-payout status via GET /api/v1/transactions/:reference
   * (note Kora omits /merchant/ on this path per KORA_NOTES §1 & bulk_payout_via_api.md).
   */
  async verifyPayout(reference: string): Promise<VerifiedKoraPayout> {
    const data = await this.requestKora<Record<string, unknown>>(
      `/api/v1/transactions/${encodeURIComponent(reference)}`,
      { method: 'GET' },
    );

    const statusRaw = String(data.status ?? '').toLowerCase();
    const status: VerifiedKoraPayout['status'] =
      statusRaw === 'success'
        ? 'success'
        : statusRaw === 'failed'
          ? 'failed'
          : statusRaw === 'pending'
            ? 'pending'
            : 'processing';

    return {
      reference: String(data.reference ?? reference),
      status,
      amountMinor: majorToMinorBigInt(data.amount as number | string | undefined),
      feeMinor: majorToMinorBigInt(data.fee as number | string | undefined),
      currency: String(data.currency ?? 'NGN').toUpperCase(),
      message: typeof data.message === 'string' ? data.message : null,
      traceId: typeof data.trace_id === 'string' ? data.trace_id : null,
    };
  }
}
