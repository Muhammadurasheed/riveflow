import { IdentityMode, LedgerVisibility } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  effectiveVisibility,
  formatFirstNameInitial,
} from '../src/common/privacy/effective-visibility';

const sampleContribution = {
  displayName: 'Amina Omodara',
  contributorEmail: 'amina@example.com',
  amountKobo: 2_500_000n,
  message: 'Wishing you the best!',
};

describe('effectiveVisibility ("Most Private Choice Wins")', () => {
  it('formats first name + initial cleanly', () => {
    expect(formatFirstNameInitial('Amina Omodara')).toBe('Amina O.');
    expect(formatFirstNameInitial('Chinedu')).toBe('Chinedu');
    expect(formatFirstNameInitial('   ')).toBe('Anonymous');
  });

  it('never leaks contributor email to PUBLIC audience under any Flow setting', () => {
    for (const ledgerVisibility of Object.values(LedgerVisibility)) {
      for (const identityMode of Object.values(IdentityMode)) {
        const res = effectiveVisibility(
          { ledgerVisibility, showMessages: true },
          { ...sampleContribution, identityMode, amountHidden: false },
          'PUBLIC',
        );
        expect(res.email).toBeNull();
      }
    }
  });

  it('respects FULL Flow visibility across all 4 contributor identity modes', () => {
    const settings = { ledgerVisibility: LedgerVisibility.FULL, showMessages: true };

    expect(
      effectiveVisibility(
        settings,
        { ...sampleContribution, identityMode: IdentityMode.PUBLIC_NAME, amountHidden: false },
        'PUBLIC',
      ),
    ).toMatchObject({
      displayName: 'Amina Omodara',
      amountKobo: '2500000',
      isAnonymous: false,
      amountHidden: false,
      message: 'Wishing you the best!',
    });

    expect(
      effectiveVisibility(
        settings,
        { ...sampleContribution, identityMode: IdentityMode.FIRST_NAME, amountHidden: false },
        'PUBLIC',
      ),
    ).toMatchObject({ displayName: 'Amina O.', isAnonymous: false });

    expect(
      effectiveVisibility(
        settings,
        { ...sampleContribution, identityMode: IdentityMode.ANON_TO_PUBLIC, amountHidden: false },
        'PUBLIC',
      ),
    ).toMatchObject({ displayName: 'Anonymous', isAnonymous: true });

    expect(
      effectiveVisibility(
        settings,
        { ...sampleContribution, identityMode: IdentityMode.ANON_TO_ALL, amountHidden: true },
        'PUBLIC',
      ),
    ).toMatchObject({
      displayName: 'Anonymous',
      amountKobo: null,
      isAnonymous: true,
      amountHidden: true,
    });
  });

  it('organiser tightening overrides PUBLIC_NAME contributor choice', () => {
    const namesOnly = effectiveVisibility(
      { ledgerVisibility: LedgerVisibility.NAMES_ONLY, showMessages: false },
      { ...sampleContribution, identityMode: IdentityMode.PUBLIC_NAME, amountHidden: false },
      'PUBLIC',
    );
    expect(namesOnly).toMatchObject({
      displayName: 'Amina Omodara',
      amountKobo: null,
      amountHidden: true,
      message: null,
    });

    const amountsOnly = effectiveVisibility(
      { ledgerVisibility: LedgerVisibility.AMOUNTS_ONLY, showMessages: true },
      { ...sampleContribution, identityMode: IdentityMode.PUBLIC_NAME, amountHidden: false },
      'PUBLIC',
    );
    expect(amountsOnly).toMatchObject({
      displayName: 'Anonymous',
      isAnonymous: true,
      amountKobo: '2500000',
    });

    const totalsOnly = effectiveVisibility(
      { ledgerVisibility: LedgerVisibility.TOTALS_ONLY, showMessages: true },
      { ...sampleContribution, identityMode: IdentityMode.PUBLIC_NAME, amountHidden: false },
      'PUBLIC',
    );
    expect(totalsOnly).toMatchObject({
      displayName: 'Anonymous',
      amountKobo: null,
      isAnonymous: true,
      amountHidden: true,
      message: null,
    });
  });

  it('hides identity and email from ORGANISER when contributor chose ANON_TO_ALL, while keeping amount for reconciliation', () => {
    const settings = { ledgerVisibility: LedgerVisibility.FULL, showMessages: true };

    const anonToPublicForOrganiser = effectiveVisibility(
      settings,
      { ...sampleContribution, identityMode: IdentityMode.ANON_TO_PUBLIC, amountHidden: true },
      'ORGANISER',
    );
    expect(anonToPublicForOrganiser).toMatchObject({
      displayName: 'Amina Omodara',
      email: 'amina@example.com',
      amountKobo: '2500000',
      isAnonymous: false,
    });

    const anonToAllForOrganiser = effectiveVisibility(
      settings,
      { ...sampleContribution, identityMode: IdentityMode.ANON_TO_ALL, amountHidden: true },
      'ORGANISER',
    );
    expect(anonToAllForOrganiser).toMatchObject({
      displayName: 'Anonymous',
      email: null,
      amountKobo: '2500000',
      isAnonymous: true,
    });
  });
});
