import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { RoleQueryDto as BaseRoleQueryDto } from '../../retail/dto/resource-query.dto.js';

export { PermissionQueryDto } from '../../retail/dto/resource-query.dto.js';

export class RoleQueryDto extends BaseRoleQueryDto {
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  includeSummary?: string;
}
