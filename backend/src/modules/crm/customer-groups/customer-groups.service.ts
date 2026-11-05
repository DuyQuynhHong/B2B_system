import { Injectable } from '@nestjs/common';
import { paginate } from '../../../common/paginated-result.js';
import { CreateCustomerGroupDto, UpdateCustomerGroupDto } from '../shared/crm-base.dto.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';
import { CustomerGroupsRepository } from './customer-groups.repository.js';

@Injectable()
export class CustomerGroupsService {
  constructor(private readonly repository: CustomerGroupsRepository) {}

  async list(query: CrmListQueryDto) {
    const { rows, total } = await this.repository.findPage(query);

    return paginate(rows, total, query.page, query.limit);
  }

  create(dto: CreateCustomerGroupDto) {
    return this.repository.create(dto);
  }

  update(id: string, dto: UpdateCustomerGroupDto) {
    return this.repository.update(id, dto);
  }
}
