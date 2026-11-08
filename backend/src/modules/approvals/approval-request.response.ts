import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  approval_entity_type,
  approval_status,
} from '../../../generated/prisma/enums.js';

export class ApprovalRequestResponseModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ enum: approval_entity_type })
  type!: approval_entity_type;

  @ApiProperty({ format: 'uuid' })
  referenceId!: string;

  @ApiProperty({ enum: approval_status })
  status!: approval_status;

  @ApiPropertyOptional({ type: String, nullable: true })
  reason!: string | null;

  @ApiProperty({ format: 'uuid' })
  requestedBy!: string;

  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  processedBy!: string | null;

  @ApiProperty({ format: 'date-time' })
  createdAt!: Date;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  processedAt!: Date | null;
}
