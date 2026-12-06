import { Injectable } from '@nestjs/common';
import { KycTier, UserRole } from '@prisma/client';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { DecodedFirebaseIdentity } from '../auth/firebase-admin.service';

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
    };
  }
}
