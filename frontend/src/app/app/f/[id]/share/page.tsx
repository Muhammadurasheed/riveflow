'use client';

import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  Maximize2,
  MessageCircle,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { AppLayout } from '@/components/layouts/app-layout';
import { CopyField } from '@/components/riveflow/copy-field';
import { QRBlock } from '@/components/riveflow/qr-block';
import { ShareButton } from '@/components/riveflow/share-button';
import { Button } from '@/components/ui/button';
import { ErrorBoundaryView } from '@/components/ui/error-boundary-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { FlowCardSkeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, unwrapApi } from '@/lib/api/client';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';
import {
  downloadFlowPosterPdf,
  downloadMemberCardsPdf,
} from '@/lib/pdf-generators';

export default function ShareHubPage() {
  const params = useParams<{ id: string }>();
  const flowId = params.id;
  const router = useRouter();
  const { showToast } = useToast();
  const { firebaseUser, idToken, loading: authLoading } = useAuth();

  const [tone, setTone] = useState<'warm' | 'direct' | 'formal'>('warm');
  const [flyerSize, setFlyerSize] = useState<'story' | 'square'>('story');
  const [flyerTheme, setFlyerTheme] = useState<'warm' | 'deep' | 'bright'>('warm');
  const [showQrFullscreen, setShowQrFullscreen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState<'poster' | 'cards' | null>(null);

  useEffect(() => {
    if (!authLoading && !firebaseUser) {
      router.replace(`/auth?returnTo=/app/f/${encodeURIComponent(flowId)}/share`);
    }
  }, [authLoading, firebaseUser, router, flowId]);

  // Screen Wake Lock API while Full-Screen Show-QR mode is open
  useEffect(() => {
    if (!showQrFullscreen || typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      return;
    }
    let sentinel: WakeLockSentinel | null = null;
    navigator.wakeLock
      .request('screen')
      .then((lock) => {
        sentinel = lock;
      })
      .catch(() => undefined);

    return () => {
      void sentinel?.release().catch(() => undefined);
    };
  }, [showQrFullscreen]);

  const shareKitQuery = useQuery({
    queryKey: ['share-kit', flowId, idToken],
    enabled: Boolean(idToken && flowId),
    queryFn: async () => {
      if (!idToken) throw new Error('Not signed in');
      const res = await createAuthedClient(idToken).GET('/flows/{id}/share-kit', {
        params: { path: { id: flowId } },
      });
      return unwrapApi(res);
    },
  });

  if (authLoading || shareKitQuery.isLoading || !idToken) {
    return (
      <AppLayout>
        <FlowCardSkeleton />
      </AppLayout>
    );
  }

  if (shareKitQuery.error || !shareKitQuery.data) {
    return (
      <AppLayout>
        <ErrorBoundaryView onRetry={() => void shareKitQuery.refetch()} />
      </AppLayout>
    );
  }

  const kit = shareKitQuery.data;
  const currency = (kit.currency as SupportedCurrency) || 'NGN';
  const selectedCaption =
    kit.captions.find((c) => c.tone === tone) ?? kit.captions[0];
  const flyerPreviewUrl = `/api/flyers/${encodeURIComponent(kit.slug)}?size=${flyerSize}&theme=${flyerTheme}`;
  const flyerDownloadUrl = `${flyerPreviewUrl}&download=1`;

  const payeeLine = kit.payeeName
    ? `Verified Payee: ${kit.payeeName} (${kit.payeeMasked ?? ''})`
    : 'Tracked on verified RiveFlow ledger';

  const handlePosterPdf = async () => {
    setDownloadingPdf('poster');
    try {
      await downloadFlowPosterPdf({
        title: kit.title,
        slug: kit.slug,
        goalLine: kit.targetKobo
          ? `Goal: ${formatMoneyText(kit.targetKobo, currency)}`
          : `Collected so far: ${formatMoneyText(kit.raisedKobo, currency)}`,
        payeeLine,
        shareUrl: kit.qrLink,
      });
      showToast('A4 Event Poster PDF saved');
    } catch {
      showToast('Could not generate poster PDF');
    } finally {
      setDownloadingPdf(null);
    }
  };

  const handleMemberCardsPdf = async () => {
    setDownloadingPdf('cards');
    try {
      await downloadMemberCardsPdf({
        flowTitle: kit.title,
        slug: kit.slug,
        shareUrl: kit.qrLink,
        currency,
        cards: kit.memberCards.map((m) => ({
          name: m.name,
          shareLabel: m.shareKobo ? formatMoneyText(m.shareKobo, currency) : 'Open share',
          paidLabel: formatMoneyText(m.paidKobo, currency),
          status: m.status,
        })),
      });
      showToast('Printable member cards PDF saved');
    } catch {
      showToast('Could not generate member cards PDF');
    } finally {
      setDownloadingPdf(null);
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href={`/app/f/${kit.flowId}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-600 hover:text-ink-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Dashboard
            </Link>
            <h1 className="mt-1 font-display text-2xl font-semibold text-ink-950 sm:text-3xl">
              Share Hub · {kit.title}
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setShowQrFullscreen(true)}
            >
              <Maximize2 className="h-4 w-4" />
              Show-QR Fullscreen
            </Button>
            <ShareButton
              url={kit.publicUrl}
              title={kit.title}
              text={selectedCaption?.text ?? kit.title}
              label="Share Native"
            />
          </div>
        </div>

        {/* Row 1: QR Block + Channel Links */}
        <div className="grid gap-6 md:grid-cols-[260px_1fr]">
          <div className="flex flex-col items-center justify-center rounded-[24px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
            <QRBlock
              value={kit.qrLink}
              size={180}
              fileName={`riveflow-qr-${kit.slug}`}
              label="Event QR code"
            />
          </div>

          <div className="space-y-3 rounded-[24px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
            <h2 className="text-sm font-semibold text-ink-950">
              Channel-Tracked Links (`?s=` Attribution)
            </h2>
            <CopyField label="WhatsApp / Chat (?s=wa)" value={kit.whatsappLink} />
            <CopyField label="Printed QR / Event (?s=qr)" value={kit.qrLink} />
            <CopyField label="Social Flyer (?s=flyer)" value={kit.flyerLink} />
          </div>
        </div>

        {/* Row 2: 3-Tone WhatsApp Captions */}
        <section className="space-y-4 rounded-[24px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-ink-950">
              3-Tone WhatsApp Captions
            </h2>
            <SegmentedControl
              ariaLabel="Caption tone"
              value={tone}
              onChange={setTone}
              options={[
                { value: 'warm', label: 'Warm' },
                { value: 'direct', label: 'Direct' },
                { value: 'formal', label: 'Official' },
              ]}
            />
          </div>

          {selectedCaption && (
            <div className="space-y-3 rounded-2xl border border-line bg-surface-2 p-4">
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-ink-950">
                {selectedCaption.text}
              </pre>
              <div className="flex flex-wrap gap-2">
                <a
                  href={selectedCaption.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#178A5B] px-5 text-xs font-semibold text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                  Send on WhatsApp
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    await navigator.clipboard.writeText(selectedCaption.text);
                    showToast('Caption copied');
                  }}
                >
                  Copy message
                </Button>
              </div>
            </div>
          )}
        </section>

        {/* Row 3: Dynamic Flyers (next/og) + Lightweight Print PDFs (pdf-lib) */}
        <section className="space-y-5 rounded-[24px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-ink-950">
                Social Flyers &amp; Printable PDFs
              </h2>
              <p className="text-xs text-ink-600">
                Generated automatically from verified Flow details. Contributor names never appear.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={downloadingPdf === 'poster'}
                onClick={() => void handlePosterPdf()}
              >
                <FileText className="h-4 w-4" />
                A4 Event Poster PDF
              </Button>
              {kit.memberCards.length > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={downloadingPdf === 'cards'}
                  onClick={() => void handleMemberCardsPdf()}
                >
                  <Users className="h-4 w-4" />
                  Member Cards PDF ({kit.memberCards.length})
                </Button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <SegmentedControl
              ariaLabel="Flyer aspect"
              value={flyerSize}
              onChange={setFlyerSize}
              options={[
                { value: 'story', label: 'Story (1080×1920)' },
                { value: 'square', label: 'Square (1080×1080)' },
              ]}
            />
            <SegmentedControl
              ariaLabel="Flyer palette"
              value={flyerTheme}
              onChange={setFlyerTheme}
              options={[
                { value: 'warm', label: 'Warm Paper' },
                { value: 'deep', label: 'Deep Teal' },
                { value: 'bright', label: 'Mist Teal' },
              ]}
            />
          </div>

          <div className="flex flex-col items-start gap-5 sm:flex-row">
            <div className="overflow-hidden rounded-2xl border border-line bg-surface-2 shadow-[var(--shadow-1)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={flyerPreviewUrl}
                alt="Social flyer preview"
                className={
                  flyerSize === 'story'
                    ? 'h-[360px] w-[202px] object-cover'
                    : 'h-[280px] w-[280px] object-cover'
                }
              />
            </div>

            <div className="space-y-3 text-sm text-ink-600">
              <p>
                Download crisp high-resolution PNG flyers tailored for WhatsApp Status,
                Instagram Stories, or X feeds.
              </p>
              <a
                href={flyerDownloadUrl}
                download={`riveflow-${kit.slug}-${flyerSize}-${flyerTheme}.png`}
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-river-700 px-5 text-sm font-semibold text-white dark:text-[#071317]"
              >
                <Download className="h-4 w-4" />
                Download {flyerSize === 'story' ? 'Story' : 'Square'} Flyer PNG
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Fullscreen Show-QR Mode with Screen Wake Lock */}
      {showQrFullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full screen QR code"
          className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-paper p-6 text-center"
        >
          <div className="flex w-full max-w-md items-center justify-between">
            <span className="text-xs font-semibold tracking-wider text-river-700 uppercase">
              Screen kept awake · Scan to contribute
            </span>
            <button
              type="button"
              aria-label="Exit Show QR mode"
              onClick={() => setShowQrFullscreen(false)}
              className="flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface text-ink-950 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-5">
            <h2 className="font-display text-3xl font-semibold text-ink-950">
              {kit.title}
            </h2>
            <QRBlock
              value={kit.qrLink}
              size={250}
              showDownloads={false}
              className="mx-auto"
            />
            <p className="text-sm font-medium text-ink-600">{payeeLine}</p>
          </div>

          <p className="text-xs text-ink-400">
            Powered by RiveFlow &amp; Kora · Instant QR Receipt
          </p>
        </div>
      )}
    </AppLayout>
  );
}
