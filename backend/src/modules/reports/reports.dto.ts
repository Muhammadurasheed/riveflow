import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FlowStatus } from '@prisma/client';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateReportDto {
  @ApiProperty({ example: 'Suspected impersonation or mismatched recipient' })
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  reason!: string;

  @ApiProperty({
    example: 'The organiser name on WhatsApp does not match the destination bank payee.',
  })
  @IsString()
  @MinLength(10)
  @MaxLength(800)
  details!: string;

  @ApiPropertyOptional({ example: 'concerned@example.com' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reporterContact?: string;
}

export class CreateReportResponseDto {
  @ApiProperty()
  reportId!: string;

  @ApiProperty()
  recorded!: boolean;

  @ApiProperty()
  flowFrozen!: boolean;

  @ApiProperty({ enum: FlowStatus })
  flowStatus!: FlowStatus;
}
