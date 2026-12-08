import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { KycTier, UserRole } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { v2 as cloudinary } from 'cloudinary';
import {
  hashPayoutPin,
  verifyUserPayoutPinOrThrow,
} from '../../common/crypto/pin-hash';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { DecodedFirebaseIdentity } from '../auth/firebase-admin.service';
import { SignedUploadResponseDto } from '../documents/documents.service';

export class SubmitKycTier2Dto {
  @ApiProperty({ enum: ['NIN', 'PASSPORT', 'DRIVERS_LICENSE', 'CAC'], example: 'NIN' })
  @IsIn(['NIN', 'PASSPORT', 'DRIVERS_LICENSE', 'CAC'])
  documentType!: 'NIN' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'CAC';

  @ApiProperty({ example: 'riveflow/kyc/usr_123/nin_front' })
  @IsString()
  @MinLength(4)
  @MaxLength(255)
  cloudinaryId!: string;

  @ApiPropertyOptional({ example: 'LUTH Support Committee' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  organisationName?: string;

  @ApiPropertyOptional({ example: '7890' })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  idLast4?: string;
}

export class VerificationStatusDto {
  @ApiProperty({ enum: KycTier })
  kycTier!: KycTier;

  @ApiProperty({ example: '200000000' })
  singlePayoutCapKobo!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  latestSubmissionStatus!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  latestSubmittedAt!: string | null;
}

export class UpdateMeDto {
  @ApiPropertyOptional({ example: 'Rasheed Yekini' })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  displayName?: string;

  @ApiPropertyOptional({ example: '+2348012345678' })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;
}

export class SetPayoutPinDto {
  @ApiProperty({ example: '2580', description: '4-digit numeric payout PIN' })
  @IsString()
  @Matches(/^\d{4}$/, { message: 'Payout PIN must be exactly 4 digits.' })
  pin!: string;

  @ApiProperty({ example: '2580', description: 'Confirm 4-digit payout PIN' })
  @IsString()
  @Matches(/^\d{4}$/, { message: 'Confirm PIN must be exactly 4 digits.' })
  confirmPin!: string;

  @ApiPropertyOptional({ example: '1234', description: 'Required when changing an existing PIN' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}$/, { message: 'Current PIN must be 4 digits.' })
  currentPin?: string;
}

export class SetPayoutPinResponseDto {
  @ApiProperty({ example: true })
  hasPayoutPin!: boolean;

  @ApiProperty({ example: '2026-12-08T02:00:00.000Z' })
  payoutPinUpdatedAt!: string;
}

export class UserProfileDto {
  @ApiProperty({ example: 'usr_123' })
  id!: string;

  @ApiProperty({ example: 'rasheed@riveflow.live' })
  email!: string;

  @ApiProperty({ example: 'Rasheed Yekini' })
  displayName!: string;

  @ApiPropertyOptional({ type: String, nullable: true, example: 'https://lh3.googleusercontent.com/...' })
  avatarUrl!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, example: '+2348012345678' })
  phone!: string | null;

  @ApiProperty({ enum: KycTier, example: KycTier.TIER_0 })
  kycTier!: KycTier;

  @ApiProperty({ enum: UserRole, example: UserRole.USER })
  role!: UserRole;

