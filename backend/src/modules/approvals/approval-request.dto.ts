import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import {
  approval_entity_type,
  approval_status,
} from '../../../generated/prisma/enums.js';
import {
  IsTimestamp,
  PageQueryDto,
  trimInput,
} from '../../common/request-validation.js';

export class ApprovalRequestsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: approval_entity_type })
  @IsOptional()
  @IsEnum(approval_entity_type)
  type?: approval_entity_type;

  @ApiPropertyOptional({ enum: approval_status })
  @IsOptional()
  @IsEnum(approval_status)
  status?: approval_status;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  requestedBy?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsTimestamp()
  from?: string;

  @ApiPropertyOptional({ format: 'date-time' })
  @IsOptional()
  @IsTimestamp()
  to?: string;
}

export class ApprovalReasonDto {
  @ApiPropertyOptional({ type: String, maxLength: 2000 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason?: string;
}

export class RejectApprovalDto {
  @ApiProperty({ type: String, maxLength: 2000 })
  @Transform(trimInput)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}
