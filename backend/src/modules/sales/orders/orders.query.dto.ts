import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { QueryFiltersDto } from '../../../common/dto/query.dto.js';
import { OrderQueryDto as BaseOrderQueryDto } from '../../retail/dto/resource-query.dto.js';

export {
  InventoryTransactionQueryDto,
  PaymentQueryDto,
  SaleReturnQueryDto,
} from '../../retail/dto/resource-query.dto.js';

export class OrderQueryDto extends BaseOrderQueryDto {
  @ApiPropertyOptional({ enum: ['POS', 'PICKUP', 'DELIVERY'] })
  @IsOptional()
  @IsIn(['POS', 'PICKUP', 'DELIVERY'])
  orderType?: 'POS' | 'PICKUP' | 'DELIVERY';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  responsibleId?: string;
}

export class OrderDetailQueryDto extends PickType(QueryFiltersDto, [
  'branchId',
  'warehouseId',
] as const) {
  @ApiPropertyOptional({ enum: ['true'] })
  @IsOptional()
  @IsIn(['true'])
  history?: 'true';
}
