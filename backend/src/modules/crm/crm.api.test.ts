import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiResponseInterceptor } from '../../common/api-response.interceptor.js';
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

interface Call {
  service: string;
  method: string;
  args: unknown[];
}
const id = '11111111-1111-4111-8111-111111111111';
const childId = '22222222-2222-4222-8222-222222222222';

test('all 20 CRM APIs validate requests and forward route, query and body values', async () => {
  const calls: Call[] = [];
  const result = { marker: 'crm-result' };
  const mock = (service: string, methods: string[]) =>
    Object.fromEntries(
      methods.map((method) => [
        method,
        (...args: unknown[]) => {
          calls.push({ service, method, args });

          return result;
        },
      ]),
    );
  const module = await Test.createTestingModule({
    controllers: [
      CustomerGroupsController,
      PositionsController,
      CustomersController,
      ContactsController,
      AddressesController,
    ],
    providers: [
      { provide: CustomerGroupsService, useValue: mock('groups', ['list', 'create', 'update']) },
      { provide: PositionsService, useValue: mock('positions', ['list', 'create', 'update']) },
      {
        provide: CustomersService,
        useValue: mock('customers', [
          'list',
          'detail',
          'create',
          'update',
          'setStatus',
          'receivables',
        ]),
      },
      {
        provide: ContactsService,
        useValue: mock('contacts', ['list', 'create', 'update', 'remove']),
      },
      {
        provide: AddressesService,
        useValue: mock('addresses', ['list', 'create', 'update', 'remove']),
      },
    ],
  })
    .overrideGuard(AuthGuard)
    .useValue({ canActivate: () => true })
    .overrideGuard(RolesGuard)
    .useValue({ canActivate: () => true })
    .compile();
  const app = module.createNestApplication();

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api/v1`;
  const invoke = async (method: string, path: string, body?: object) =>
    fetch(base + path, {
      method,
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

  try {
    const cases: Array<[string, string, object | undefined, string, string, unknown[]]> = [
      [
        'GET',
        '/customer-groups?page=2&limit=10&keyword=vip',
        undefined,
        'groups',
        'list',
        [{ page: 2, limit: 10, keyword: 'vip' }],
      ],
      [
        'POST',
        '/customer-groups',
        { name: 'VIP', description: 'Priority' },
        'groups',
        'create',
        [{ name: 'VIP', description: 'Priority' }],
      ],
      [
        'PATCH',
        `/customer-groups/${id}`,
        { name: 'Gold' },
        'groups',
        'update',
        [id, { name: 'Gold' }],
      ],
      [
        'GET',
        '/positions?page=1&limit=20',
        undefined,
        'positions',
        'list',
        [{ page: 1, limit: 20 }],
      ],
      ['POST', '/positions', { name: 'Director' }, 'positions', 'create', [{ name: 'Director' }]],
      [
        'PATCH',
        `/positions/${id}`,
        { name: 'Manager' },
        'positions',
        'update',
        [id, { name: 'Manager' }],
      ],
      [
        'GET',
        `/customers?page=1&limit=20&customerGroupId=${id}&status=ACTIVE`,
        undefined,
        'customers',
        'list',
        [{ page: 1, limit: 20, customerGroupId: id, status: 'ACTIVE' }],
      ],
      ['GET', `/customers/${id}`, undefined, 'customers', 'detail', [id]],
      [
        'POST',
        '/customers',
        { code: 'CUS001', name: 'Acme' },
        'customers',
        'create',
        [{ code: 'CUS001', name: 'Acme' }],
      ],
      [
        'PATCH',
        `/customers/${id}`,
        { name: 'Acme Vietnam' },
        'customers',
        'update',
        [id, { name: 'Acme Vietnam' }],
      ],
      [
        'PATCH',
        `/customers/${id}/status`,
        { status: 'INACTIVE' },
        'customers',
        'setStatus',
        [id, 'INACTIVE'],
      ],
      ['GET', `/customers/${id}/receivables`, undefined, 'customers', 'receivables', [id]],
      ['GET', `/customers/${id}/contacts`, undefined, 'contacts', 'list', [id]],
      [
        'POST',
        `/customers/${id}/contacts`,
        { name: 'Jane', isPrimary: true },
        'contacts',
        'create',
        [id, { name: 'Jane', isPrimary: true }],
      ],
      [
        'PATCH',
        `/customers/${id}/contacts/${childId}`,
        { name: 'John' },
        'contacts',
        'update',
        [id, childId, { name: 'John' }],
      ],
      [
        'DELETE',
        `/customers/${id}/contacts/${childId}`,
        undefined,
        'contacts',
        'remove',
        [id, childId],
      ],
      ['GET', `/customers/${id}/addresses`, undefined, 'addresses', 'list', [id]],
      [
        'POST',
        `/customers/${id}/addresses`,
        { address: '1 Main St', isDefault: true },
        'addresses',
        'create',
        [id, { address: '1 Main St', isDefault: true }],
      ],
      [
        'PATCH',
        `/customers/${id}/addresses/${childId}`,
        { province: 'Hanoi' },
        'addresses',
        'update',
        [id, childId, { province: 'Hanoi' }],
      ],
      [
        'DELETE',
        `/customers/${id}/addresses/${childId}`,
        undefined,
        'addresses',
        'remove',
        [id, childId],
      ],
    ];

    for (const [httpMethod, path, body, service, method, args] of cases) {
      const response = await invoke(httpMethod, path, body);

      assert.ok(response.ok, `${httpMethod} ${path} returned ${response.status}`);
      assert.deepEqual(await response.json(), { success: true, data: result });
      assert.deepEqual(JSON.parse(JSON.stringify(calls.at(-1))), { service, method, args });
    }

    assert.equal(calls.length, 20);

    const beforeInvalid = calls.length;

    assert.equal((await invoke('GET', '/customers?page=0&limit=101')).status, 400);
    assert.equal(
      (await invoke('POST', '/customers', { code: '', name: 'Acme', unknown: true })).status,
      400,
    );
    assert.equal((await invoke('GET', '/customers/not-a-uuid')).status, 400);
    assert.equal(calls.length, beforeInvalid, 'invalid requests must not reach CRM services');
  } finally {
    await app.close();
  }
});
