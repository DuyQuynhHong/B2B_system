import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstValueFrom, of } from 'rxjs';
import { ApiResponseInterceptor } from './api-response.interceptor.js';
import { paginate } from './paginated-result.js';

test('paginated results keep meta alongside data', async () => {
  const interceptor = new ApiResponseInterceptor();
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
  const interceptor = new ApiResponseInterceptor();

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
