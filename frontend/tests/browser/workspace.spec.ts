import { test, expect, type Page } from '@playwright/test';
import { isRecord } from '../../src/lib/api/errors';

const orderId = '22222222-2222-4222-8222-222222222222';

async function signIn(page: Page, role = 'SALES') {
  const response = await page.request.post('/api/backend/auth/login', {
    data: { username: role, password: 'TestPassword123' },
  });

  expect(response.ok()).toBeTruthy();
}

test('Login errors stay in the form and successful login hides tokens from browser storage', async ({
  page,
}) => {
  await page.goto('/login');
  await page.locator('#auth-username').fill('SALES');
  await page.locator('#auth-password').fill('wrongpassword');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Tên đăng nhập hoặc mật khẩu không đúng.' }),
  ).toBeVisible();
  await page.locator('#auth-password').fill('TestPassword123');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/workspace\/sales-orders/);
  const cookies = await page.context().cookies();

  expect(
    cookies.filter((cookie) => cookie.name.startsWith('b2b_')).every((cookie) => cookie.httpOnly),
  ).toBeTruthy();
  expect(await page.evaluate(() => document.cookie)).not.toContain('test-access');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('test-access');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('test-refresh');
});

test('Variant B opens a selected order with related tabs and fits desktop and mobile', async ({
  page,
}, testInfo) => {
  await signIn(page);
  await page.goto(`/workspace/sales-orders/${orderId}`);
  await expect(page.getByRole('heading', { name: 'Chi tiết đơn bán' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hóa đơn & số dư' })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path: testInfo.outputPath('desktop.png'), fullPage: true });
  await page.getByRole('tab', { name: 'Đợt giao' }).click();
  await expect(
    page.locator('.detail-container').getByText('DL-TEST', { exact: true }),
  ).toBeVisible();
  await page.getByRole('tab', { name: 'Hóa đơn' }).click();
  await expect(
    page.locator('.detail-container').getByText('INV-TEST', { exact: true }),
  ).toBeVisible();

  for (const width of [375, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 950 });
    const dimensions = await page.evaluate(() => ({
      viewport: innerWidth,
      content: document.documentElement.scrollWidth,
    }));

    expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
  }

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('tab', { name: 'Mặt hàng · 3' }).click();
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Mở menu', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Điều hướng chính' })).toBeVisible();
  await page.getByRole('button', { name: 'Đóng menu', exact: true }).click();
  await expect(page.locator('.workspace-shell')).not.toHaveClass(/mobile-menu-open/);
});

test('Create form keeps API conflict details and values until user fixes them', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/workspace/customers');
  await page.getByRole('button', { name: 'Tạo khách hàng', exact: true }).click();
  const dialog = page.getByRole('dialog');

  await dialog.getByLabel('Mã khách hàng', { exact: false }).fill('CUSTOMER-NEW');
  await dialog.getByLabel('Tên khách hàng', { exact: false }).fill('CONFLICT');
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('CUSTOMER_CODE_TAKEN');
  await expect(dialog.getByLabel('Tên khách hàng', { exact: false })).toHaveValue('CONFLICT');
  await dialog.getByLabel('Tên khách hàng', { exact: false }).fill('Khách hàng thử nghiệm');
  await dialog.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(dialog).not.toBeVisible();
});

test('Catalog permissions and workflow buttons follow exact role rather than ADMIN bypass', async ({
  page,
}) => {
  await signIn(page, 'ADMIN');
  await page.goto(`/workspace/sales-orders/${orderId}`);
  await expect(page.getByRole('heading', { name: 'Chi tiết đơn bán' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo đợt giao', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bổ sung giữ hàng', exact: true })).toHaveCount(0);
  await page.goto('/workspace/products');
  await expect(page.getByRole('button', { name: 'Tạo sản phẩm', exact: true })).toBeVisible();
});

test('Nested contacts never request a nonexistent detail route; preferences persist', async ({
  page,
}) => {
  await signIn(page);
  await page.goto('/workspace/contacts?customerId=33333333-3333-4333-8333-333333333333');
  await page.getByRole('button', { name: 'Nguyễn Minh Anh', exact: true }).click();
  await page.getByRole('button', { name: 'Sửa nháp / thông tin', exact: true }).click();
  await expect(page.getByRole('dialog').getByLabel('Họ tên', { exact: false })).toHaveValue(
    'Nguyễn Minh Anh',
  );
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.getByRole('button', { name: 'Thu gọn menu', exact: true }).click();
  await page.reload();
  await expect(page.locator('.workspace-shell')).toHaveClass(/sidebar-collapsed/);
});

test('Concurrent expired-token requests share refresh rotation, preserve envelope and reject cross-site writes', async ({
  page,
}) => {
  await signIn(page);
  await page
    .context()
    .addCookies([{ name: 'b2b_access', value: 'expired', domain: '127.0.0.1', path: '/' }]);
  const responses = await Promise.all([
    page.request.get('/api/backend/customers'),
    page.request.get('/api/backend/sales-orders'),
  ]);

  for (const response of responses) {
    expect(response.ok()).toBeTruthy();
    const body: unknown = await response.json();

    expect(isRecord(body) && body.success === true).toBeTruthy();
  }

  const crossSite = await page.request.post('/api/backend/customers', {
    headers: { Origin: 'https://other.example.test' },
    data: { name: 'Blocked' },
  });

  expect(crossSite.status()).toBe(403);
  const refresh = await page.request.post('/api/backend/auth/refresh', { data: {} });
  const payload: unknown = await refresh.json();

  expect(JSON.stringify(payload)).not.toContain('test-access');
  expect(JSON.stringify(payload)).not.toContain('test-refresh');
});

test('A successful rotation survives a later network error; temporary refresh outages preserve cookies', async ({
  page,
}) => {
  await signIn(page);
  await page
    .context()
    .addCookies([{ name: 'b2b_access', value: 'expired', domain: '127.0.0.1', path: '/' }]);
  const failure = await page.request.get('/api/backend/__test-fail-after-refresh');

  expect(failure.status()).toBe(502);
  const cookies = await page.context().cookies();

  expect(cookies.find((cookie) => cookie.name === 'b2b_access')?.value).toBe('test-access-SALES');
  expect(cookies.find((cookie) => cookie.name === 'b2b_refresh')?.value).toMatch(
    /^test-refresh-SALES-\d+$/,
  );
  await page.context().clearCookies();
  await page
    .context()
    .addCookies([
      { name: 'b2b_refresh', value: 'test-refresh-unavailable', domain: '127.0.0.1', path: '/' },
    ]);
  const unavailable = await page.request.get('/api/backend/customers');

  expect(unavailable.status()).toBe(503);
  expect(
    (await page.context().cookies()).find((cookie) => cookie.name === 'b2b_refresh')?.value,
  ).toBe('test-refresh-unavailable');
});
