import { expect, test } from '@playwright/test';
import { isRecord } from '../../src/lib/api/errors';
import { mapList } from '../../src/lib/mappers';

test('Real backend: pricing and stock checks submit validated forms without writing documents', async ({
  page,
}) => {
  const password = process.env.DEMO_SEED_PASSWORD;

  if (!password) {
    throw new Error('Load the existing demo password into the test process environment.');
  }

  const login = await page.request.post('/api/backend/auth/login', {
    data: { username: 'demo.sales01', password },
  });

  expect(login.status()).toBe(200);

  try {
    const references: Record<string, string> = {};

    for (const endpoint of ['customers', 'products']) {
      const response = await page.request.get(
        `/api/backend/${endpoint}?status=ACTIVE&page=1&limit=1`,
      );
      const payload: unknown = await response.json();

      expect(response.status()).toBe(200);
      expect(isRecord(payload)).toBeTruthy();

      if (isRecord(payload)) {
        references[endpoint] = String(
          mapList({ success: true, data: payload.data }).rows[0]?.id ?? '',
        );
      }

      expect(references[endpoint]).toBeTruthy();
    }

    for (const key of ['pricing-resolve', 'check-availability']) {
      await page.goto(`/workspace/${key}`);
      await page.getByRole('button', { name: 'Nhập dữ liệu kiểm tra', exact: true }).click();
      const dialog = page.getByRole('dialog');

      if (key === 'pricing-resolve') {
        await dialog
          .locator('.form-grid')
          .first()
          .getByRole('button', { name: 'Nhập UUID trực tiếp' })
          .click();
        await dialog.getByLabel('Khách hàng', { exact: false }).fill(references.customers ?? '');
      }

      await dialog.getByRole('button', { name: 'Thêm dòng', exact: true }).click();
      const line = dialog.locator('.line-editor-row').first();

      await line.getByRole('button', { name: 'Nhập UUID trực tiếp' }).click();
      await line.getByLabel('Sản phẩm', { exact: false }).fill(references.products ?? '');
      await line.getByLabel('Số lượng', { exact: false }).fill('1.000');
      const endpoint =
        key === 'pricing-resolve' ? 'pricing/resolve' : 'inventory/check-availability';
      const pending = page.waitForResponse(
        (response) => new URL(response.url()).pathname === `/api/backend/${endpoint}`,
      );

      await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
      const response = await pending;

      expect(response.status()).toBe(200);
      await expect(dialog).not.toBeVisible();
      await expect(page.locator('.data-table tbody tr')).toHaveCount(1);
      await expect(page.locator('.error-block')).toHaveCount(0);
    }
  } finally {
    await page.request.post('/api/backend/auth/logout');
  }
});
