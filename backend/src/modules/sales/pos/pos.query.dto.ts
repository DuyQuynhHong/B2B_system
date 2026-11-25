import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { ProductQueryDto } from '../../retail/dto/resource-query.dto.js';

export { OrderQueryDto } from '../../retail/dto/resource-query.dto.js';

export class PosProductQueryDto extends ProductQueryDto {
  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @IsOptional()
  @IsUUID()
  warehouseId?: string;
}
