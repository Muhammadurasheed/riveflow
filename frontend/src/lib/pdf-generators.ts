'use client';

import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';

async function fetchImageBytes(path: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    return res.arrayBuffer();
  } catch {
    return null;
  }
}

async function generateQrPngBytes(value: string, size = 360): Promise<Uint8Array> {
  const dataUrl = await QRCode.toDataURL(value, {
    errorCorrectionLevel: 'H',
    width: size,
    margin: 1,
    color: { dark: '#0B1A1F', light: '#FFFFFF' },
  });
  const base64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Strips non-WinAnsi glyphs (like ₦) into clean ASCII so StandardFonts.Helvetica renders reliably.
 */
function asciiSafe(text: string): string {
  return text.replace(/₦/g, 'NGN ').replace(/₵/g, 'GHS ').replace(/[^\x20-\x7E]/g, ' ');
}

function triggerDownload(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Generates an A4 Landscape Clearance Certificate PDF with I17 guilloche frame at 6% opacity.
 */
export async function downloadClearanceCertificatePdf(params: {
  code: string;
  memberName: string;
  flowTitle: string;
  paidLabel: string;
  shareLabel: string;
  organiserName: string;
  payeeLine: string;
  clearedDate: string;
  verifyUrl: string;
}): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([841.89, 595.28]); // A4 Landscape
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Subtle guilloche frame I17 at 6% opacity (BLUEPRINT §4 Phase 5)
  const frameBuf = await fetchImageBytes('/images/i17-certificate-frame.png');
  if (frameBuf) {
    const frameImg = await pdfDoc.embedPng(frameBuf);
    page.drawImage(frameImg, { x: 0, y: 0, width, height, opacity: 0.06 });
  }

  // Soft outer hairline border
  page.drawRectangle({
    x: 28,
    y: 28,
    width: width - 56,
    height: height - 56,
    borderColor: rgb(0.043, 0.365, 0.388), // --river-700
    borderWidth: 1.5,
  });

  page.drawText('RIVEFLOW VERIFIED CLEARANCE CERTIFICATE', {
    x: 64,
    y: height - 86,
    size: 12,
    font: fontBold,
    color: rgb(0.043, 0.365, 0.388),
  });

  page.drawText('Cleared in Full', {
    x: 64,
    y: height - 134,
    size: 34,
    font: fontBold,
    color: rgb(0.043, 0.102, 0.122),
  });

  page.drawText(asciiSafe(params.memberName), {
    x: 64,
    y: height - 196,
    size: 24,
    font: fontBold,
    color: rgb(0.09, 0.541, 0.357), // --success
  });

  page.drawText(
    asciiSafe(`has fulfilled their contribution obligation for "${params.flowTitle}".`),
    {
      x: 64,
      y: height - 234,
      size: 13,
      font: fontRegular,
      color: rgb(0.243, 0.349, 0.388),
    },
  );

  const metaLines = [
    `Confirmed Paid: ${asciiSafe(params.paidLabel)} (Share: ${asciiSafe(params.shareLabel)})`,
    `Organised By: ${asciiSafe(params.organiserName)}`,
    `Verified Payee: ${asciiSafe(params.payeeLine)}`,
    `Cleared Date: ${asciiSafe(params.clearedDate)}`,
    `Certificate ID: ${asciiSafe(params.code)}`,
  ];

  metaLines.forEach((line, idx) => {
    page.drawText(line, {
      x: 64,
      y: height - 296 - idx * 28,
      size: 12,
      font: idx === 0 ? fontBold : fontRegular,
      color: rgb(0.043, 0.102, 0.122),
    });
  });

  const qrBytes = await generateQrPngBytes(params.verifyUrl, 320);
  const qrImg = await pdfDoc.embedPng(qrBytes);
  page.drawImage(qrImg, { x: width - 210, y: 72, width: 132, height: 132 });
  page.drawText('Scan to verify certificate', {
    x: width - 208,
    y: 54,
    size: 10,
    font: fontRegular,
    color: rgb(0.243, 0.349, 0.388),
  });

  const out = await pdfDoc.save();
  triggerDownload(out, `riveflow-clearance-${params.code}.pdf`);
}

/**
 * Generates an A4 Portrait Share Poster PDF over I14 backdrop (never lists contributor names).
 */
export async function downloadFlowPosterPdf(params: {
  title: string;
  slug: string;
  goalLine: string;
  payeeLine: string;
  shareUrl: string;
}): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 Portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const bgBuf = await fetchImageBytes('/images/i14-flyer-warm.png');
  if (bgBuf) {
    const bgImg = await pdfDoc.embedPng(bgBuf);
    page.drawImage(bgImg, { x: 0, y: 0, width, height, opacity: 0.22 });
  }

  page.drawText('RIVEFLOW · TRANSPARENT COLLECTIVE PAYMENT', {
    x: 56,
    y: height - 76,
    size: 11,
    font: fontBold,
    color: rgb(0.043, 0.365, 0.388),
  });

  page.drawText(asciiSafe(params.title).slice(0, 60), {
    x: 56,
    y: height - 128,
    size: 26,
    font: fontBold,
    maxWidth: width - 112,
    lineHeight: 32,
    color: rgb(0.043, 0.102, 0.122),
  });

  page.drawText(asciiSafe(params.goalLine), {
    x: 56,
    y: height - 216,
    size: 14,
    font: fontBold,
    color: rgb(0.243, 0.349, 0.388),
  });

  page.drawText(asciiSafe(params.payeeLine), {
    x: 56,
    y: height - 246,
    size: 12,
    font: fontRegular,
    color: rgb(0.09, 0.541, 0.357),
  });

  const qrBytes = await generateQrPngBytes(params.shareUrl, 480);
  const qrImg = await pdfDoc.embedPng(qrBytes);
  const qrSize = 260;
  page.drawImage(qrImg, {
    x: (width - qrSize) / 2,
    y: 250,
    width: qrSize,
    height: qrSize,
  });

  page.drawText('Scan QR code with your phone camera to contribute cleanly (no signup required)', {
    x: 78,
    y: 210,
    size: 11,
    font: fontBold,
    color: rgb(0.043, 0.102, 0.122),
  });

  page.drawText(asciiSafe(params.shareUrl), {
    x: 56,
    y: 78,
    size: 10,
    font: fontRegular,
    color: rgb(0.243, 0.349, 0.388),
  });

  const out = await pdfDoc.save();
  triggerDownload(out, `riveflow-poster-${params.slug}.pdf`);
}

