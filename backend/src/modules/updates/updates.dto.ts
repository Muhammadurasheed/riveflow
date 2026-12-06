import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateFlowUpdateDto {
  @ApiProperty({ example: 'Hospital deposit receipt uploaded — surgery scheduled for Thursday morning.' })
  @IsString()
  @MinLength(3)
  @MaxLength(800)
  body!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @IsString({ each: true })
  imageUrls?: string[];

  @ApiPropertyOptional({
    example: false,
    description: 'Notify contributors who opted into email updates',
  })
  @IsOptional()
  @IsBoolean()
  notifyContributors?: boolean;
}

export class FlowUpdateResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ type: [String] })
  imageUrls!: string[];

  @ApiProperty()
  isSystem!: boolean;

  @ApiProperty()
  isDeleted!: boolean;

  @ApiPropertyOptional({ type: String, nullable: true })
  deletedAt!: string | null;

  @ApiProperty()
  createdAt!: string;
}
