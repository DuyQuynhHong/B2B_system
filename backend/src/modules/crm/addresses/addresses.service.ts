import { HttpStatus, Injectable } from '@nestjs/common';
import { CreateAddressDto, UpdateAddressDto } from '../shared/crm-base.dto.js';
import { crmError } from '../shared/crm-errors.js';
import { AddressesRepository } from './addresses.repository.js';

@Injectable()
export class AddressesService {
  constructor(private readonly repository: AddressesRepository) { }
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
    if (!address) throw crmError(HttpStatus.NOT_FOUND, 'ADDRESS_NOT_FOUND', 'Customer address not found');
    return address;
  }
  async remove(customerId: string, id: string) {
    if (!await this.repository.remove(customerId, id)) throw crmError(HttpStatus.NOT_FOUND, 'ADDRESS_NOT_FOUND', 'Customer address not found');
    return { message: 'Customer address deleted successfully' };
  }
  private async requireCustomer(id: string) {
    if (!await this.repository.customerExists(id)) throw crmError(HttpStatus.NOT_FOUND, 'CUSTOMER_NOT_FOUND', 'Customer not found');
  }
}
