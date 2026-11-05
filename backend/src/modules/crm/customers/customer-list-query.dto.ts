import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { entity_status } from '../../../../generated/prisma/enums.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';

export class CustomerListQueryDto extends CrmListQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerGroupId?: string;

  @ApiPropertyOptional({ enum: entity_status })
  @IsOptional()
  @IsEnum(entity_status)
  status?: entity_status;
}
