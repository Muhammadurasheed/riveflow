import { FeePayer, MemberStatus } from '@prisma/client';

export const DEFAULT_KORA_LOCAL_BPS = 150n; // 1.5%
export const DEFAULT_RIVE_FEE_BPS = 150n; // 1.5%
export const NGN_FEE_CAP_MINOR = 200_000n; // ₦2,000 cap per leg for NGN local transfers

const FX_SCALE = 100_000_000n; // 8-decimal fixed-point BigInt scaling

/**
 * Direct Conversion & DCC pair matrix verified from kora_docs/conversions/overview.md.
 * Note: NGN does NOT pair directly with XAF, XOF, or USDT (those pair only with USD).
 */
const DIRECT_CONVERSION_PAIRS: Record<string, ReadonlySet<string>> = {
  NGN: new Set(['NGN', 'USD', 'KES', 'GHS', 'ZAR', 'TZS', 'EGP', 'EUR', 'GBP', 'CNY']),
  USD: new Set(['USD', 'NGN', 'KES', 'GHS', 'ZAR', 'XAF', 'XOF', 'TZS', 'EGP', 'EUR', 'GBP', 'CNY', 'USDT']),
  KES: new Set(['KES', 'NGN', 'USD', 'GHS', 'ZAR']),
  GHS: new Set(['GHS', 'NGN', 'USD', 'KES', 'ZAR']),
  ZAR: new Set(['ZAR', 'NGN', 'USD', 'KES', 'GHS']),
  XAF: new Set(['XAF', 'USD']),
  XOF: new Set(['XOF', 'USD']),
  USDT: new Set(['USDT', 'USD']),
  TZS: new Set(['TZS', 'NGN', 'USD']),
  EGP: new Set(['EGP', 'NGN', 'USD']),
  EUR: new Set(['EUR', 'NGN', 'USD']),
  GBP: new Set(['GBP', 'NGN', 'USD']),
  CNY: new Set(['CNY', 'NGN', 'USD']),
};

/**
 * Indicative fallback major-unit FX rate to 1 NGN for pre-sandbox quote previews ONLY.
 * Live Kora conversions always use POST /api/v1/conversions/rates when configured.
 */
export const INDICATIVE_NGN_PER_UNIT: Record<string, string> = {
  NGN: '1',
  USD: '1580',
  GHS: '105',
  KES: '12.2',
  ZAR: '88',
  GBP: '2010',
  EUR: '1680',
  TZS: '0.62',
  EGP: '31.5',
  CNY: '218',
  XAF: '2.56',
  XOF: '2.56',
  USDT: '1580',
};

/**
 * Integer basis-point fee calculation with half-up rounding:
 * e.g. 150 bps = 1.50%, rounded half-up to nearest minor unit.
 */
export function calcBpsFee(amountMinor: bigint, bps: bigint, capMinor?: bigint): bigint {
  if (amountMinor <= 0n || bps <= 0n) return 0n;
  const raw = (amountMinor * bps + 5_000n) / 10_000n;
  return capMinor !== undefined && raw > capMinor ? capMinor : raw;
}

/**
 * Formats integer minor units (e.g. 100050n kobo) into exact major-unit string ("1000.50")
 * without IEEE-754 floating-point conversion errors.
 */
export function minorToMajorString(amountMinor: bigint): string {
  const isNeg = amountMinor < 0n;
  const abs = isNeg ? -amountMinor : amountMinor;
  const whole = abs / 100n;
  const frac = (abs % 100n).toString().padStart(2, '0');
  const trimmed = frac === '00' ? whole.toString() : `${whole.toString()}.${frac.replace(/0+$/, '')}`;
  return isNeg ? `-${trimmed}` : trimmed;
}

/**
 * Converts integer minor units into Kora wire JSON number ("1000.50" -> 1000.5, "1000.00" -> 1000).
 */
export function minorToMajorNumber(amountMinor: bigint): number {
  return Number(minorToMajorString(amountMinor));
}

/**
 * Parses Kora major-unit wire values (number or string like "2500", "150.99", 1473.12)
 * into exact BigInt minor units via decimal string splitting (never float multiplication).
 */
export function majorToMinorBigInt(raw: number | string | null | undefined): bigint {
  if (raw === null || raw === undefined) return 0n;
  const text = (typeof raw === 'number' ? raw.toString() : String(raw)).trim().replace(/,/g, '');
  if (!text) return 0n;

  const negative = text.startsWith('-');
  const unsigned = negative ? text.slice(1) : text;

  // Handle scientific notation safely if a huge/tiny float arrives from upstream JSON
  let decimalText = unsigned;
  if (/e/i.test(unsigned)) {
    const num = Number(unsigned);
    if (!Number.isFinite(num)) return 0n;
    decimalText = num.toFixed(2);
  }

  const clean = decimalText.replace(/[^0-9.]/g, '');
  if (!clean) return 0n;

  const [wholeRaw = '0', fracRaw = ''] = clean.split('.');
  const whole = BigInt(wholeRaw || '0');
  const fracTwo = BigInt((fracRaw + '00').slice(0, 2));

  // Half-up rounding if upstream Kora JSON has >2 fractional digits (e.g. "10.005")
  const thirdDigit = fracRaw.length > 2 ? Number(fracRaw[2]) : 0;
  const roundUp = thirdDigit >= 5 ? 1n : 0n;

  const minor = whole * 100n + fracTwo + roundUp;
  return negative ? -minor : minor;
}

