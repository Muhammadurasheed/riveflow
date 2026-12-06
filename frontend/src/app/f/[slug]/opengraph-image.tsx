import { readFile } from 'fs/promises';
import { ImageResponse } from 'next/og';
import { join } from 'path';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';

type PublicFlowDto = components['schemas']['PublicFlowDto'];

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

async function loadBackdropDataUri(): Promise<string | null> {
  try {
    const buf = await readFile(
      join(process.cwd(), 'public', 'images', 'i13-og-backdrop.png'),
    );
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export default async function FlowOpenGraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let flow: PublicFlowDto | null = null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/flows/${encodeURIComponent(slug)}`,
      { cache: 'no-store' },
    );
    if (res.ok) {
      flow = (await res.json()) as PublicFlowDto;
    }
  } catch {
    flow = null;
  }

  const backdropUri = await loadBackdropDataUri();

  const currency = ((flow?.currency ?? 'NGN') as SupportedCurrency) || 'NGN';
  const raisedText = flow
    ? formatMoneyText(flow.raisedKobo || '0', currency)
    : '₦0';
  const targetText =
    flow?.targetKobo && BigInt(flow.targetKobo) > 0n
      ? formatMoneyText(flow.targetKobo, currency)
      : null;

  const pct =
    flow?.targetKobo && BigInt(flow.targetKobo) > 0n
      ? Math.min(
          100,
          Number((BigInt(flow.raisedKobo || '0') * 100n) / BigInt(flow.targetKobo)),
        )
      : 45;

  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '56px 64px',
          backgroundColor: '#071317',
          color: '#F2F6F7',
          position: 'relative',
          fontFamily: 'sans-serif',
        }}
      >
        {backdropUri && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={backdropUri}
            alt=""
            style={{
              position: 'absolute',
              inset: 0,
              width: '1200px',
              height: '630px',
              objectFit: 'cover',
              opacity: 0.35,
            }}
          />
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            position: 'relative',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontSize: '28px',
              fontWeight: 700,
              color: '#4CC3C8',
            }}
          >
            <span>RiveFlow</span>
          </div>

          <div
            style={{
              display: 'flex',
              padding: '10px 22px',
              borderRadius: '999px',
              backgroundColor: 'rgba(20, 145, 155, 0.25)',
              border: '1px solid rgba(76, 195, 200, 0.45)',
              fontSize: '20px',
              fontWeight: 600,
              color: '#D7F3F2',
            }}
          >
            {flow?.category?.replace('_', ' ') ?? 'SHARED POT'}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', position: 'relative' }}>
          <div
            style={{
              fontSize: '56px',
              fontWeight: 700,
              lineHeight: 1.12,
              letterSpacing: '-0.02em',
              maxWidth: '920px',
            }}
          >
            {flow?.title ?? 'Shared Flow on RiveFlow'}
          </div>
          <div style={{ fontSize: '24px', color: '#A9BDC3', display: 'flex', gap: '24px' }}>
            <span>Organised by {flow?.owner.displayName ?? 'RiveFlow Organiser'}</span>
            {flow?.payee && (
              <span style={{ color: '#4CC3C8' }}>
                Verified payee: {flow.payee.resolvedName}
              </span>
            )}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: 'rgba(14, 34, 40, 0.92)',
            borderRadius: '24px',
            padding: '28px 36px',
            border: '1px solid rgba(76, 195, 200, 0.3)',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <span style={{ fontSize: '20px', color: '#A9BDC3' }}>Verified on ledger</span>
            <span style={{ fontSize: '44px', fontWeight: 700, color: '#FFFFFF' }}>
              {raisedText}
              {targetText ? ` of ${targetText}` : ''}
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '108px',
              height: '108px',
              borderRadius: '999px',
              border: '6px solid #4CC3C8',
              fontSize: '28px',
              fontWeight: 700,
              color: '#4CC3C8',
            }}
          >
            {pct}%
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
}
