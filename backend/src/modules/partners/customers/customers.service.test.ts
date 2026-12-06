import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ValidationPipe } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PaginatedResult, paginate } from '../../../common/paginated-result.js';
import type { Principal } from '../../retail/retail.types.js';
import { CustomersService } from './customers.service.js';
import { CreateCustomerDto, UpdateCustomerDto } from './customers.dto.js';

const principal: Principal = {
  sessionId: 'session',
  userId: 'user',
  businessId: 'business',
  branchId: null,
  permissions: [],
};

function setup(orderCount = 0) {
  const calls: { name: string; args: unknown }[] = [];
  const transaction = {
    order: {
      count: async (args: unknown) => {
        calls.push({ name: 'count', args });

        return orderCount;
      },
      groupBy: async (args: { _sum?: unknown }) => {
        calls.push({ name: 'orders', args });

        return args._sum
          ? [{ customerId: 'customer', _sum: { totalAmount: '150000.0000' } }]
          : [{ customerId: 'customer', _count: { _all: 2 } }];
      },
    },
    customer: {
      deleteMany: async (args: unknown) => {
        calls.push({ name: 'delete', args });

        return { count: 1 };
      },
    },
  };
  const core = {
    get: async (_model: string, id: string) => {
      calls.push({ name: 'get', args: id });

      return { id, homeBranchId: 'branch-one' };
    },
    scope: (_model: string, actor: Principal) => ({
      businessId: actor.businessId,
      ...(actor.branchId ? { branchId: actor.branchId } : {}),
    }),
    list: async (_model: string, _principal: unknown, query: unknown, extra: unknown) => {
      calls.push({ name: 'list', args: { query, extra } });

      return paginate([{ id: 'customer', name: 'Test' }, { id: 'zero' }], 2, 1, 10);
    },
  };
  const transactions = {
    run: async (
      actor: Principal,
      input: unknown,
      _options: unknown,
      action: (context: unknown, tx: unknown) => Promise<unknown>,
    ) => action({ principal: actor, ...(input as object) }, transaction),
  };
  const service = new CustomersService(
    {} as never,
    transactions as never,
    core as never,
    {} as never,
  );

  return { service, calls };
}

test('customer list preserves pagination envelope and includes actual spending and order count', async () => {
  const { service } = setup();
  const result = await service.listCustomers(principal, { page: 1, limit: 10 });

  assert.ok(result instanceof PaginatedResult);
  assert.equal(result.data[0]?.totalSpent, 150000);
  assert.equal(result.data[0]?.orderCount, 2);
  assert.equal(result.data[1]?.totalSpent, 0);
  assert.equal(result.meta.total, 2);
});

test('spending filters include customers with no orders at zero and preserve gender filter', async () => {
  const { service, calls } = setup();

  await service.listCustomers(principal, {
    page: 1,
    limit: 10,
    gender: 'FEMALE',
    minSpent: '0',
    maxSpent: '0',
  });
  const call = calls.find((item) => item.name === 'list');

  assert.deepEqual(call?.args, {
    query: { page: 1, limit: 10 },
    extra: { gender: 'FEMALE', OR: [{ id: { in: [] } }, { id: { notIn: ['customer'] } }] },
  });
});

test('invalid spending range is rejected', async () => {
  const { service } = setup();

  await assert.rejects(
    service.listCustomers(principal, { page: 1, limit: 10, minSpent: '100', maxSpent: '10' }),
  );
});

test('customer list and spending calculations use the selected branch', async () => {
  const { service, calls } = setup();

  await service.listCustomers(principal, { page: 1, limit: 10, branchId: 'branch-one' });

  assert.deepEqual(calls.find((item) => item.name === 'list')?.args, {
    query: { page: 1, limit: 10 },
    extra: { homeBranchId: 'branch-one' },
  });
  assert.deepEqual(calls.find((item) => item.name === 'orders')?.args, {
    by: ['customerId'],
    where: { businessId: 'business', branchId: 'branch-one' },
    _count: { _all: true },
  });
  await assert.rejects(service.getCustomer(principal, 'customer', { branchId: 'branch-two' }));
  assert.throws(() =>
    service.listCustomers(principal, { page: 1, limit: 10, warehouseId: 'warehouse' }),
  );
  assert.throws(() =>
    service.listCustomers(
      { ...principal, branchId: 'branch-one' },
      { page: 1, limit: 10, branchId: 'branch-two' },
    ),
  );
});

test('deleting a customer with orders is rejected without removing the customer', async () => {
  const { service, calls } = setup(1);

  await assert.rejects(service.deleteCustomer(principal, 'customer'));
  assert.equal(
    calls.some((item) => item.name === 'delete'),
    false,
  );
});

test('customer deletion checks ownership and restricts deletion to the current business', async () => {
  const { service, calls } = setup();

  assert.deepEqual(await service.deleteCustomer(principal, 'customer'), { deleted: true });
  assert.equal(calls[0]?.name, 'get');
  assert.deepEqual(calls.find((item) => item.name === 'delete')?.args, {
    where: { id: 'customer', businessId: 'business' },
  });
});

test('profile validation accepts optional fields and rejects invalid gender and calendar dates', async () => {
  const valid = plainToInstance(CreateCustomerDto, {
    name: 'Test',
    gender: 'FEMALE',
    birthDate: '2000-02-29',
  });

  assert.equal((await validate(valid)).length, 0);
  const invalid = plainToInstance(CreateCustomerDto, {
    name: 'Test',
    gender: 'unknown',
    birthDate: '2001-02-29',
  });
  const errors = await validate(invalid);

  assert.ok(errors.some((error) => error.property === 'gender'));
  assert.ok(errors.some((error) => error.property === 'birthDate'));
});

test('customer form payloads pass the strict HTTP whitelist for create and update', async () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    transformOptions: { enableImplicitConversion: false },
  });

  for (const profile of [
    { gender: null, birthDate: null },
    { gender: 'FEMALE', birthDate: '2000-02-29' },
  ]) {
    const payload = {
      name: 'Khách hàng kiểm thử',
      phone: null,
      email: null,
      address: null,
      ...profile,
    };

    for (const metatype of [CreateCustomerDto, UpdateCustomerDto]) {
      const result = await pipe.transform(payload, { type: 'body', metatype });

      assert.equal(result.gender, profile.gender);
      assert.equal(result.birthDate, profile.birthDate);
      assert.equal(result.name, payload.name);
    }
  }

  await assert.rejects(
    pipe.transform(
      { name: 'Test', unsupportedField: true },
      { type: 'body', metatype: CreateCustomerDto },
    ),
  );
});
