import { Injectable } from '@nestjs/common';
import { CreateAddressDto, UpdateAddressDto } from '../shared/crm-base.dto.js';
import { AddressesRepository } from './addresses.repository.js';
import { addressError } from './addresses.errors.js';

@Injectable()
export class AddressesService {
  constructor(private readonly repository: AddressesRepository) {}

  async list(customerId: string) {
    await this.requireCustomer(customerId);

    return this.repository.findByCustomer(customerId);
  }

  async create(customerId: string, dto: CreateAddressDto) {
    await this.requireCustomer(customerId);

    return this.repository.create(customerId, dto);
  }

  async update(customerId: string, id: string, dto: UpdateAddressDto) {
    const address = await this.repository.update(customerId, id, dto);

    if (!address) {
      throw addressError('ADDRESS_NOT_FOUND');
    }

    return address;
  }

  async remove(customerId: string, id: string) {
    if (!(await this.repository.remove(customerId, id))) {
      throw addressError('ADDRESS_NOT_FOUND');
    }

    return { message: 'Customer address deleted successfully' };
  }

  private async requireCustomer(id: string) {
    if (!(await this.repository.customerExists(id))) {
      throw addressError('CUSTOMER_NOT_FOUND');
    }
  }
}
