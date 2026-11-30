import { ApiProperty, IntersectionType } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { ComboQueryDto } from '../../retail/dto/resource-query.dto.js';
import { CatalogStockQueryDto } from '../catalog-stock.query.dto.js';

export class ListCombosQueryDto extends IntersectionType(ComboQueryDto, CatalogStockQueryDto) {}

export class ComboAvailabilityQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  warehouseId!: string;
}

export { ComboQueryDto } from '../../retail/dto/resource-query.dto.js';
