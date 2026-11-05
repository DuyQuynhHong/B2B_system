import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AuthGuard } from '../../common/auth.guard.js';
import { RolesGuard } from '../identity/common/roles.guard.js';
import { AddressesController } from './addresses/addresses.controller.js';
import { AddressesService } from './addresses/addresses.service.js';
import { ContactsController } from './contacts/contacts.controller.js';
import { ContactsService } from './contacts/contacts.service.js';
import { CustomerGroupsController } from './customer-groups/customer-groups.controller.js';
import { CustomerGroupsService } from './customer-groups/customer-groups.service.js';
import { CustomersController } from './customers/customers.controller.js';
import { CustomersService } from './customers/customers.service.js';
import { PositionsController } from './positions/positions.controller.js';
import { PositionsService } from './positions/positions.service.js';

test('CRM Swagger exposes exactly the 20 checklist operations', async () => {
  const module = await Test.createTestingModule({
    controllers: [
      CustomerGroupsController,
      PositionsController,
      CustomersController,
      ContactsController,
      AddressesController,
    ],
    providers: [
      { provide: CustomerGroupsService, useValue: {} },
      { provide: PositionsService, useValue: {} },
      { provide: CustomersService, useValue: {} },
      { provide: ContactsService, useValue: {} },
      { provide: AddressesService, useValue: {} },
    ],
  })
    .overrideGuard(AuthGuard)
    .useValue({ canActivate: () => true })
    .overrideGuard(RolesGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = module.createNestApplication();

  app.setGlobalPrefix('api/v1');
  await app.init();

  try {
    const document = SwaggerModule.createDocument(app, new DocumentBuilder().build());
    const operations = Object.entries(document.paths)
      .flatMap(([path, methods]) =>
        Object.keys(methods ?? {})
          .filter((method) => ['get', 'post', 'patch', 'delete'].includes(method))
          .map((method) => `${method.toUpperCase()} ${path}`),
      )
      .sort();

    assert.deepEqual(operations, [
      'DELETE /api/v1/customers/{customerId}/addresses/{id}',
      'DELETE /api/v1/customers/{customerId}/contacts/{id}',
      'GET /api/v1/customer-groups',
      'GET /api/v1/customers',
      'GET /api/v1/customers/{customerId}/addresses',
      'GET /api/v1/customers/{customerId}/contacts',
      'GET /api/v1/customers/{id}',
      'GET /api/v1/customers/{id}/receivables',
      'GET /api/v1/positions',
      'PATCH /api/v1/customer-groups/{id}',
      'PATCH /api/v1/customers/{customerId}/addresses/{id}',
      'PATCH /api/v1/customers/{customerId}/contacts/{id}',
      'PATCH /api/v1/customers/{id}',
      'PATCH /api/v1/customers/{id}/status',
      'PATCH /api/v1/positions/{id}',
      'POST /api/v1/customer-groups',
      'POST /api/v1/customers',
      'POST /api/v1/customers/{customerId}/addresses',
      'POST /api/v1/customers/{customerId}/contacts',
      'POST /api/v1/positions',
    ]);

    for (const path of ['/api/v1/customer-groups', '/api/v1/customers', '/api/v1/positions']) {
      const parameters = document.paths[path]?.get?.parameters ?? [];

      for (const name of ['page', 'limit']) {
        const parameter = parameters.find((item) => 'name' in item && item.name === name);

        assert.ok(
          parameter && 'schema' in parameter,
          `${path} must expose ${name} as a query parameter`,
        );
        assert.ok(parameter.schema && 'type' in parameter.schema);
        assert.equal(parameter.schema.type, 'number');
      }
    }
  } finally {
    await app.close();
  }
});
