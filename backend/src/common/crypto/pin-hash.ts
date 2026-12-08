import {
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import type { PrismaService } from '../prisma/prisma.service';

const PIN_REGEX = /^\d{4}$/;
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export function isValidFourDigitPin(pin: string): boolean {
  return PIN_REGEX.test(pin.trim());
}

export function hashPayoutPin(pin: string): string {
  const normalized = pin.trim();
  if (!PIN_REGEX.test(normalized)) {
    throw new BadRequestException({
      code: 'INVALID_PIN_FORMAT',
      message: 'Payout PIN must be exactly 4 digits.',
    });
  }
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(normalized, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPayoutPinDigest(pin: string, storedDigest: string): boolean {
  const normalized = pin.trim();
  if (!PIN_REGEX.test(normalized)) return false;

  const [salt, hashHex] = storedDigest.split(':');
  if (!salt || !hashHex) return false;

  const expectedBuf = Buffer.from(hashHex, 'hex');
  const actualBuf = scryptSync(normalized, salt, 32);
  if (expectedBuf.length !== actualBuf.length) return false;

  return timingSafeEqual(expectedBuf, actualBuf);
}

export async function verifyUserPayoutPinOrThrow(
  prisma: PrismaService,
  userId: string,
  rawPin: string | undefined,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      payoutPinHash: true,
      payoutPinFailedAttempts: true,
      payoutPinLockedUntil: true,
    },
  });

  if (!user || !user.payoutPinHash) {
    throw new ForbiddenException({
      code: 'PAYOUT_PIN_NOT_SET',
      message: 'Create a 4-digit Payout PIN in Payouts or Account Settings before releasing funds.',
    });
  }

  const now = new Date();
  if (user.payoutPinLockedUntil && user.payoutPinLockedUntil.getTime() > now.getTime()) {
    const minsLeft = Math.max(
      1,
      Math.ceil((user.payoutPinLockedUntil.getTime() - now.getTime()) / 60_000),
    );
    throw new ForbiddenException({
      code: 'PAYOUT_PIN_LOCKED',
      message: `Too many incorrect PIN attempts. Try again in ${minsLeft} ${minsLeft === 1 ? 'minute' : 'minutes'}.`,
    });
  }

  const normalized = (rawPin ?? '').trim();
  if (!PIN_REGEX.test(normalized)) {
    throw new BadRequestException({
      code: 'PAYOUT_PIN_REQUIRED',
      message: 'Enter your 4-digit Payout PIN to authorise this payout.',
    });
  }

  const matched = verifyPayoutPinDigest(normalized, user.payoutPinHash);
  if (!matched) {
    const nextAttempts = user.payoutPinFailedAttempts + 1;
    const lockedUntil =
      nextAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(now.getTime() + LOCK_DURATION_MS)
        : null;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        payoutPinFailedAttempts: lockedUntil ? 0 : nextAttempts,
        payoutPinLockedUntil: lockedUntil,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: 'PAYOUT_PIN_FAILED',
        entity: 'User',
        entityId: user.id,
        after: { attempts: nextAttempts, lockedUntil: lockedUntil?.toISOString() ?? null },
      },
    });

    if (lockedUntil) {
      throw new ForbiddenException({
        code: 'PAYOUT_PIN_LOCKED',
        message: 'Too many incorrect PIN attempts. Payout PIN locked for 15 minutes.',
      });
    }

    const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
    throw new ForbiddenException({
      code: 'INVALID_PAYOUT_PIN',
      message: `Incorrect Payout PIN. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} remaining.`,
    });
  }

  if (user.payoutPinFailedAttempts > 0 || user.payoutPinLockedUntil) {
    await prisma.user.update({
      where: { id: user.id },
      data: { payoutPinFailedAttempts: 0, payoutPinLockedUntil: null },
    });
  }
}
