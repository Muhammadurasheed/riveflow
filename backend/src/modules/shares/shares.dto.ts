import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FlowCategory, FlowStatus, FlowType, MemberStatus } from '@prisma/client';

export class ShareCaptionDto {
  @ApiProperty({ example: 'warm' })
  tone!: 'warm' | 'direct' | 'formal';

  @ApiProperty({ example: 'Warm & Friendly' })
  label!: string;

  @ApiProperty()
  text!: string;

  @ApiProperty()
  whatsappUrl!: string;
}

export class ShareMemberCardDto {
  @ApiProperty()
  name!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  shareKobo!: string | null;

  @ApiProperty()
  paidKobo!: string;

  @ApiProperty({ enum: MemberStatus })
  status!: MemberStatus;
}

export class ShareKitDto {
  @ApiProperty()
  flowId!: string;

  @ApiProperty()
  slug!: string;

  @ApiProperty()
  title!: string;

  @ApiProperty({ enum: FlowType })
  type!: FlowType;

  @ApiProperty({ enum: FlowCategory })
  category!: FlowCategory;

  @ApiProperty({ enum: FlowStatus })
  status!: FlowStatus;

  @ApiProperty()
  currency!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  targetKobo!: string | null;

  @ApiProperty()
  raisedKobo!: string;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeName!: string | null;

  @ApiPropertyOptional({ type: String, nullable: true })
  payeeMasked!: string | null;

  @ApiProperty()
  publicUrl!: string;

  @ApiProperty()
  whatsappLink!: string;

  @ApiProperty()
  qrLink!: string;

  @ApiProperty()
  flyerLink!: string;

  @ApiProperty({ type: [ShareCaptionDto] })
  captions!: ShareCaptionDto[];

  @ApiProperty({ type: [ShareMemberCardDto] })
  memberCards!: ShareMemberCardDto[];
}
