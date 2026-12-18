export type SupportedCurrency = 'NGN' | 'USD' | 'GHS' | 'KES' | 'ZAR' | 'GBP' | 'EUR';

export interface CurrencyConfig {
  code: SupportedCurrency;
  symbol: string;
  name: string;
  minorUnitName: string;
  /** Indicative demo FX rate to 1 NGN (major units) for Phase 1 /fees preview only */
  indicativeNgnPerUnit: number;
}

export const CURRENCIES: Record<SupportedCurrency, CurrencyConfig> = {
  NGN: {
    code: 'NGN',
    symbol: '₦',
    name: 'Nigerian Naira',
    minorUnitName: 'kobo',
    indicativeNgnPerUnit: 1,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    minorUnitName: 'cents',
    indicativeNgnPerUnit: 1580,
  },
  GHS: {
    code: 'GHS',
    symbol: '₵',
    name: 'Ghanaian Cedi',
    minorUnitName: 'pesewas',
    indicativeNgnPerUnit: 105,
  },
  KES: {
    code: 'KES',
    symbol: 'KSh',
    name: 'Kenyan Shilling',
    minorUnitName: 'cents',
    indicativeNgnPerUnit: 12.2,
  },
  ZAR: {
    code: 'ZAR',
    symbol: 'R',
    name: 'South African Rand',
    minorUnitName: 'cents',
    indicativeNgnPerUnit: 88,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound',
    minorUnitName: 'pence',
    indicativeNgnPerUnit: 2010,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    minorUnitName: 'cents',
    indicativeNgnPerUnit: 1680,
  },
};

const moneyFormatters = new Map<string, Intl.NumberFormat>();

export function formatMoney(
  minor: string | bigint | number | null | undefined,
  currency = 'NGN',
): string {
  const amount = BigInt(minor ?? 0);
  const fractionDigits = currency === 'JPY' || currency === 'KRW' ? 0 : 2;
  const divisor = 10n ** BigInt(fractionDigits);
  const absolute = amount < 0n ? -amount : amount;
  const major = absolute / divisor;
  const fraction = (absolute % divisor).toString().padStart(fractionDigits, '0');

  let formatter = moneyFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    });
    moneyFormatters.set(currency, formatter);
  }

  const parts = formatter.formatToParts(major);
  const decimal =
    new Intl.NumberFormat('en-GH')
      .formatToParts(1.1)
      .find((part) => part.type === 'decimal')?.value ?? '.';
  const formatted = parts.map((part) => part.value).join('');
  const sign = amount < 0n ? '-' : '';
  return `${sign}${formatted}${fractionDigits ? `${decimal}${fraction}` : ''}`;
}

export function toMinorUnits(value: string): string {
  const normalized = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) {
    throw new Error('Enter a valid amount.');
  }
  const [whole, fraction = ''] = normalized.split('.');
  return (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))).toString();
}

export function fromMinorUnits(
  value: string | bigint | number,
  fractionDigits = 2,
): string {
  const amount = BigInt(value);
  const divisor = 10n ** BigInt(fractionDigits);
  const whole = amount / divisor;
  const fraction = (amount % divisor).toString().padStart(fractionDigits, '0');
  return fractionDigits ? `${whole}.${fraction}` : whole.toString();
}

export function progressPercent(
  raised: string | bigint | number,
  target?: string | bigint | number | null,
): number {
  if (!target || BigInt(target) <= 0n) return 0;
  const scaled = (BigInt(raised) * 100n) / BigInt(target);
  return Number(scaled > 100n ? 100n : scaled);
}

/**
 * Parse a decimal major-unit string ("10,500.50") into BigInt minor units without floats.
 */
export function parseMajorToMinor(raw: string): bigint {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0n;
  const [wholePart = '0', fracPart = ''] = cleaned.split('.');
  const paddedFrac = (fracPart + '00').slice(0, 2);
  const whole = BigInt(wholePart || '0');
  const frac = BigInt(paddedFrac || '0');
  return whole * 100n + frac;
}

/**
 * Format BigInt (or base-10 string) minor units into grouped major parts for UI display.
 */
export function splitMinorParts(
  minorInput: bigint | string | number,
  options?: { showDecimals?: boolean },
): { whole: string; decimals: string; isNegative: boolean } {
  const minor = typeof minorInput === 'bigint' ? minorInput : BigInt(Math.trunc(Number(minorInput || 0)));
  const isNegative = minor < 0n;
  const abs = isNegative ? -minor : minor;
  const wholeNum = abs / 100n;
  const fracNum = abs % 100n;

  const whole = wholeNum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const shouldShowDecimals = options?.showDecimals ?? fracNum !== 0n;
  const decimals = shouldShowDecimals ? `.${fracNum.toString().padStart(2, '0')}` : '';

  return { whole, decimals, isNegative };
}

export function formatMoneyText(
  minorInput: bigint | string | number,
  currency: SupportedCurrency = 'NGN',
  options?: { showDecimals?: boolean },
): string {
  const { whole, decimals, isNegative } = splitMinorParts(minorInput, options);
  const symbol = CURRENCIES[currency].symbol;
  return `${isNegative ? '-' : ''}${symbol}${whole}${decimals}`;
}

/**
 * Integer basis-point fee calculation with half-up rounding, matching backend BigInt rules.
 */
export function calcBpsFee(amountMinor: bigint, bps: bigint, capMinor?: bigint): bigint {
  if (amountMinor <= 0n || bps <= 0n) return 0n;
  const raw = (amountMinor * bps + 5_000n) / 10_000n;
  return capMinor !== undefined && raw > capMinor ? capMinor : raw;
}

/**
 * Compute transparent fee preview matching RiveFlow §2.7 / S2 Fees calculator.
 * Placeholder Kora + Rive fee model: Kora local 1.5% (capped ₦2,000), Rive 1.5% (capped ₦2,000).
 */
export function calculateFeePreview(
  amountMinor: bigint,
  currency: SupportedCurrency,
  whoPays: 'CONTRIBUTOR' | 'ORGANISER',
): {
  flowAmountMinor: bigint;
  koraFeeMinor: bigint;
  riveFeeMinor: bigint;
  totalFeeMinor: bigint;
  contributorPaysMinor: bigint;
  organiserReceivesMinor: bigint;
} {
  const cap = currency === 'NGN' ? 200_000n : undefined;
  const koraFeeMinor = calcBpsFee(amountMinor, 150n, cap);
  const riveFeeMinor = calcBpsFee(amountMinor, 150n, cap);
  const totalFeeMinor = koraFeeMinor + riveFeeMinor;

  if (whoPays === 'CONTRIBUTOR') {
    return {
      flowAmountMinor: amountMinor,
      koraFeeMinor,
      riveFeeMinor,
      totalFeeMinor,
      contributorPaysMinor: amountMinor + totalFeeMinor,
      organiserReceivesMinor: amountMinor,
    };
  }

  const net = amountMinor > totalFeeMinor ? amountMinor - totalFeeMinor : 0n;
  return {
    flowAmountMinor: amountMinor,
    koraFeeMinor,
    riveFeeMinor,
    totalFeeMinor,
    contributorPaysMinor: amountMinor,
    organiserReceivesMinor: net,
  };
}
