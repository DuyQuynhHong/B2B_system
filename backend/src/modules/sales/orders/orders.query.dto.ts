import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { OrderQueryDto as BaseOrderQueryDto } from '../../retail/dto/resource-query.dto.js';

export {
  InventoryTransactionQueryDto,
  PaymentQueryDto,
  SaleReturnQueryDto,
} from '../../retail/dto/resource-query.dto.js';

export class OrderQueryDto extends BaseOrderQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  responsibleId?: string;
}
