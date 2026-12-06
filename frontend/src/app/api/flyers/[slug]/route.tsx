import { readFile } from 'fs/promises';
import { ImageResponse } from 'next/og';
import { join } from 'path';
import QRCode from 'qrcode';
import { API_BASE_URL } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';

type PublicFlowDto = components['schemas']['PublicFlowDto'];

const THEME_FILES: Record<string, string> = {
  warm: 'i14-flyer-warm.png',
  deep: 'i15-flyer-deep.png',
  bright: 'i16-flyer-bright.png',
};

async function loadImageUri(fileName: string): Promise<string | null> {
  try {
    const buf = await readFile(join(process.cwd(), 'public', 'images', fileName));
    return `data:image/png;base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const sizeParam = searchParams.get('size') === 'square' ? 'square' : 'story';
  const themeKey = searchParams.get('theme') ?? 'warm';
  const shouldDownload = searchParams.get('download') === '1';

  const width = 1080;
  const height = sizeParam === 'square' ? 1080 : 1920;

  let flow: PublicFlowDto | null = null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/public/flows/${encodeURIComponent(slug)}`,
      { cache: 'no-store' },
    );
    if (res.ok) flow = (await res.json()) as PublicFlowDto;
  } catch {
    flow = null;
  }

  const backdropUri = await loadImageUri(THEME_FILES[themeKey] ?? THEME_FILES.warm);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
  const qrTarget = `${appUrl}/f/${encodeURIComponent(slug)}?s=flyer`;
  const qrDataUri = await QRCode.toDataURL(qrTarget, {
    errorCorrectionLevel: 'H',
    width: 340,
    margin: 2,
    color: { dark: '#0B1A1F', light: '#FFFFFF' },
  });

  const isDarkTheme = themeKey === 'deep';
  const textColor = isDarkTheme ? '#F2F6F7' : '#0B1A1F';
  const mutedColor = isDarkTheme ? '#A9BDC3' : '#3E5963';
  const cardBg = isDarkTheme ? 'rgba(14, 34, 40, 0.90)' : 'rgba(255, 255, 255, 0.94)';

  const currency = ((flow?.currency ?? 'NGN') as SupportedCurrency) || 'NGN';
  const goalText =
    flow?.targetKobo && BigInt(flow.targetKobo) > 0n
      ? `Target: ${formatMoneyText(flow.targetKobo, currency)}`
      : `Accepting ${flow?.acceptedPaymentCurrencies?.join(', ') ?? currency}`;

  const image = new ImageResponse(
    (
      <div
        style={{
          width: `${width}px`,
          height: `${height}px`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: sizeParam === 'square' ? '64px' : '96px 72px',
          backgroundColor: isDarkTheme ? '#071317' : '#F8F6F1',
          color: textColor,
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
              width: `${width}px`,
              height: `${height}px`,
              objectFit: 'cover',
              opacity: isDarkTheme ? 0.5 : 0.72,
            }}
          />
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
          <span style={{ fontSize: '36px', fontWeight: 800, color: isDarkTheme ? '#4CC3C8' : '#0B5D63' }}>
            RiveFlow
          </span>
          <span
            style={{
              padding: '12px 24px',
              borderRadius: '999px',
              backgroundColor: cardBg,
              fontSize: '22px',
              fontWeight: 700,
              color: isDarkTheme ? '#4CC3C8' : '#0B5D63',
            }}
          >
            {flow?.category?.replace('_', ' ') ?? 'SHARED FLOW'}
          </span>
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '24px',
            backgroundColor: cardBg,
            borderRadius: '36px',
            padding: '48px',
            position: 'relative',
          }}
        >
          <div style={{ fontSize: sizeParam === 'square' ? '52px' : '64px', fontWeight: 800, lineHeight: 1.12 }}>
            {flow?.title ?? slug}
          </div>
          <div style={{ fontSize: '28px', fontWeight: 600, color: mutedColor }}>{goalText}</div>
          {flow?.payee && (
            <div style={{ fontSize: '24px', fontWeight: 700, color: '#178A5B' }}>
              Verified Payee: {flow.payee.resolvedName} ({flow.payee.accountMasked})
            </div>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: cardBg,
            borderRadius: '32px',
            padding: '32px 40px',
            position: 'relative',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '580px' }}>
            <span style={{ fontSize: '28px', fontWeight: 700 }}>Scan to pay & verify</span>
            <span style={{ fontSize: '22px', color: mutedColor }}>
              Zero signup needed · Instant QR receipt · Ledger updated live
            </span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrDataUri}
            alt="QR"
            style={{ width: '190px', height: '190px', borderRadius: '18px' }}
          />
        </div>
      </div>
    ),
    { width, height },
  );

  if (shouldDownload) {
    image.headers.set(
      'Content-Disposition',
      `attachment; filename="riveflow-${slug}-${sizeParam}-${themeKey}.png"`,
    );
  }
  return image;
}
