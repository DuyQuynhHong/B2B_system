import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { ListQueryDto } from '../../../common/dto/query.dto.js';
import { StockTransferQueryDto as BaseTransferQuery } from '../../retail/dto/resource-query.dto.js';

export { InventoryTransactionQueryDto } from '../../retail/dto/resource-query.dto.js';

export class StockTransferQueryDto extends BaseTransferQuery {
  @ApiPropertyOptional({ enum: ['OUTBOUND', 'RETURN'] })
  @IsOptional()
  @IsIn(['OUTBOUND', 'RETURN'])
  kind?: 'OUTBOUND' | 'RETURN';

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

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  productId?: string;
}
