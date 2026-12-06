import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ContributionsService } from './contributions.service';

@ApiTags('contributions')
@Controller('contributions')
export class ContributionsController {
  constructor(private readonly contributionsService: ContributionsService) {}
}