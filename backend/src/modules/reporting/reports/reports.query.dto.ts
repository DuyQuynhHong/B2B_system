import { ApiPropertyOptional, IntersectionType, PickType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateIf } from 'class-validator';
import {
  ListQueryDto,
  QueryFiltersDto,
  ReportScopeQueryDto,
} from '../../../common/dto/query.dto.js';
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

class LedgerPageQueryDto extends IntersectionType(
  ReportScopeQueryDto,
  PickType(ListQueryDto, ['page', 'limit'] as const),
) {}

export class RevenueLedgerQueryDto extends LedgerPageQueryDto {
  @IsOptional()
  @IsIn(['SALE', 'RETURN'])
  type?: 'SALE' | 'RETURN';
}

export class CashLedgerQueryDto extends LedgerPageQueryDto {
  @IsOptional()
  @IsIn(['INCOME', 'EXPENSE'])
  type?: 'INCOME' | 'EXPENSE';

  @IsOptional()
  @IsIn(['sales', 'supplier', 'manual'])
  source?: 'sales' | 'supplier' | 'manual';

  @IsOptional()
  @IsIn(['cash', 'owner', 'bank', 'other'])
  fund?: 'cash' | 'owner' | 'bank' | 'other';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  category?: string;
}

export class ProductPerformanceQueryDto extends ReportScopeQueryDto {
  @ApiPropertyOptional({ enum: ['fast', 'slow'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['fast', 'slow'])
  type?: 'fast' | 'slow';
}
