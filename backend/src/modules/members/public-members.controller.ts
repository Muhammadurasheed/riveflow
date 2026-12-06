import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import {
  PublicClearanceDto,
  PublicMemberPortalDto,
} from './members-portal.dto';
import { MembersService } from './members.service';

@ApiTags('public-members')
@Controller('public')
export class PublicMembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get('flows/:slug/members/:token')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOkResponse({ type: PublicMemberPortalDto })
  getMemberPortal(
    @Param('slug') slug: string,
    @Param('token') token: string,
  ): Promise<PublicMemberPortalDto> {
    return this.membersService.getPublicMemberPortal(slug, token);
  }

  @Get('clearance/:code')
  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOkResponse({ type: PublicClearanceDto })
  getClearance(@Param('code') code: string): Promise<PublicClearanceDto> {
    return this.membersService.getPublicClearanceCertificate(code);
  }
}
