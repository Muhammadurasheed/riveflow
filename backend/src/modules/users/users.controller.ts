import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString } from 'class-validator';
import { AuthenticatedUser, CurrentUser } from '../../common/decorators/auth.decorators';
import { SignedUploadResponseDto } from '../documents/documents.service';
import {
  SetPayoutPinDto,
  SetPayoutPinResponseDto,
  SubmitKycTier2Dto,
  UpdateMeDto,
  UserProfileDto,
  UsersService,
  VerificationStatusDto,
} from './users.service';

export class SignKycUploadDto {
  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  mimeType!: string;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOkResponse({ type: UserProfileDto })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileDto> {
    return this.usersService.getProfile(user.id);
  }

  @Patch('me')
  @ApiOkResponse({ type: UserProfileDto })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateMeDto,
  ): Promise<UserProfileDto> {
    return this.usersService.updateMe(user.id, dto);
  }

  @Post('me/payout-pin')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOkResponse({ type: SetPayoutPinResponseDto })
  setPayoutPin(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SetPayoutPinDto,
  ): Promise<SetPayoutPinResponseDto> {
    return this.usersService.setPayoutPin(user.id, dto);
  }

  @Get('me/verification')
  @ApiOkResponse({ type: VerificationStatusDto })
  getVerification(@CurrentUser() user: AuthenticatedUser): Promise<VerificationStatusDto> {
    return this.usersService.getVerificationStatus(user.id);
  }

  @Post('me/kyc/sign-upload')
  @ApiOkResponse({ type: SignedUploadResponseDto })
  signKycUpload(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SignKycUploadDto,
  ): SignedUploadResponseDto {
    return this.usersService.signKycUpload(user.id, dto.mimeType);
  }

  @Post('me/kyc')
  @ApiOkResponse({ type: VerificationStatusDto })
  submitKyc(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SubmitKycTier2Dto,
  ): Promise<VerificationStatusDto> {
    return this.usersService.submitKycTier2(user.id, dto);
  }
}
