export { PurchaseQueryDto, SupplierQueryDto } from '../../retail/dto/resource-query.dto.js';

import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class SupplierLedgerQueryDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 10;

  @IsOptional()
  @IsIn(['OPENING', 'PURCHASE', 'PAYMENT'])
  type?: string;
}
