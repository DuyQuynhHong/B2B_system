import { Injectable } from '@nestjs/common';
import { paginate } from '../../../common/paginated-result.js';
import { CreateCustomerDto, UpdateCustomerDto } from '../shared/crm-base.dto.js';
import { CustomerListQueryDto } from './customer-list-query.dto.js';
import { CustomersRepository } from './customers.repository.js';
import { customerError } from './customers.errors.js';

@Injectable()
export class CustomersService {
  constructor(private readonly repository: CustomersRepository) {}

  async list(query: CustomerListQueryDto) {
    const { rows, total } = await this.repository.findPage(query);

    return paginate(rows, total, query.page, query.limit);
  }

  async detail(id: string) {
    const customer = await this.repository.findDetail(id);

    if (!customer) {
      throw customerError('CUSTOMER_NOT_FOUND');
    }

    return customer;
  }

  create(dto: CreateCustomerDto) {
    return this.repository.create(dto);
  }

  update(id: string, dto: UpdateCustomerDto) {
    return this.repository.update(id, dto);
  }

  setStatus(id: string, status: 'ACTIVE' | 'INACTIVE') {
    return this.repository.setStatus(id, status);
  }

  async receivables(id: string) {
    const receivables = await this.repository.getReceivables(id);

    if (!receivables) {
      throw customerError('CUSTOMER_NOT_FOUND');
    }

    return receivables;
  }
}
