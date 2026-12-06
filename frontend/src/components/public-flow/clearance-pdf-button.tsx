'use client';

import { Download } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { formatShortDate } from '@/lib/flow-helpers';
import { formatMoneyText, type SupportedCurrency } from '@/lib/money';
import { downloadClearanceCertificatePdf } from '@/lib/pdf-generators';

interface ClearancePdfButtonProps {
  code: string;
  memberName: string;
  flowTitle: string;
  currency: SupportedCurrency;
  paidKobo: string;
  shareKobo?: string | null;
  organiserName: string;
  payeeName?: string | null;
  payeeMasked?: string | null;
  clearedAt: string;
  verifyUrl: string;
}

export function ClearancePdfButton(props: ClearancePdfButtonProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);

  const handleDownload = async () => {
    setLoading(true);
    try {
      await downloadClearanceCertificatePdf({
        code: props.code,
        memberName: props.memberName,
        flowTitle: props.flowTitle,
        paidLabel: formatMoneyText(props.paidKobo, props.currency),
        shareLabel: props.shareKobo
          ? formatMoneyText(props.shareKobo, props.currency)
          : formatMoneyText(props.paidKobo, props.currency),
        organiserName: props.organiserName,
        payeeLine: props.payeeName
          ? `${props.payeeName} (${props.payeeMasked ?? ''})`
          : 'RiveFlow Verified Ledger',
        clearedDate: formatShortDate(props.clearedAt),
        verifyUrl: props.verifyUrl,
      });
      showToast('Clearance certificate PDF downloaded');
    } catch {
      showToast('Could not build PDF right now');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      type="button"
      variant="primary"
      loading={loading}
      onClick={() => void handleDownload()}
    >
      <Download className="h-4 w-4" />
      Download Official PDF
    </Button>
  );
}