/**
 * Parses a decimal string ("1580.25") into 8-decimal scaled BigInt without floats.
 */
export function parseDecimalScaled(decimalStr: string): bigint {
  const clean = decimalStr.trim().replace(/[^0-9.]/g, '');
  if (!clean) return 0n;
  const [wholeRaw = '0', fracRaw = ''] = clean.split('.');
  const fracEight = (fracRaw + '00000000').slice(0, 8);
  return BigInt(wholeRaw || '0') * FX_SCALE + BigInt(fracEight || '0');
}

/**
 * Converts minor units using a decimal rate string (e.g. "1580" NGN per 1 USD) cleanly in BigInt.
 */
export function convertMinorByRate(
  amountMinor: bigint,
  rateDecimal: string,
  direction: 'MULTIPLY' | 'DIVIDE' = 'MULTIPLY',
): bigint {
  if (amountMinor <= 0n) return 0n;
  const scaledRate = parseDecimalScaled(rateDecimal);
  if (scaledRate <= 0n) return 0n;

  if (direction === 'MULTIPLY') {
    return (amountMinor * scaledRate + FX_SCALE / 2n) / FX_SCALE;
  }
  return (amountMinor * FX_SCALE + scaledRate / 2n) / scaledRate;
}

/**
 * Validates whether a (paymentCurrency, settlementCurrency) pair is supported directly by Kora DCC.
 */
export function isDccPairSupported(paymentCurrency: string, settlementCurrency: string): boolean {
  const pay = paymentCurrency.toUpperCase();
  const settle = settlementCurrency.toUpperCase();
  if (pay === settle) return true;
  const allowed = DIRECT_CONVERSION_PAIRS[pay];
  return allowed ? allowed.has(settle) : false;
}

export function getEnvRiveFeeBps(): bigint {
  const raw = process.env.RIVE_FEE_PERCENT;
  if (!raw) return DEFAULT_RIVE_FEE_BPS;
  const scaled = parseDecimalScaled(raw); // 1.5 -> 1.5 * 10^8 -> bps = 150
  return (scaled * 100n + FX_SCALE / 2n) / FX_SCALE;
}

export interface FeeBreakdown {
  flowAmountMinor: bigint;
  koraFeeMinor: bigint;
  riveFeeMinor: bigint;
  totalFeeMinor: bigint;
  contributorPaysMinor: bigint;
  organiserReceivesMinor: bigint;
}

/**
 * Computes transparent RiveFlow + Kora fees in the contribution's currency minor units,
 * matching S2 /fees and frontend calculateFeePreview rules.
 */
export function calculateContributionFees(params: {
  amountMinor: bigint;
  currency: string;
  feePayer: FeePayer;
  riveFeeBps?: bigint;
}): FeeBreakdown {
  const cur = params.currency.toUpperCase();
  const cap = cur === 'NGN' ? NGN_FEE_CAP_MINOR : undefined;
  const riveBps = params.riveFeeBps ?? getEnvRiveFeeBps();

  const koraFeeMinor = calcBpsFee(params.amountMinor, DEFAULT_KORA_LOCAL_BPS, cap);
  const riveFeeMinor = calcBpsFee(params.amountMinor, riveBps, cap);
  const totalFeeMinor = koraFeeMinor + riveFeeMinor;

  if (params.feePayer === FeePayer.CONTRIBUTOR) {
    return {
      flowAmountMinor: params.amountMinor,
      koraFeeMinor,
      riveFeeMinor,
      totalFeeMinor,
      contributorPaysMinor: params.amountMinor + totalFeeMinor,
      organiserReceivesMinor: params.amountMinor,
    };
  }

  const net = params.amountMinor > totalFeeMinor ? params.amountMinor - totalFeeMinor : 0n;
  return {
    flowAmountMinor: params.amountMinor,
    koraFeeMinor,
    riveFeeMinor,
    totalFeeMinor,
    contributorPaysMinor: params.amountMinor,
    organiserReceivesMinor: net,
  };
}

/**
 * Computes next Split MemberStatus when paidKobo changes.
 */
export function computeMemberStatus(
  paidKobo: bigint,
  shareKobo: bigint | null,
  currentStatus: MemberStatus,
): MemberStatus {
  if (currentStatus === MemberStatus.EXCUSED && paidKobo <= 0n) {
    return MemberStatus.EXCUSED;
  }
  if (shareKobo === null || shareKobo <= 0n) {
    return paidKobo > 0n ? MemberStatus.CLEARED : MemberStatus.OWING;
  }
  if (paidKobo <= 0n) return MemberStatus.OWING;
  if (paidKobo < shareKobo) return MemberStatus.PARTIAL;
  if (paidKobo === shareKobo) return MemberStatus.CLEARED;
  return MemberStatus.OVERPAID;
}
