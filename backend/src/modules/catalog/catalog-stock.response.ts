import { ApiProperty } from '@nestjs/swagger';

class CatalogWarehouseStockResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiProperty({ type: 'string' })
  availableQuantity!: string;
}

class CatalogLocationStockResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  branchId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiProperty({ type: 'string' })
  quantity!: string;

  @ApiProperty({ type: 'string' })
  availableQuantity!: string;

  @ApiProperty({ type: () => [CatalogWarehouseStockResponse] })
  warehouses!: CatalogWarehouseStockResponse[];
}

export class CatalogStockLocationsResponse {
  @ApiProperty({ type: 'string' })
  totalQuantity!: string;

  @ApiProperty({ type: 'string' })
  totalAvailable!: string;

  @ApiProperty({ type: () => [CatalogLocationStockResponse] })
  locations!: CatalogLocationStockResponse[];
}
