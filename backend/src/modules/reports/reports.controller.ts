import { Body, Controller, Ip, Param, Post } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator';
import { CreateReportDto, CreateReportResponseDto } from './reports.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@Controller('public/flows/:slug/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ type: CreateReportResponseDto })
  submit(
    @Param('slug') slug: string,
    @Ip() ip: string,
    @Body() dto: CreateReportDto,
  ): Promise<CreateReportResponseDto> {
    return this.reportsService.submitPublicReport(slug, dto, ip);
  }
}
