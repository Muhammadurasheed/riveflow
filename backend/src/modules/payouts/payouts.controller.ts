import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PayoutsService } from './payouts.service';

@ApiTags('payouts')
@Controller('payouts')
export class PayoutsController {
  constructor(private readonly payoutsService: PayoutsService) {}
}