  @ApiProperty({ example: false })
  hasPayoutPin!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  payoutPinUpdatedAt!: string | null;
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async upsertFromFirebase(identity: DecodedFirebaseIdentity): Promise<UserProfileDto> {
    const user = await this.prisma.user.upsert({
      where: { firebaseUid: identity.uid },
      create: {
        firebaseUid: identity.uid,
        email: identity.email,
        displayName: identity.displayName,
        avatarUrl: identity.avatarUrl,
      },
      update: {
        email: identity.email,
        avatarUrl: identity.avatarUrl ?? undefined,
      },
    });

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      kycTier: user.kycTier,
      role: user.role,
      hasPayoutPin: Boolean(user.payoutPinHash),
      payoutPinUpdatedAt: user.payoutPinUpdatedAt ? user.payoutPinUpdatedAt.toISOString() : null,
    };
  }

  async getProfile(userId: string): Promise<UserProfileDto> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      kycTier: user.kycTier,
      role: user.role,
      hasPayoutPin: Boolean(user.payoutPinHash),
      payoutPinUpdatedAt: user.payoutPinUpdatedAt ? user.payoutPinUpdatedAt.toISOString() : null,
    };
  }

  async updateMe(userId: string, dto: UpdateMeDto): Promise<UserProfileDto> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        displayName: dto.displayName?.trim(),
        phone: dto.phone !== undefined ? dto.phone.trim() || null : undefined,
      },
    });

    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      kycTier: user.kycTier,
      role: user.role,
      hasPayoutPin: Boolean(user.payoutPinHash),
      payoutPinUpdatedAt: user.payoutPinUpdatedAt ? user.payoutPinUpdatedAt.toISOString() : null,
    };
  }

  async setPayoutPin(userId: string, dto: SetPayoutPinDto): Promise<SetPayoutPinResponseDto> {
    if (dto.pin !== dto.confirmPin) {
      throw new BadRequestException({
        code: 'PIN_CONFIRMATION_MISMATCH',
        message: 'Your two PIN entries do not match. Re-enter carefully.',
      });
    }

    const existing = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, payoutPinHash: true },
    });

    const isUpdate = Boolean(existing.payoutPinHash);
    if (isUpdate) {
      await verifyUserPayoutPinOrThrow(this.prisma, userId, dto.currentPin);
    }

    const now = new Date();
    const nextHash = hashPayoutPin(dto.pin);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          payoutPinHash: nextHash,
          payoutPinUpdatedAt: now,
          payoutPinFailedAttempts: 0,
          payoutPinLockedUntil: null,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: isUpdate ? 'PAYOUT_PIN_CHANGED' : 'PAYOUT_PIN_SET',
          entity: 'User',
          entityId: userId,
        },
      });
    });

    return {
      hasPayoutPin: true,
      payoutPinUpdatedAt: now.toISOString(),
    };
  }

  signKycUpload(userId: string, mimeType: string): SignedUploadResponseDto {
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(mimeType)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Only JPG, PNG, WebP, or PDF documents are accepted.',
      });
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret || cloudName === 'your-cloud-name') {
      throw new ServiceUnavailableException({
        code: 'UPLOADS_NOT_CONFIGURED',
        message: 'Cloudinary upload credentials are not configured yet.',
      });
    }

    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `riveflow/kyc/${userId}`;
    const deliveryType = 'authenticated' as const;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder, type: deliveryType },
      apiSecret,
    );

    return { cloudName, apiKey, timestamp, signature, folder, deliveryType };
  }

  async getVerificationStatus(userId: string): Promise<VerificationStatusDto> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const latest = await this.prisma.auditLog.findFirst({
      where: {
        entity: 'User',
        entityId: userId,
        action: { in: ['KYC_TIER2_SUBMITTED', 'KYC_TIER2_APPROVED', 'KYC_TIER2_REJECTED'] },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      kycTier: user.kycTier,
      singlePayoutCapKobo:
        user.kycTier === KycTier.TIER_2
          ? 'unlimited'
          : user.kycTier === KycTier.TIER_1
            ? '200000000'
            : '0',
      latestSubmissionStatus: latest?.action ?? null,
      latestSubmittedAt: latest ? latest.createdAt.toISOString() : null,
    };
  }

  async submitKycTier2(
    userId: string,
    dto: SubmitKycTier2Dto,
  ): Promise<VerificationStatusDto> {
    await this.prisma.auditLog.create({
      data: {
        actorId: userId,
        action: 'KYC_TIER2_SUBMITTED',
        entity: 'User',
        entityId: userId,
        after: {
          documentType: dto.documentType,
          cloudinaryId: dto.cloudinaryId,
          organisationName: dto.organisationName?.trim() ?? null,
          idLast4: dto.idLast4?.trim() ?? null,
        },
      },
    });

    return this.getVerificationStatus(userId);
  }
}
