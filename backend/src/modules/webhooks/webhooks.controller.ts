import { Body, Controller, Headers, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiHeader, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { KoraWebhookAckDto, KoraWebhookDto } from './webhooks.dto';
import { WebhooksService } from './webhooks.service';

@ApiTags('webhooks')
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('kora')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 300, ttl: 60_000 } })
  @ApiHeader({ name: 'x-korapay-signature', required: true })
  @ApiOkResponse({ type: KoraWebhookAckDto })
  handleKora(
    @Headers('x-korapay-signature') signature: string | undefined,
    @Body() dto: KoraWebhookDto,
    @Req() req: RawBodyRequest<Request>,
  ): Promise<KoraWebhookAckDto> {
    const rawText = req.rawBody ? req.rawBody.toString('utf8') : undefined;
    return this.webhooksService.handleKoraWebhook(signature, dto, rawText);
  }
}
