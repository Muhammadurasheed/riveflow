import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SharesService } from './shares.service';

@ApiTags('shares')
@Controller('shares')
export class SharesController {
  constructor(private readonly sharesService: SharesService) {}
}