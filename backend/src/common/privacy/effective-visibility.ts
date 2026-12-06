import { IdentityMode, LedgerVisibility } from '@prisma/client';

export interface FlowPrivacySettings {
  ledgerVisibility: LedgerVisibility;
  showMessages: boolean;
}

export interface ContributionPrivacyInput {
  displayName: string;
  contributorEmail: string | null;
  identityMode: IdentityMode;
  amountHidden: boolean;
  amountKobo: bigint;
  message: string | null;
}

export type VisibilityAudience = 'PUBLIC' | 'ORGANISER';

export interface VisibleContributionView {
  displayName: string;
  email: string | null;
  amountKobo: string | null;
  isAnonymous: boolean;
  amountHidden: boolean;
  message: string | null;
}

/**
 * Formats "Amina Omodara" -> "Amina O." for FIRST_NAME identity mode.
 */
export function formatFirstNameInitial(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Anonymous';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`;
}

/**
 * Enforces RiveFlow's "Most Private Choice Wins" rule (§5.1):
 * - An organiser can tighten public visibility (e.g. NAMES_ONLY / TOTALS_ONLY),
 *   but can never expose a contributor more than the contributor chose.
 * - Under ANON_TO_ALL, even the organiser sees "Anonymous" with no email,
 *   while still seeing the contribution amount needed for reconciliation.
 */
export function effectiveVisibility(
  flowSettings: FlowPrivacySettings,
  contribution: ContributionPrivacyInput,
  audience: VisibilityAudience,
): VisibleContributionView {
  const { ledgerVisibility, showMessages } = flowSettings;
  const { displayName, contributorEmail, identityMode, amountHidden, amountKobo, message } =
    contribution;

  if (audience === 'ORGANISER') {
    const hideIdentityFromOrganiser = identityMode === IdentityMode.ANON_TO_ALL;
    return {
      displayName: hideIdentityFromOrganiser ? 'Anonymous' : displayName,
      email: hideIdentityFromOrganiser ? null : contributorEmail,
      amountKobo: amountKobo.toString(),
      isAnonymous: hideIdentityFromOrganiser,
      amountHidden: false,
      message,
    };
  }

  // PUBLIC audience
  if (ledgerVisibility === LedgerVisibility.TOTALS_ONLY) {
    return {
      displayName: 'Anonymous',
      email: null,
      amountKobo: null,
      isAnonymous: true,
      amountHidden: true,
      message: null,
    };
  }

  let publicName = 'Anonymous';
  let isAnonymous = true;

  const flowAllowsNames =
    ledgerVisibility === LedgerVisibility.FULL ||
    ledgerVisibility === LedgerVisibility.NAMES_ONLY;

  if (flowAllowsNames) {
    if (identityMode === IdentityMode.PUBLIC_NAME) {
      publicName = displayName;
      isAnonymous = false;
    } else if (identityMode === IdentityMode.FIRST_NAME) {
      publicName = formatFirstNameInitial(displayName);
      isAnonymous = false;
    }
  }

  const flowAllowsAmounts =
    ledgerVisibility === LedgerVisibility.FULL ||
    ledgerVisibility === LedgerVisibility.AMOUNTS_ONLY;
  const hideAmount = amountHidden || !flowAllowsAmounts;

  return {
    displayName: publicName,
    email: null,
    amountKobo: hideAmount ? null : amountKobo.toString(),
    isAnonymous,
    amountHidden: hideAmount,
    message: showMessages ? message : null,
  };
}
