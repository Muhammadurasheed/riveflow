import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { FlowsService } from './flows.service';

@ApiTags('flows')
@Controller('flows')
export class FlowsController {
  constructor(private readonly flowsService: FlowsService) {}
}