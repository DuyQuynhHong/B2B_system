import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstValueFrom, of } from 'rxjs';
import { ApiResponseInterceptor } from './api-response.interceptor.js';
import { paginate } from './paginated-result.js';
import { DataVisibilityService } from './authorization/data-visibility.service.js';

test('paginated results keep meta alongside data', async () => {
  const interceptor = new ApiResponseInterceptor(new DataVisibilityService());
  const result = await firstValueFrom(
    interceptor.intercept({} as never, {
      handle: () => of(paginate([{ id: 'a' }], 21, 2, 10)),
    }),
  );

  assert.deepEqual(result, {
    success: true,
    data: [{ id: 'a' }],
    meta: { page: 2, limit: 10, total: 21, totalPages: 3 },
  });
});

test('message-only results use the message envelope while data containing a message stays data', async () => {
  const interceptor = new ApiResponseInterceptor(new DataVisibilityService());

  for (const value of [{ message: 'Saved' }, { id: 'record', message: 'Note' }, []]) {
    const result = await firstValueFrom(
      interceptor.intercept({} as never, { handle: () => of(value) }),
    );

    assert.deepEqual(
      result,
      'message' in value && !('id' in value)
        ? { success: true, message: 'Saved' }
        : { success: true, data: value },
    );
  }
});

test('visibility removes nested costs and secrets while keeping exact scalar values', () => {
  const visibility = new DataVisibilityService();
  const recordedAt = new Date('2026-11-21T00:00:00.000Z');
  const value = {
    sellingPrice: '100000.0000',
    purchasePrice: '40000.0000',
    passwordHash: 'never expose',
    recordedAt,
    items: [{ costPrice: '40000', grossProfit: '60000', quantity: '1.0000' }],
  };

  assert.deepEqual(visibility.project(value, []), {
    sellingPrice: '100000.0000',
    recordedAt,
    items: [{ quantity: '1.0000' }],
  });
  assert.deepEqual(visibility.project(value, ['data.cost.read']), {
    sellingPrice: '100000.0000',
    purchasePrice: '40000.0000',
    recordedAt,
    items: [{ costPrice: '40000', quantity: '1.0000' }],
  });
  assert.equal(
    'passwordHash' in visibility.project(value, ['data.cost.read', 'data.profit.read']),
    false,
  );
  assert.equal(value.items[0]!.grossProfit, '60000');

  class ProductView {
    purchasePrice = '40000';

    sellingPrice = '100000';
  }

  assert.deepEqual(visibility.project(new ProductView(), []), { sellingPrice: '100000' });
});
