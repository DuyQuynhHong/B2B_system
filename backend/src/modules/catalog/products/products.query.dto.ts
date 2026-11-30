import { IntersectionType } from '@nestjs/swagger';
import { ProductQueryDto } from '../../retail/dto/resource-query.dto.js';
import { CatalogStockQueryDto } from '../catalog-stock.query.dto.js';

export {
  InventoryQueryDto,
  InventoryTransactionQueryDto,
  ProductQueryDto,
} from '../../retail/dto/resource-query.dto.js';

export class ListProductsQueryDto extends IntersectionType(ProductQueryDto, CatalogStockQueryDto) {}
