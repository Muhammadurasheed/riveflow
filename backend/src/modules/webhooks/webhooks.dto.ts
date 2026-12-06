import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';

export class KoraWebhookDto {
  @ApiProperty({ example: 'charge.success' })
  @IsString()
  event!: string;

  @ApiProperty({
    example: {
      reference: 'RF-7F3A9B2C1D',
      payment_reference: 'RF-7F3A9B2C1D',
      currency: 'NGN',
      amount: 10000,
      fee: 150,
      status: 'success',
      payment_method: 'bank_transfer',
    },
  })
  @IsObject()
  data!: Record<string, unknown>;
}

export class KoraWebhookAckDto {
  @ApiProperty({ example: true })
  received!: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  duplicate?: boolean;

  @ApiPropertyOptional({ example: 'charge.success' })
  @IsOptional()
  event?: string;
}
