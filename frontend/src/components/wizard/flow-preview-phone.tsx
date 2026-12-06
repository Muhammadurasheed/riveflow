'use client';

import { ShieldCheck } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { ContributorRow } from '@/components/riveflow/contributor-row';
import { FlowVessel } from '@/components/riveflow/flow-vessel';
import { PayeeCard } from '@/components/riveflow/payee-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { StatusPill } from '@/components/ui/status-pill';
import type { components } from '@/lib/api/schema';
import { RIVEFLOW_IMAGES, type RiveFlowImageKey } from '@/lib/images';
import type { SupportedCurrency } from '@/lib/money';

type FlowDto = components['schemas']['FlowResponseDto'];
type PayeeDto = components['schemas']['PayeeResponseDto'];

const CATEGORY_COVER_KEY: Record<string, RiveFlowImageKey> = {
  SCHOOL: 'i5CoverSchool',
  MEDICAL: 'i6CoverMedical',
  RENT_BILLS: 'i7CoverRent',
  EVENT: 'i8CoverEvent',
  COMMUNITY: 'i9CoverCommunity',
  FAMILY: 'i10CoverFamily',
  GROUP_PURCHASE: 'i11CoverGroupPurchase',
  EMERGENCY: 'i12CoverOther',
  OTHER: 'i12CoverOther',
};

interface FlowPreviewPhoneProps {
  flow: FlowDto;
  payee: PayeeDto | null;
  organiserName: string;
  memberCount: number;
}

export function FlowPreviewPhone({
  flow,
  payee,
  organiserName,
  memberCount,
}: FlowPreviewPhoneProps) {
  const [viewAs, setViewAs] = useState<'CONTRIBUTOR' | 'ORGANISER'>('CONTRIBUTOR');

  const cover = RIVEFLOW_IMAGES[CATEGORY_COVER_KEY[flow.category] ?? 'i12CoverOther'];
  const currency = (flow.currency as SupportedCurrency) || 'NGN';
  const isTotalsOnly = viewAs === 'CONTRIBUTOR' && flow.ledgerVisibility === 'TOTALS_ONLY';
  const hideAmountsPublic = viewAs === 'CONTRIBUTOR' && flow.ledgerVisibility === 'NAMES_ONLY';
  const hideNamesPublic = viewAs === 'CONTRIBUTOR' && flow.ledgerVisibility === 'AMOUNTS_ONLY';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink-600">Live preview</p>
        <SegmentedControl
          ariaLabel="Preview perspective"
          value={viewAs}
          onChange={setViewAs}
          options={[
            { value: 'CONTRIBUTOR', label: 'As contributor' },
            { value: 'ORGANISER', label: 'As organiser' },
          ]}
        />
      </div>

      <div className="mx-auto max-w-[380px] overflow-hidden rounded-[34px] border-[6px] border-ink-950/90 bg-paper shadow-[var(--shadow-3)]">
        <div className="mx-auto mt-2 h-1.5 w-20 rounded-full bg-ink-950/15" />
        <div className="max-h-[580px] space-y-5 overflow-y-auto p-4">
          <div className="relative overflow-hidden rounded-[22px]">
            <Image
              src={cover.src}
              alt={cover.alt}
              width={cover.width}
              height={cover.height}
              className="aspect-video w-full object-cover"
              sizes="360px"
            />
            <span className="absolute top-3 left-3 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-semibold text-ink-950 backdrop-blur-sm">
              {flow.category.replace('_', ' ')}
            </span>
          </div>

          <div>
            <h2 className="font-display text-2xl font-semibold text-ink-950">
              {flow.title || 'Untitled Flow'}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-600">
              <span>Organised by {organiserName}</span>
              <ShieldCheck className="h-3.5 w-3.5 text-river-700" />
            </p>
          </div>

          <FlowVessel
            raisedMinor={0n}
            targetMinor={flow.targetKobo ?? null}
            currency={currency}
            labelSuffix={
              flow.type === 'SPLIT'
                ? `${memberCount} members on roster`
                : `Accepts ${flow.acceptedPaymentCurrencies.join(', ')}`
            }
          />

          {payee ? (
            <PayeeCard
              resolvedName={payee.resolvedName}
              bankName={payee.bankName ?? payee.bankCode}
              accountMasked={payee.accountMasked}
            />
          ) : (
            <div className="rounded-2xl border border-sun/40 bg-sun/10 p-3 text-xs text-ink-950">
              <StatusPill tone="warning" label="Payee pending" />
              <p className="mt-1.5 text-ink-600">
                Payouts remain locked until you resolve a verified bank account.
              </p>
            </div>
          )}

          <p className="text-sm leading-relaxed text-ink-600">
            {flow.story || 'Your story appears here.'}
          </p>

          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-xs font-semibold text-ink-600 uppercase">
              Sample contributor visibility ({viewAs.toLowerCase()})
            </p>
            {isTotalsOnly ? (
              <p className="rounded-xl bg-surface-2 p-3 text-xs text-ink-600">
                Contributors’ names and individual amounts are private. Only totals appear.
              </p>
            ) : (
              <ContributorRow
                displayName={hideNamesPublic ? 'Anonymous' : 'Amina Omodara'}
                anonymous={hideNamesPublic}
                amountMinor={hideAmountsPublic ? null : 2_000_000n}
                currency={currency}
                timeAgo="Just now"
                message={flow.showMessages ? 'Happy to chip in!' : null}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