/**
 * Generates an A4 Printable Member Cards PDF (2x4 grid per page) for handing out in meetings/schools.
 */
export async function downloadMemberCardsPdf(params: {
  flowTitle: string;
  slug: string;
  shareUrl: string;
  currency: string;
  cards: Array<{ name: string; shareLabel: string; paidLabel: string; status: string }>;
}): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const qrBytes = await generateQrPngBytes(params.shareUrl, 200);
  const qrImg = await pdfDoc.embedPng(qrBytes);

  const cardsPerPage = 8;
  const cols = 2;
  const cardW = 250;
  const cardH = 175;
  const marginX = 38;
  const marginY = 44;
  const gapX = 20;
  const gapY = 18;

  for (let start = 0; start < Math.max(1, params.cards.length); start += cardsPerPage) {
    const page = pdfDoc.addPage([595.28, 841.89]);
    const pageHeight = page.getHeight();
    const slice = params.cards.slice(start, start + cardsPerPage);

    slice.forEach((card, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = marginX + col * (cardW + gapX);
      const y = pageHeight - marginY - (row + 1) * cardH - row * gapY;

      page.drawRectangle({
        x,
        y,
        width: cardW,
        height: cardH,
        borderColor: rgb(0.75, 0.8, 0.82),
        borderWidth: 1,
      });

      page.drawText('RIVEFLOW MEMBER CARD', {
        x: x + 12,
        y: y + cardH - 22,
        size: 8,
        font: fontBold,
        color: rgb(0.043, 0.365, 0.388),
      });

      page.drawText(asciiSafe(params.flowTitle).slice(0, 28), {
        x: x + 12,
        y: y + cardH - 38,
        size: 10,
        font: fontBold,
        color: rgb(0.043, 0.102, 0.122),
      });

      page.drawText(asciiSafe(card.name).slice(0, 26), {
        x: x + 12,
        y: y + cardH - 68,
        size: 12,
        font: fontBold,
        color: rgb(0.043, 0.102, 0.122),
      });

      page.drawText(asciiSafe(`Share: ${card.shareLabel}`), {
        x: x + 12,
        y: y + cardH - 88,
        size: 9,
        font: fontRegular,
        color: rgb(0.243, 0.349, 0.388),
      });

      page.drawText(asciiSafe(`Paid: ${card.paidLabel} · ${card.status}`), {
        x: x + 12,
        y: y + cardH - 104,
        size: 9,
        font: fontRegular,
        color: rgb(0.243, 0.349, 0.388),
      });

      page.drawImage(qrImg, { x: x + cardW - 76, y: y + 14, width: 64, height: 64 });
    });
  }

  const out = await pdfDoc.save();
  triggerDownload(out, `riveflow-member-cards-${params.slug}.pdf`);
}

