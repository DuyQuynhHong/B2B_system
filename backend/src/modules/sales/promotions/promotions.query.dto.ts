import { IntersectionType, PickType } from '@nestjs/swagger';
import { QueryFiltersDto } from '../../../common/dto/query.dto.js';
import { PageQueryDto } from '../../../common/request-validation.js';

export { PromotionQueryDto } from '../../retail/dto/resource-query.dto.js';

export class PromotionBranchQueryDto extends PickType(QueryFiltersDto, ['branchId'] as const) {}

export class PromotionUsageQueryDto extends IntersectionType(
  PageQueryDto,
  PromotionBranchQueryDto,
) {}
