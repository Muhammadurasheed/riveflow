import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UpdatesService } from './updates.service';

@ApiTags('updates')
@Controller('updates')
export class UpdatesController {
  constructor(private readonly updatesService: UpdatesService) {}
}