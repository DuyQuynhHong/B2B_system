import { expect, test, type Page } from '@playwright/test';
import { allowed, features } from '../../src/lib/features';
import { isRecord } from '../../src/lib/api/errors';
import { mapList } from '../../src/lib/mappers';
import type { Role } from '../../src/lib/types';

const accounts: { username: string; role: Role }[] = [
  { username: 'demo.admin', role: 'ADMIN' },
  { username: 'demo.manager', role: 'MANAGER' },
  { username: 'demo.sales01', role: 'SALES' },
  { username: 'demo.purchasing01', role: 'PURCHASING' },
  { username: 'demo.warehouse01', role: 'WAREHOUSE' },
  { username: 'demo.delivery01', role: 'DELIVERY' },
  { username: 'demo.accountant01', role: 'ACCOUNTANT' },
];

async function settled(page: Page) {
  await expect(page.locator('.loading-block')).toHaveCount(0);
  await expect(page.locator('.error-block')).toHaveCount(0);
}

test.afterEach(async ({ page }) => {
  const cookies = await page.context().cookies();

  if (cookies.some((cookie) => cookie.name === 'b2b_access')) {
    await page.request.post('/api/backend/auth/logout');
  }
});

for (const account of accounts) {
  test(`Real backend: ${account.role} reads permitted screens and opens forms without saving`, async ({
    page,
  }, testInfo) => {
    const password = process.env.DEMO_SEED_PASSWORD;

    if (!password) {
      throw new Error('Load the existing demo password into the test process environment.');
    }

    const failures: string[] = [];
    const runtimeErrors: string[] = [];
    let screenCount = 0;
    let detailCount = 0;
    let formCount = 0;

    page.on('pageerror', (error) => runtimeErrors.push(error.message));
    page.on('response', (response) => {
      const url = new URL(response.url());

      if (url.pathname.startsWith('/api/backend/') && response.status() >= 400) {
        failures.push(`${response.status()} ${url.pathname}`);
      }
    });
    await page.goto('/login');
    await page.locator('#auth-username').fill(account.username);
    await page.locator('#auth-password').fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).toHaveURL(/\/workspace\//);
    await settled(page);

    let customerId = '';

    if (allowed(features.find((feature) => feature.key === 'customers')?.roles, account.role)) {
      const response = await page.request.get('/api/backend/customers?page=1&limit=1');
      const payload: unknown = await response.json();

      expect(response.status()).toBe(200);

      if (isRecord(payload)) {
        customerId = String(mapList({ success: true, data: payload.data }).rows[0]?.id ?? '');
      }
    }

    for (const feature of features.filter((entry) => allowed(entry.roles, account.role))) {
      await test.step(feature.key, async () => {
        const nested = feature.endpoint.includes('{customerId}');

        if (nested && !customerId) {
          throw new Error('A customer fixture is required for nested CRM screens.');
        }

        const endpoint = feature.endpoint.replace('{customerId}', customerId);
        const suffix = nested ? `?customerId=${encodeURIComponent(customerId)}` : '';
        const route = `/workspace/${feature.key}`;
        const pending = feature.tool
          ? undefined
          : page.waitForResponse(
              (response) => new URL(response.url()).pathname === `/api/backend/${endpoint}`,
            );

        await page.goto(route + suffix);
        await expect(
          page.getByRole('heading', { level: 1, name: feature.title, exact: true }),
        ).toBeVisible();
        const response = await pending;
        let firstId = '';

        if (response) {
          expect(response.status(), `${account.role} ${endpoint}`).toBe(200);
          const payload: unknown = await response.json();

          expect(isRecord(payload) && payload.success === true).toBeTruthy();

          if (isRecord(payload)) {
            firstId = String(mapList({ success: true, data: payload.data }).rows[0]?.id ?? '');
          }
        }

        await settled(page);
        screenCount++;

        if (!feature.tool && allowed(feature.createRoles, account.role)) {
          await page.getByRole('button', { name: `Tạo ${feature.singular}`, exact: true }).click();
          const dialog = page.getByRole('dialog');

          await expect(dialog).toBeVisible();
          await settled(page);
          await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
          await expect(dialog).not.toBeVisible();
          formCount++;
        }

        if (feature.detail && firstId) {
          await page.locator('.data-table tbody .record-link').first().click();
          await expect(page).toHaveURL(`${route}/${encodeURIComponent(firstId)}${suffix}`);
          await expect(page.locator('.detail-container')).toBeVisible();
          await settled(page);
          detailCount++;

          if (account.role === 'SALES' && feature.key === 'sales-orders') {
            await page.screenshot({
              path: testInfo.outputPath('real-order-desktop.png'),
              fullPage: true,
            });
            await page.setViewportSize({ width: 375, height: 812 });
            const contentWidth = await page.evaluate(() => document.documentElement.scrollWidth);

            expect(contentWidth).toBeLessThanOrEqual(375);
            await page.screenshot({
              path: testInfo.outputPath('real-order-mobile.png'),
              fullPage: true,
            });
            await page.setViewportSize({ width: 1440, height: 1000 });
          }
        }
      });
    }

    expect(failures).toEqual([]);
    expect(runtimeErrors).toEqual([]);
    await testInfo.attach('coverage', {
      body: JSON.stringify({ role: account.role, screenCount, detailCount, formCount }),
      contentType: 'application/json',
    });
    const logout = await page.request.post('/api/backend/auth/logout');

    expect(logout.status()).toBe(200);
  });
}
