import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { IsIn, IsUUID, ValidateIf } from 'class-validator';
import { QueryFiltersDto, ReportScopeQueryDto } from '../../../common/dto/query.dto.js';
import { InventoryTransactionQueryDto } from '../../retail/dto/resource-query.dto.js';

export class InventoryMovementsReportQueryDto extends InventoryTransactionQueryDto {}

export class InventoryValuationQueryDto extends PickType(QueryFiltersDto, [
  'branchId',
  'warehouseId',
  'productId',
  'to',
] as const) {}

export class PurchasesReportQueryDto extends ReportScopeQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsUUID()
  supplierId?: string;
}

export class SalesReportQueryDto extends ReportScopeQueryDto {}

export class ProductPerformanceQueryDto extends ReportScopeQueryDto {
  @ApiPropertyOptional({ enum: ['fast', 'slow'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['fast', 'slow'])
  type?: 'fast' | 'slow';
}