/**
 * Generates an A4 Portrait QR-verifiable Payout Statement PDF over I17 backdrop (6% opacity).
 */
export async function downloadPayoutStatementPdf(params: {
  payoutId: string;
  flowTitle: string;
  purpose: string;
  amountLabel: string;
  payeeLine: string;
  koraRef: string;
  status: string;
  paidDate: string;
  verifyUrl: string;
}): Promise<void> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4 Portrait
  const { width, height } = page.getSize();

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const frameBuf = await fetchImageBytes('/images/i17-certificate-frame.png');
  if (frameBuf) {
    const frameImg = await pdfDoc.embedPng(frameBuf);
    page.drawImage(frameImg, { x: 0, y: 0, width, height, opacity: 0.06 });
  }

  page.drawRectangle({
    x: 28,
    y: 28,
    width: width - 56,
    height: height - 56,
    borderColor: rgb(0.043, 0.365, 0.388),
    borderWidth: 1.5,
  });

  page.drawText('RIVEFLOW VERIFIED PAYOUT STATEMENT', {
    x: 56,
    y: height - 80,
    size: 12,
    font: fontBold,
    color: rgb(0.043, 0.365, 0.388),
  });

  page.drawText(asciiSafe(params.flowTitle).slice(0, 64), {
    x: 56,
    y: height - 124,
    size: 22,
    font: fontBold,
    color: rgb(0.043, 0.102, 0.122),
  });

  page.drawText(asciiSafe(`Amount Released: ${params.amountLabel}`), {
    x: 56,
    y: height - 178,
    size: 18,
    font: fontBold,
    color: rgb(0.09, 0.541, 0.357),
  });

  const rows = [
    `Status: ${asciiSafe(params.status)}`,
    `Purpose: ${asciiSafe(params.purpose).slice(0, 80)}`,
    `Verified Payee: ${asciiSafe(params.payeeLine)}`,
    `Kora Transfer Ref: ${asciiSafe(params.koraRef)}`,
    `Settled / Paid Date: ${asciiSafe(params.paidDate)}`,
    `Statement ID: ${asciiSafe(params.payoutId)}`,
  ];

  rows.forEach((line, idx) => {
    page.drawText(line, {
      x: 56,
      y: height - 238 - idx * 30,
      size: 12,
      font: fontRegular,
      color: rgb(0.043, 0.102, 0.122),
    });
  });

  const qrBytes = await generateQrPngBytes(params.verifyUrl, 340);
  const qrImg = await pdfDoc.embedPng(qrBytes);
  page.drawImage(qrImg, { x: 56, y: 120, width: 150, height: 150 });

  page.drawText('Scan QR to verify payout authenticity online', {
    x: 224,
    y: 195,
    size: 11,
    font: fontBold,
    color: rgb(0.043, 0.102, 0.122),
  });

  page.drawText(asciiSafe(params.verifyUrl), {
    x: 224,
    y: 174,
    size: 9,
    font: fontRegular,
    color: rgb(0.243, 0.349, 0.388),
  });

  const out = await pdfDoc.save();
  triggerDownload(out, `riveflow-payout-${params.payoutId.slice(0, 8)}.pdf`);
}
