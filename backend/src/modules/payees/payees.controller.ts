import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PayeesService } from './payees.service';

@ApiTags('payees')
@Controller('payees')
export class PayeesController {
  constructor(private readonly payeesService: PayeesService) {}
}