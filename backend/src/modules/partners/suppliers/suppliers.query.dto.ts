export { PurchaseQueryDto, SupplierQueryDto } from '../../retail/dto/resource-query.dto.js';

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PageQueryDto } from '../../../common/request-validation.js';

export class SupplierLedgerQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ type: Number, default: 10, minimum: 1, maximum: 100 })
  override limit = 10;

  @ApiPropertyOptional({ enum: ['OPENING', 'PURCHASE', 'PAYMENT'] })
  @IsOptional()
  @IsIn(['OPENING', 'PURCHASE', 'PAYMENT'])
  type?: string;
}
