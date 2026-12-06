import { describe, expect, it } from 'vitest';
import {
  decryptAccountNumber,
  encryptAccountNumber,
  hashMemberToken,
  maskAccountNumber,
} from '../src/common/crypto/account-cipher';
import { generateFlowSlug } from '../src/modules/flows/flows.slug';
import { parseRosterLines } from '../src/modules/members/members.parser';

describe('Flow slug & crypto utilities', () => {
  it('generates kebab prefix + 8-char unguessable suffix slugs', () => {
    const slugA = generateFlowSlug('School Fees — SS3 Term 1!');
    const slugB = generateFlowSlug('School Fees — SS3 Term 1!');
    expect(slugA).toMatch(/^school-fees-ss3-term-1-[a-z2-9]{8}$/);
    expect(slugA).not.toBe(slugB);
    expect(generateFlowSlug('   ')).toMatch(/^flow-[a-z2-9]{8}$/);
  });

  it('encrypts, decrypts, and masks bank account numbers via AES-256-GCM', () => {
    const secret = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    const ciphertext = encryptAccountNumber('0123456789', secret);
    expect(ciphertext).not.toContain('0123456789');
    expect(decryptAccountNumber(ciphertext, secret)).toBe('0123456789');
    expect(maskAccountNumber('0123456789')).toBe('••••6789');
  });

  it('hashes member access tokens deterministically without storing raw tokens', () => {
    const h1 = hashMemberToken('secret-token-1');
    const h2 = hashMemberToken('secret-token-1');
    expect(h1).toHaveLength(64);
    expect(h1).toBe(h2);
    expect(h1).not.toBe('secret-token-1');
  });
});

describe('parseRosterLines', () => {
  it('parses mixed free-text and CSV rows accurately into minor units', () => {
    const input = [
      'name,contact,amount',
      'Ade 08012345678 5000',
      'Amina O.,amina@example.com,15000.50',
      'Chinedu +2348099988877 25000',
    ].join('\n');

    const res = parseRosterLines(input, { requireShare: true });
    expect(res.errors).toHaveLength(0);
    expect(res.validRows).toEqual([
      { row: 2, name: 'Ade', contact: '08012345678', shareKobo: '500000' },
      { row: 3, name: 'Amina O.', contact: 'amina@example.com', shareKobo: '1500050' },
      { row: 4, name: 'Chinedu', contact: '+2348099988877', shareKobo: '2500000' },
    ]);
  });

  it('flags duplicate contacts, invalid amounts, and missing Split shares without crashing', () => {
    const input = [
      'Ade 08012345678 5000',
      'Ade Duplicate 08012345678 5000',
      'Bola 08022223333 0',
      'Tunde 08033334444',
      'Existing Member existing@example.com 2000',
    ].join('\n');

    const res = parseRosterLines(input, {
      requireShare: true,
      existingContacts: new Set(['existing@example.com']),
    });

    expect(res.validRows).toHaveLength(1);
    expect(res.errors).toHaveLength(4);
    expect(res.errors.map((e) => e.field)).toEqual(['contact', 'amount', 'amount', 'contact']);
  });
});
