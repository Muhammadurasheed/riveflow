import { Injectable, NotFoundException } from '@nestjs/common';
import { minorToMajorString } from '../../common/money/money.math';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ShareCaptionDto, ShareKitDto } from './shares.dto';

@Injectable()
export class SharesService {
  constructor(private readonly prisma: PrismaService) {}

  async getShareKit(flowId: string): Promise<ShareKitDto> {
    const flow = await this.prisma.flow.findUnique({
      where: { id: flowId },
      include: {
        payee: {
          select: { resolvedName: true, accountMasked: true },
        },
        members: {
          orderBy: { createdAt: 'asc' },
          select: { name: true, shareKobo: true, paidKobo: true, status: true },
        },
      },
    });

    if (!flow) {
      throw new NotFoundException({ code: 'FLOW_NOT_FOUND', message: 'Flow not found.' });
    }

    const appUrl = (process.env.PUBLIC_APP_URL ?? 'https://riveflow.live').replace(/\/+$/, '');
    const base = `${appUrl}/f/${encodeURIComponent(flow.slug)}`;
    const publicUrl = `${base}?s=link`;
    const whatsappLink = `${base}?s=wa`;
    const qrLink = `${base}?s=qr`;
    const flyerLink = `${base}?s=flyer`;

    const payeeLine = flow.payee
      ? `Verified Payee: ${flow.payee.resolvedName} (${flow.payee.accountMasked})`
      : 'Every naira is tracked on the public RiveFlow ledger';

    const targetText = flow.targetKobo
      ? `Goal: ${flow.currency} ${minorToMajorString(flow.targetKobo)}`
      : `Accepting ${flow.acceptedPaymentCurrencies.join(', ')}`;

    const captionsRaw: Array<{ tone: 'warm' | 'direct' | 'formal'; label: string; text: string }> = [
      {
        tone: 'warm',
        label: 'Warm & Casual',
        text: `Hi everyone! We set up "${flow.title}" on RiveFlow so we can coordinate clearly without losing track in chat.\n\n${targetText} · ${payeeLine}.\n\nContribute cleanly in 30 seconds (no signup needed): ${whatsappLink}`,
      },
      {
        tone: 'direct',
        label: 'Short & Direct',
        text: `${flow.title}\n${targetText}\n${payeeLine}\nPay & get your instant QR receipt: ${whatsappLink}`,
      },
      {
        tone: 'formal',
        label: 'Official Notice',
        text: `NOTICE: "${flow.title}"\n\nParticipants may submit contributions using the verified RiveFlow portal below. Every transaction generates a QR-verifiable receipt and updates the transparent ledger.\n\nPortal link: ${whatsappLink}\n${payeeLine}`,
      },
    ];

    const captions: ShareCaptionDto[] = captionsRaw.map((c) => ({
      ...c,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(c.text)}`,
    }));

    return {
      flowId: flow.id,
      slug: flow.slug,
      title: flow.title,
      type: flow.type,
      category: flow.category,
      status: flow.status,
      currency: flow.currency,
      targetKobo: flow.targetKobo !== null ? flow.targetKobo.toString() : null,
      raisedKobo: flow.raisedKobo.toString(),
      payeeName: flow.payee?.resolvedName ?? null,
      payeeMasked: flow.payee?.accountMasked ?? null,
      publicUrl,
      whatsappLink,
      qrLink,
      flyerLink,
      captions,
      memberCards: flow.members.map((m) => ({
        name: m.name,
        shareKobo: m.shareKobo !== null ? m.shareKobo.toString() : null,
        paidKobo: m.paidKobo.toString(),
        status: m.status,
      })),
    };
  }
}
