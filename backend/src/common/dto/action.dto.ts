import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsEnum, IsString, MaxLength, ValidateIf } from 'class-validator';
import * as Enums from '../../../generated/prisma/enums.js';

export class EntityStatusUpdateDto {
  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE'], type: 'string' })
  @IsEnum(Enums.EntityStatus)
  status!: Enums.EntityStatus;
}

export class EmptyActionDto {}

export class CancelWithRestockDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  reason?: string;

  @ApiPropertyOptional({ type: 'boolean' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  restock?: boolean;
}

export class OptionalReasonDto {
  @ApiPropertyOptional({ type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @MaxLength(2000)
  reason?: string;
}
