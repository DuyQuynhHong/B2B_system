import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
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
