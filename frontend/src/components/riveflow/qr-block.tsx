'use client';

import { Download } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface QRBlockProps {
  value: string;
  size?: number;
  label?: string;
  fileName?: string;
  showDownloads?: boolean;
  className?: string;
}

export function QRBlock({
  value,
  size = 180,
  label = 'Scan to verify or contribute',
  fileName = 'riveflow-qr',
  showDownloads = true,
  className,
}: QRBlockProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('');
  const [pngUrl, setPngUrl] = useState<string>('');

  useEffect(() => {
    let active = true;

    async function render() {
      const [svg, png] = await Promise.all([
        QRCode.toString(value, {
          type: 'svg',
          errorCorrectionLevel: 'H',
          margin: 1,
          color: { dark: '#0B1A1F', light: '#FFFFFF' },
        }),
        QRCode.toDataURL(value, {
          errorCorrectionLevel: 'H',
          width: Math.max(size * 2, 512),
          margin: 2,
          color: { dark: '#0B1A1F', light: '#FFFFFF' },
        }),
      ]);

      if (active) {
        setSvgMarkup(svg);
        setPngUrl(png);
      }
    }

    void render();
    return () => {
      active = false;
    };
  }, [value, size]);

  const downloadPng = () => {
    if (!pngUrl) return;
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `${fileName}.png`;
    link.click();
  };

  const downloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className={cn('inline-flex flex-col items-center gap-3', className)}>
      <div
        className="relative flex items-center justify-center rounded-2xl border border-line bg-white p-3 shadow-[var(--shadow-1)]"
        style={{ width: size + 24, height: size + 24 }}
      >
        {svgMarkup ? (
          <div
            aria-label={label}
            role="img"
            className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
        ) : (
          <div className="h-full w-full animate-pulse rounded-xl bg-surface-2" />
        )}
        {/* Safe center brand medallion (errorCorrectionLevel: H allows ~30% occlusion) */}
        <span
          aria-hidden="true"
          className="absolute flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-xs font-bold text-[#0B5D63] shadow-sm"
        >
          RF
        </span>
      </div>

      {showDownloads && (
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={downloadPng} disabled={!pngUrl}>
            <Download className="h-4 w-4" />
            PNG
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={downloadSvg} disabled={!svgMarkup}>
            <Download className="h-4 w-4" />
            SVG
          </Button>
        </div>
      )}
    </div>
  );
}
