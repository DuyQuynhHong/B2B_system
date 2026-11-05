import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { CustomerGroupsController } from './customer-groups/customer-groups.controller.js';
import { CustomerGroupsService } from './customer-groups/customer-groups.service.js';
import { CustomerGroupsRepository } from './customer-groups/customer-groups.repository.js';
import { PositionsController } from './positions/positions.controller.js';
import { PositionsService } from './positions/positions.service.js';
import { PositionsRepository } from './positions/positions.repository.js';
import { CustomersController } from './customers/customers.controller.js';
import { CustomersService } from './customers/customers.service.js';
import { CustomersRepository } from './customers/customers.repository.js';
import { ContactsController } from './contacts/contacts.controller.js';
import { ContactsService } from './contacts/contacts.service.js';
import { ContactsRepository } from './contacts/contacts.repository.js';
import { AddressesController } from './addresses/addresses.controller.js';
import { AddressesService } from './addresses/addresses.service.js';
import { AddressesRepository } from './addresses/addresses.repository.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    CustomerGroupsController,
    PositionsController,
    CustomersController,
    ContactsController,
    AddressesController,
  ],
  providers: [
    CustomerGroupsRepository,
    CustomerGroupsService,
    PositionsRepository,
    PositionsService,
    CustomersRepository,
    CustomersService,
    ContactsRepository,
    ContactsService,
    AddressesRepository,
    AddressesService,
  ],
})
export class CrmModule {}
