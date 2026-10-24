import { HttpStatus, Injectable } from '@nestjs/common';
import { CreateContactDto, UpdateContactDto } from '../shared/crm-base.dto.js';
import { crmError } from '../shared/crm-errors.js';
import { ContactsRepository } from './contacts.repository.js';

@Injectable()
export class ContactsService {
  constructor(private readonly repository: ContactsRepository) { }
  async list(customerId: string) {
    await this.requireCustomer(customerId);
    return this.repository.findByCustomer(customerId);
  }
  async create(customerId: string, dto: CreateContactDto) {
    await this.requireCustomer(customerId);
    return this.repository.create(customerId, dto);
  }
  async update(customerId: string, id: string, dto: UpdateContactDto) {
    const contact = await this.repository.update(customerId, id, dto);
    if (!contact) throw crmError(HttpStatus.NOT_FOUND, 'CONTACT_NOT_FOUND', 'Customer contact not found');
    return contact;
  }
  async remove(customerId: string, id: string) {
    if (!await this.repository.remove(customerId, id)) throw crmError(HttpStatus.NOT_FOUND, 'CONTACT_NOT_FOUND', 'Customer contact not found');
    return { message: 'Customer contact deleted successfully' };
  }
  private async requireCustomer(id: string) {
    if (!await this.repository.customerExists(id))
      throw crmError(HttpStatus.NOT_FOUND, 'CUSTOMER_NOT_FOUND', 'Customer not found');
  }
}
