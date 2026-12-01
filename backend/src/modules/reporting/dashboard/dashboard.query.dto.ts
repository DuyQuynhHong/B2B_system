import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { IsIn, ValidateIf } from 'class-validator';
import { QueryFiltersDto, ReportScopeQueryDto } from '../../../common/dto/query.dto.js';

export class SalesReportQueryDto extends ReportScopeQueryDto {}

export class RevenueChartQueryDto extends ReportScopeQueryDto {
  @ApiPropertyOptional({ enum: ['day', 'hour'], default: 'day' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['day', 'hour'])
  granularity?: 'day' | 'hour';
}

export class InventoryAlertsQueryDto extends PickType(QueryFiltersDto, [
  'branchId',
  'warehouseId',
  'productId',
] as const) {}

export class ProductPerformanceQueryDto extends ReportScopeQueryDto {
  @ApiPropertyOptional({ enum: ['fast', 'slow'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['fast', 'slow'])
  type?: 'fast' | 'slow';
}

export { OrderQueryDto } from '../../retail/dto/resource-query.dto.js';
