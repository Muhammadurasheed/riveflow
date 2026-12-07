'use client';

import {
  ArrowRight,
  Building2,
  CalendarHeart,
  GraduationCap,
  HeartPulse,
  Home,
  Package,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { PublicLayout } from '@/components/layouts/public-layout';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { createAuthedClient } from '@/lib/api/client';
import { cn } from '@/lib/utils';

const CATEGORIES = [
  { id: 'SCHOOL', label: 'School fees', Icon: GraduationCap },
  { id: 'MEDICAL', label: 'Medical', Icon: HeartPulse },
  { id: 'RENT_BILLS', label: 'Rent & bills', Icon: Home },
  { id: 'EVENT', label: 'Event', Icon: CalendarHeart },
  { id: 'COMMUNITY', label: 'Community project', Icon: Building2 },
  { id: 'FAMILY', label: 'Family', Icon: Users },
  { id: 'GROUP_PURCHASE', label: 'Group purchase', Icon: Package },
  { id: 'OTHER', label: 'Something else', Icon: ShieldAlert },
] as const;

export default function WelcomePage() {
  const router = useRouter();
  const { firebaseUser, profile, idToken, loading, refreshProfile } = useAuth();

  const [category, setCategory] = useState<string>('FAMILY');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading && !firebaseUser) {
      router.replace('/auth?returnTo=/welcome');
    }
  }, [loading, firebaseUser, router]);

  useEffect(() => {
    if (profile?.displayName) {
      setDisplayName(profile.displayName);
    } else if (firebaseUser?.displayName) {
      setDisplayName(firebaseUser.displayName);
    }
    if (profile?.phone) {
      setPhone(profile.phone);
    }
  }, [profile, firebaseUser]);

  const handleContinue = async () => {
    setSaving(true);
    try {
      if (idToken && displayName.trim().length >= 2) {
        const client = createAuthedClient(idToken);
        await client.PATCH('/users/me', {
          body: {
            displayName: displayName.trim(),
            phone: phone.trim() || undefined,
          },
        });
        await refreshProfile();
      }
      router.push(`/app/new?category=${encodeURIComponent(category)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <PublicLayout
      rightSlot={
        <Link
          href="/app"
          className="inline-flex min-h-12 items-center px-3 text-sm font-semibold text-ink-600 hover:text-ink-950"
        >
          Skip
        </Link>
      }
    >
      <div className="space-y-6 py-2">
        <div>
          <p className="text-xs font-semibold tracking-wider text-river-700 uppercase">
            Quick Setup · 20 seconds
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-ink-950">
            What are you collecting for?
          </h1>
          <p className="mt-1.5 text-sm text-ink-600">
            Pick a template to prefill sensible defaults. You can create either type later.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CATEGORIES.map(({ id, label, Icon }) => {
            const active = category === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setCategory(id)}
                className={cn(
                  'flex min-h-24 flex-col items-start justify-between rounded-[18px] border p-3.5 text-left transition-colors cursor-pointer',
                  active
                    ? 'border-river-700 bg-river-100 text-river-700 shadow-[var(--shadow-1)]'
                    : 'border-line bg-surface text-ink-950 hover:bg-surface-2',
                )}
              >
                <Icon className="h-5 w-5" strokeWidth={1.75} />
                <span className="text-sm font-semibold leading-tight">{label}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-4 rounded-[20px] border border-line bg-surface p-5 shadow-[var(--shadow-1)]">
          <Field
            label="Your display name (shown to contributors)"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Rasheed Yekini"
          />
          <Field
            label="Payout contact phone (optional)"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+234 801 234 5678"
            hint="Used only if Rive Ops needs to confirm a first payout."
          />
        </div>

        <Button className="w-full" size="lg" loading={saving} onClick={() => void handleContinue()}>
          Continue to Flow setup
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </PublicLayout>
  );
}
