import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { ValidateIf } from 'class-validator';
import { QueryFiltersDto } from '../../../common/dto/query.dto.js';
import { IsDecimalAmount } from '../../../common/dto/validation.decorators.js';

export class SettlementPreviewQueryDto extends PickType(QueryFiltersDto, [
  'branchId',
  'from',
  'to',
] as const) {
  @ApiPropertyOptional({})
  @ValidateIf((_object, value) => value !== undefined)
  @IsDecimalAmount()
  openingCash?: string;
}

export class TodaySettlementsQueryDto extends PickType(QueryFiltersDto, ['branchId'] as const) {}

export { CashSettlementQueryDto } from '../../retail/dto/resource-query.dto.js';
