import { Body, Controller, Get, Headers, Post, Query } from '@nestjs/common';
import { ApiHeader, ApiOkResponse, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import {
  AnonymizeMeDto,
  AnonymizeMeResponseDto,
  MagicLinkAckDto,
  MeHistoryResponseDto,
  RequestMagicLinkDto,
} from './me.dto';
import { MeService } from './me.service';

@ApiTags('public-me')
@Controller('public/me')
export class MeController {
  constructor(private readonly meService: MeService) {}

  @Post('magic-link')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ type: MagicLinkAckDto })
  requestMagicLink(@Body() dto: RequestMagicLinkDto): Promise<MagicLinkAckDto> {
    return this.meService.requestMagicLink(dto.email);
  }

  @Get()
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiQuery({ name: 'token', required: false })
  @ApiHeader({ name: 'x-me-token', required: false })
  @ApiOkResponse({ type: MeHistoryResponseDto })
  getHistory(
    @Query('token') queryToken?: string,
    @Headers('x-me-token') headerToken?: string,
  ): Promise<MeHistoryResponseDto> {
    return this.meService.getHistory(headerToken ?? queryToken);
  }

  @Post('anonymize')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiQuery({ name: 'token', required: false })
  @ApiHeader({ name: 'x-me-token', required: false })
  @ApiOkResponse({ type: AnonymizeMeResponseDto })
  anonymize(
    @Query('token') queryToken: string | undefined,
    @Headers('x-me-token') headerToken: string | undefined,
    @Body() _dto: AnonymizeMeDto,
  ): Promise<AnonymizeMeResponseDto> {
    return this.meService.anonymizeMyData(headerToken ?? queryToken);
  }
}
