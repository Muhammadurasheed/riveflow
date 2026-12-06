'use client';

import type { components } from './api/schema';

type PublicInitConfig = components['schemas']['KoraPublicInitConfigDto'];

declare global {
  interface Window {
    Korapay?: {
      initialize: (
        config: Record<string, unknown>,
      ) => void;
      close?: () => void;
    };
  }
}

export interface PendingContributionRecord {
  reference: string;
  receiptCode: string;
  slug: string;
  amountKobo: string;
  currency: string;
  initiatedAt: string;
}

const STORAGE_PREFIX = 'rf_pending_ref_';
const PENDING_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

/**
 * Detects restricted social/messaging in-app browsers where embedded payment iframes
 * or popups frequently get blocked. Uses full-page Checkout Redirect instead.
 */
export function isInAppBrowser(userAgent?: string): boolean {
  const ua =
    userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  return /(WhatsApp|Instagram|FBAN|FBAV|Twitter|X-App|BytedanceWebview|TikTok|Snapchat|Line\/)/i.test(
    ua,
  );
}

export function savePendingContribution(record: PendingContributionRecord): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${record.slug}`,
      JSON.stringify(record),
    );
  } catch {
    // ignore private browsing quota errors
  }
}

export function readPendingContribution(slug: string): PendingContributionRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${slug}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingContributionRecord;
    const age = Date.now() - new Date(parsed.initiatedAt).getTime();
    if (!Number.isFinite(age) || age > PENDING_TTL_MS) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${slug}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingContribution(slug: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${slug}`);
  } catch {
    // ignore
  }
}

let scriptPromise: Promise<boolean> | null = null;

/**
 * Loads Kora Checkout Standard JS once per session. Returns false gracefully if offline/blocked
 * so callers can seamlessly fall back to Checkout Redirect URL.
 */
export function loadKoraCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Korapay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const script = document.createElement('script');
    script.src =
      'https://korablobstorage.blob.core.windows.net/modal-bucket/korapay-collections.min.js';
    script.async = true;
    const timer = window.setTimeout(() => resolve(Boolean(window.Korapay)), 5000);
    script.onload = () => {
      window.clearTimeout(timer);
      resolve(Boolean(window.Korapay));
    };
    script.onerror = () => {
      window.clearTimeout(timer);
      scriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export interface KoraModalCallbacks {
  onSuccess: () => void;
  onPending: () => void;
  onFailed: () => void;
  onClose: () => void;
}

export function openKoraCheckoutModal(
  config: PublicInitConfig,
  callbacks: KoraModalCallbacks,
): boolean {
  if (typeof window === 'undefined' || !window.Korapay || !config.key) {
    return false;
  }

  try {
    window.Korapay.initialize({
      key: config.key,
      reference: config.reference,
      amount: config.amount,
      currency: config.currency,
      ...(config.paymentCurrency ? { payment_currency: config.paymentCurrency } : {}),
      ...(config.settlementCurrency
        ? { settlement_currency: config.settlementCurrency }
        : {}),
      merchant_bears_cost: config.merchantBearsCost,
      channels: config.channels,
      narration: config.narration,
      notification_url: config.notificationUrl,
      customer: config.customer,
      onSuccess: () => callbacks.onSuccess(),
      onPending: () => callbacks.onPending(),
      onFailed: () => callbacks.onFailed(),
      onClose: () => callbacks.onClose(),
    });
    return true;
  } catch {
    return false;
  }
}
