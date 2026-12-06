import { PickType } from '@nestjs/swagger';
import { QueryFiltersDto } from '../../../common/dto/query.dto.js';

export {
  CustomerQueryDto,
  OrderQueryDto,
  SaleReturnQueryDto,
} from '../../retail/dto/resource-query.dto.js';

export class CustomerLocationQueryDto extends PickType(QueryFiltersDto, [
  'branchId',
  'warehouseId',
] as const) {}
