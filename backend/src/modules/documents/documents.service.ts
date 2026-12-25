import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DocumentKind, DocumentVisibility, FlowCategory } from '@prisma/client';
import { v2 as cloudinary } from 'cloudinary';
import { IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PrismaService } from '../../common/prisma/prisma.service';

export class SignUploadDto {
  @ApiProperty({ enum: DocumentKind, example: DocumentKind.PROOF })
  @IsEnum(DocumentKind)
  kind!: DocumentKind;

  @ApiProperty({ example: 'image/jpeg' })
  @IsString()
  @MaxLength(80)
  mimeType!: string;

  @ApiProperty({ example: 524288 })
  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes!: number;
}

export class SignFlowMediaUploadDto {
  @ApiProperty({ enum: ['image/jpeg', 'image/png', 'image/webp'], example: 'image/jpeg' })
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mimeType!: string;

  @ApiProperty({ example: 524288, maximum: 10 * 1024 * 1024 })
  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  sizeBytes!: number;
}

export class CreateDocumentDto {
  @ApiProperty({ enum: DocumentKind, example: DocumentKind.PROOF })
  @IsEnum(DocumentKind)
  kind!: DocumentKind;

  @ApiProperty({ example: 'riveflow/proofs/flw_123/inv_abc' })
  @IsString()
  @MaxLength(255)
  cloudinaryId!: string;

  @ApiPropertyOptional({ enum: DocumentVisibility })
  @IsOptional()
  @IsEnum(DocumentVisibility)
  visibility?: DocumentVisibility;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  mimeType?: string;

  @ApiPropertyOptional({ example: 420100 })
  @IsOptional()
  @IsInt()
  @Max(10 * 1024 * 1024)
  sizeBytes?: number;
}

export class SignedUploadResponseDto {
  @ApiProperty()
  cloudName!: string;

  @ApiProperty()
  apiKey!: string;

  @ApiProperty()
  timestamp!: number;

  @ApiProperty()
  signature!: string;

  @ApiProperty()
  folder!: string;

  @ApiProperty()
  deliveryType!: 'upload' | 'authenticated';
}

const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const ALLOWED_MEDIA_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_MEDIA_SIZE_BYTES = 10 * 1024 * 1024;
const MEDIA_ALLOWED_FORMATS = 'jpg,png,webp';

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  signUpload(flowId: string, dto: SignUploadDto): SignedUploadResponseDto {
    if (!ALLOWED_MIME.has(dto.mimeType)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Only JPG, PNG, WebP, or PDF files are accepted.',
      });
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret || cloudName === 'your-cloud-name') {
      throw new ServiceUnavailableException({
        code: 'UPLOADS_NOT_CONFIGURED',
        message: 'Cloudinary upload credentials are not configured yet.',
      });
    }

    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });

    const timestamp = Math.floor(Date.now() / 1000);
    const deliveryType = dto.kind === DocumentKind.RECEIPT ? 'upload' : 'authenticated';
    const folder = `riveflow/${dto.kind.toLowerCase()}/${flowId}`;

    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder, type: deliveryType },
      apiSecret,
    );

    return { cloudName, apiKey, timestamp, signature, folder, deliveryType };
  }

  signMediaUpload(flowId: string, dto: SignFlowMediaUploadDto): SignedUploadResponseDto {
    if (
      !ALLOWED_MEDIA_MIME.has(dto.mimeType) ||
      !Number.isInteger(dto.sizeBytes) ||
      dto.sizeBytes < 1 ||
      dto.sizeBytes > MAX_MEDIA_SIZE_BYTES
    ) {
      throw new BadRequestException({
        code: 'INVALID_MEDIA_UPLOAD',
        message: 'Choose a JPG, PNG, or WebP image smaller than 10 MB.',
      });
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;

    if (!cloudName || !apiKey || !apiSecret || cloudName === 'your-cloud-name') {
      throw new ServiceUnavailableException({
        code: 'UPLOADS_NOT_CONFIGURED',
        message: 'Image uploads are not available right now.',
      });
    }

    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });

    const timestamp = Math.floor(Date.now() / 1000);
    const deliveryType = 'upload';
    const folder = `riveflow/media/${flowId}`;
    const signature = cloudinary.utils.api_sign_request(
      { timestamp, folder, type: deliveryType, allowed_formats: MEDIA_ALLOWED_FORMATS },
      apiSecret,
    );

    return { cloudName, apiKey, timestamp, signature, folder, deliveryType };
  }

  async createRecord(flowId: string, dto: CreateDocumentDto) {
    const flow = await this.prisma.flow.findUniqueOrThrow({ where: { id: flowId } });

    // Medical category defaults proofs to CONTRIBUTORS or REVIEWERS_ONLY (§5.1)
    let visibility = dto.visibility ?? DocumentVisibility.CONTRIBUTORS;
    if (flow.category === FlowCategory.MEDICAL && visibility === DocumentVisibility.PUBLIC) {
      visibility = DocumentVisibility.CONTRIBUTORS;
    }
    if (dto.kind === DocumentKind.ID) {
      visibility = DocumentVisibility.REVIEWERS_ONLY;
    }

    return this.prisma.document.create({
      data: {
        flowId,
        kind: dto.kind,
        cloudinaryId: dto.cloudinaryId,
        visibility,
        mimeType: dto.mimeType,
        sizeBytes: dto.sizeBytes,
      },
    });
  }

  async listForFlow(flowId: string) {
    const docs = await this.prisma.document.findMany({
      where: { flowId },
      orderBy: { createdAt: 'desc' },
    });

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const apiKey = process.env.CLOUDINARY_API_KEY;

    return docs.map((doc) => {
      let signedUrl: string | null = null;
      if (cloudName && apiKey && apiSecret && cloudName !== 'your-cloud-name') {
        cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
        signedUrl = cloudinary.url(doc.cloudinaryId, {
          type: doc.kind === DocumentKind.RECEIPT ? 'upload' : 'authenticated',
          sign_url: true,
          secure: true,
          expires_at: Math.floor(Date.now() / 1000) + 900,
        });
      }
      return { ...doc, signedUrl };
    });
  }
}
