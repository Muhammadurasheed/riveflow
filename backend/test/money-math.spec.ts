import { FeePayer, MemberStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  calcBpsFee,
  calculateContributionFees,
  computeMemberStatus,
  convertMinorByRate,
  isDccPairSupported,
  majorToMinorBigInt,
  minorToMajorNumber,
  minorToMajorString,
} from '../src/common/money/money.math';

describe('money.math (BigInt minor-unit & Kora wire conversion)', () => {
  it('computes integer basis-point fees with half-up rounding and NGN caps', () => {
    expect(calcBpsFee(0n, 150n)).toBe(0n);
    expect(calcBpsFee(100_000n, 150n)).toBe(1_500n); // ₦1,000 * 1.5% = ₦15
    expect(calcBpsFee(333n, 150n)).toBe(5n); // (333*150 + 5000)/10000 = 5.495 -> 5
    expect(calcBpsFee(334n, 150n)).toBe(5n); // 5.01 -> 5
    expect(calcBpsFee(50_000_000n, 150n, 200_000n)).toBe(200_000n); // NGN ₦2,000 cap enforced
  });

  it('calculates fee breakdowns identically for CONTRIBUTOR vs ORGANISER feePayer', () => {
    const contribPays = calculateContributionFees({
      amountMinor: 1_000_000n, // ₦10,000
      currency: 'NGN',
      feePayer: FeePayer.CONTRIBUTOR,
      riveFeeBps: 150n,
    });
    expect(contribPays.koraFeeMinor).toBe(15_000n);
    expect(contribPays.riveFeeMinor).toBe(15_000n);
    expect(contribPays.contributorPaysMinor).toBe(1_030_000n);
    expect(contribPays.organiserReceivesMinor).toBe(1_000_000n);

    const orgPays = calculateContributionFees({
      amountMinor: 1_000_000n,
      currency: 'NGN',
      feePayer: FeePayer.ORGANISER,
      riveFeeBps: 150n,
    });
    expect(orgPays.contributorPaysMinor).toBe(1_000_000n);
    expect(orgPays.organiserReceivesMinor).toBe(970_000n);
  });

  it('converts between BigInt minor units and Kora major wire numbers without float drift', () => {
    expect(minorToMajorString(100_000n)).toBe('1000');
    expect(minorToMajorString(100_050n)).toBe('1000.5');
    expect(minorToMajorNumber(100_050n)).toBe(1000.5);

    expect(majorToMinorBigInt(1000)).toBe(100_000n);
    expect(majorToMinorBigInt(150.99)).toBe(15_099n);
    expect(majorToMinorBigInt('1473.12')).toBe(147_312n);
    expect(majorToMinorBigInt('29.99')).toBe(2_999n); // avoids JS 29.99 * 100 = 2998.9999...
    expect(majorToMinorBigInt('10,500.50')).toBe(1_050_050n);
    expect(majorToMinorBigInt('10.005')).toBe(1_001n); // half-up
  });

  it('converts FX minor amounts via scaled BigInt arithmetic', () => {
    // $10.00 (1000 cents) * 1580 NGN/USD = 1,580,000 kobo (₦15,800)
    expect(convertMinorByRate(1_000n, '1580', 'MULTIPLY')).toBe(1_580_000n);
    // 1,580,000 kobo / 1580 = 1000 cents ($10.00)
    expect(convertMinorByRate(1_580_000n, '1580', 'DIVIDE')).toBe(1_000n);
  });

  it('enforces KORA_NOTES §3 conversion pair matrix (rejects NGN<->XAF/XOF/USDT)', () => {
    expect(isDccPairSupported('USD', 'NGN')).toBe(true);
    expect(isDccPairSupported('GHS', 'NGN')).toBe(true);
    expect(isDccPairSupported('KES', 'NGN')).toBe(true);
    expect(isDccPairSupported('XAF', 'USD')).toBe(true);
    expect(isDccPairSupported('NGN', 'XAF')).toBe(false);
    expect(isDccPairSupported('NGN', 'XOF')).toBe(false);
    expect(isDccPairSupported('NGN', 'USDT')).toBe(false);
  });

  it('computes Split MemberStatus transitions cleanly', () => {
    expect(computeMemberStatus(0n, 500_000n, MemberStatus.OWING)).toBe(MemberStatus.OWING);
    expect(computeMemberStatus(0n, 500_000n, MemberStatus.EXCUSED)).toBe(MemberStatus.EXCUSED);
    expect(computeMemberStatus(200_000n, 500_000n, MemberStatus.OWING)).toBe(MemberStatus.PARTIAL);
    expect(computeMemberStatus(500_000n, 500_000n, MemberStatus.PARTIAL)).toBe(MemberStatus.CLEARED);
    expect(computeMemberStatus(750_000n, 500_000n, MemberStatus.CLEARED)).toBe(MemberStatus.OVERPAID);
  });
});
