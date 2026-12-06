import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { ListQueryDto } from '../../../common/dto/query.dto.js';
import { StockTransferQueryDto as BaseTransferQuery } from '../../retail/dto/resource-query.dto.js';

export { InventoryTransactionQueryDto } from '../../retail/dto/resource-query.dto.js';

export class StockTransferQueryDto extends BaseTransferQuery {
  @ApiPropertyOptional({
    enum: ['ISSUE', 'OUTBOUND', 'INBOUND', 'RETURN'],
    description: 'ISSUE lọc cả yêu cầu chuyển hàng và yêu cầu nhận hàng.',
  })
  @IsOptional()
  @IsIn(['ISSUE', 'OUTBOUND', 'INBOUND', 'RETURN'])
  kind?: 'ISSUE' | 'OUTBOUND' | 'INBOUND' | 'RETURN';

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  sourceWarehouseId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  targetWarehouseId?: string;
}

export class TransferSourceStockQueryDto extends ListQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  warehouseId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Nơi nhận khi lập yêu cầu nhận hàng.' })
  @IsOptional()
  @IsUUID()
  targetWarehouseId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  productId?: string;
}
