'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LockKeyhole, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth/auth-provider';
import { ResponsiveSheet } from '@/components/riveflow/responsive-sheet';
import { Button } from '@/components/ui/button';
import { PinPadInput } from '@/components/ui/pin-pad-input';
import { useToast } from '@/components/ui/toast';
import { createAuthedClient, extractApiError, unwrapApi } from '@/lib/api/client';

interface PayoutPinSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasExistingPin: boolean;
  onSuccess?: () => void;
}

export function PayoutPinSheet({
  open,
  onOpenChange,
  hasExistingPin,
  onSuccess,
}: PayoutPinSheetProps) {
  const { idToken, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [currentPin, setCurrentPin] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCurrentPin('');
      setPin('');
      setConfirmPin('');
      setFormError(null);
    }
  }, [open]);

  const pinReady = /^\d{4}$/.test(pin);
  const confirmReady = /^\d{4}$/.test(confirmPin);
  const pinsMatch = pinReady && confirmReady && pin === confirmPin;
  const mismatch = pinReady && confirmReady && pin !== confirmPin;

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!idToken) throw new Error('Sign in required.');
      if (!pinsMatch) throw new Error('Your two PIN entries must match.');
      if (hasExistingPin && !/^\d{4}$/.test(currentPin)) {
        throw new Error('Enter your current 4-digit PIN.');
      }

      const res = await createAuthedClient(idToken).POST('/users/me/payout-pin', {
        body: {
          pin,
          confirmPin,
          currentPin: hasExistingPin ? currentPin : undefined,
        },
      });
      return unwrapApi(res);
    },
    onSuccess: async () => {
      await refreshProfile();
      await queryClient.invalidateQueries({ queryKey: ['flow-payouts'] });
      showToast(hasExistingPin ? 'Payout PIN updated' : 'Payout PIN created');
      onOpenChange(false);
      onSuccess?.();
    },
    onError: (err) => {
      setFormError(extractApiError(err, 'Could not save Payout PIN right now.'));
    },
  });

  const canSubmit =
    pinsMatch && (!hasExistingPin || /^\d{4}$/.test(currentPin)) && !saveMutation.isPending;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={hasExistingPin ? 'Update Payout PIN' : 'Create Transaction PIN'}
      description={
        hasExistingPin
          ? 'Verify your current 4-digit PIN before choosing a new one.'
          : 'Authorise every payout release with a private 4-digit PIN.'
      }
      snapPoints={[0.65, 0.9]}
      footer={
        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={!canSubmit}
          loading={saveMutation.isPending}
          onClick={() => {
            setFormError(null);
            saveMutation.mutate();
          }}
        >
          <ShieldCheck className="h-4 w-4" />
          {hasExistingPin ? 'Save new PIN' : 'Confirm & Activate PIN'}
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 rounded-2xl border border-river-500/25 bg-river-100/50 p-3.5 text-xs text-ink-950">
          <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-river-700" />
          <p className="leading-relaxed text-ink-600">
            Your PIN is hashed with scrypt before storage and never shared with Kora or collaborators. Five wrong attempts automatically lock payouts for 15 minutes.
          </p>
        </div>

        {hasExistingPin && (
          <PinPadInput
            id="current-payout-pin"
            label="Current 4-digit PIN"
            value={currentPin}
            onChange={(val) => {
              setFormError(null);
              setCurrentPin(val);
            }}
            autoFocus
          />
        )}

        <PinPadInput
          id="new-payout-pin"
          label={hasExistingPin ? 'New 4-digit PIN' : 'Enter 4-digit PIN'}
          value={pin}
          onChange={(val) => {
            setFormError(null);
            setPin(val);
          }}
          autoFocus={!hasExistingPin}
          hint="Avoid obvious sequences like 0000 or 1234."
        />

        <PinPadInput
          id="confirm-payout-pin"
          label="Confirm 4-digit PIN"
          value={confirmPin}
          onChange={(val) => {
            setFormError(null);
            setConfirmPin(val);
          }}
          error={mismatch ? 'Both PIN entries must match.' : undefined}
        />

        {pinsMatch && (
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
            <CheckCircle2 className="h-4 w-4" />
            PIN entries match
          </p>
        )}

        {formError && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
            {formError}
          </p>
        )}
      </div>
    </ResponsiveSheet>
  );
}

