import { Injectable } from '@nestjs/common';
import { CreateContactDto, UpdateContactDto } from '../shared/crm-base.dto.js';
import { ContactsRepository } from './contacts.repository.js';
import { contactError } from './contacts.errors.js';

@Injectable()
export class ContactsService {
  constructor(private readonly repository: ContactsRepository) {}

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

    if (!contact) {
      throw contactError('CONTACT_NOT_FOUND');
    }

    return contact;
  }

  async remove(customerId: string, id: string) {
    if (!(await this.repository.remove(customerId, id))) {
      throw contactError('CONTACT_NOT_FOUND');
    }

    return { message: 'Customer contact deleted successfully' };
  }

  private async requireCustomer(id: string) {
    if (!(await this.repository.customerExists(id))) {
      throw contactError('CUSTOMER_NOT_FOUND');
    }
  }
}
