import { Injectable } from '@nestjs/common';
import { paginate } from '../../../common/paginated-result.js';
import { NamedDto, UpdatePositionDto } from '../shared/crm-base.dto.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';
import { PositionsRepository } from './positions.repository.js';

@Injectable()
export class PositionsService {
  constructor(private readonly repository: PositionsRepository) {}

  async list(query: CrmListQueryDto) {
    const { rows, total } = await this.repository.findPage(query);

    return paginate(rows, total, query.page, query.limit);
  }

  create(dto: NamedDto) {
    return this.repository.create(dto);
  }

  update(id: string, dto: UpdatePositionDto) {
    return this.repository.update(id, dto);
  }
}
