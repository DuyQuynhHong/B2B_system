import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const backendRoot = path.join(root, 'backend');
const outputRoot = path.join(root, 'docs', 'postman');

function parseEnv(text) {
  const result = {};

  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());

    if (match) {
      result[match[1]] = match[2].replace(/^"(.*)"$/, '$1');
    }
  }

  return result;
}

async function listFiles(directory) {
  const entries = await import('node:fs/promises').then((fs) =>
    fs.readdir(directory, {
      recursive: true,
      withFileTypes: true,
    }),
  );

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.controller.ts'))
    .map((entry) => path.join(directory, entry.parentPath ?? entry.path, entry.name));
}

function getStringLiteral(text) {
  const match = /['"]([^'"]+)['"]/.exec(text);

  return match?.[1] ?? '';
}

function parseControllers(source, fileName) {
  const routes = [];
  const controllerRegex = /@Controller\(([^)]+)\)/g;
  const controllerMatches = [...source.matchAll(controllerRegex)];

  for (let index = 0; index < controllerMatches.length; index += 1) {
    const match = controllerMatches[index];
    const start = match.index;
    const end =
      index + 1 < controllerMatches.length ? controllerMatches[index + 1].index : source.length;
    const block = source.slice(start, end);
    const base = getStringLiteral(match[1]);
    const tagMatch = block.match(/@ApiTags\(([^)]+)\)/);
    const tag = tagMatch
      ? getStringLiteral(tagMatch[1])
      : path.basename(fileName, '.controller.ts');

    for (const methodMatch of block.matchAll(/@(Get|Post|Patch|Put|Delete)\(([^)]*)\)/g)) {
      const method = methodMatch[1].toUpperCase();
      const suffix = getStringLiteral(methodMatch[2]);

      routes.push({
        fileName,
        tag,
        method,
        suffix,
        route: `/api/v1/${[base, suffix].filter(Boolean).join('/')}`,
      });
    }
  }

  return routes;
}

function bodyFor(route) {
  const { method, route: url } = route;

  if (method === 'GET' || method === 'DELETE') {
    return null;
  }

  if (url.includes('/auth/login')) {
    return { username: '{{demoUsername}}', password: '{{demoPassword}}' };
  }

  if (url.includes('/auth/change-password')) {
    return { currentPassword: '{{demoPassword}}', newPassword: 'NewPassword123' };
  }

  if (url.includes('/auth/forgot-password')) {
    return { email: '{{demoEmail}}' };
  }

  if (url.includes('/auth/reset-password/')) {
    return { newPassword: 'NewPassword123' };
  }

  if (url.includes('/auth/logout') || url.includes('/auth/refresh')) {
    return { refreshToken: '{{refreshToken}}' };
  }

  if (url.endsWith('/users') && method === 'POST') {
    return {
      username: 'sales-test',
      password: 'StrongPassword123',
      fullName: 'Nhan Vien Test',
      email: 'sales-test@example.com',
      phone: '0900000000',
      role: 'SALES',
      status: 'ACTIVE',
    };
  }

  if (url.includes('/users/') && url.includes('/status')) {
    return { status: 'LOCKED' };
  }

  if (url.includes('/users/') && method === 'PATCH') {
    return { fullName: 'Nhan Vien Da Cap Nhat', status: 'ACTIVE' };
  }

  if (url.includes('/customer-groups') && method === 'POST') {
    return { name: 'Khách thử nghiệm', description: 'Nhóm khách dùng cho Postman' };
  }

  if (url.includes('/positions') && method === 'POST') {
    return { name: 'Giám đốc mua hàng' };
  }

  if (
    url.includes('/customers') &&
    method === 'POST' &&
    !url.includes('/contacts') &&
    !url.includes('/addresses')
  ) {
    return {
      code: 'CUST-PM',
      name: 'Khách hàng Postman',
      customerGroupId: '{{customerGroupId}}',
      taxCode: '0100000001',
      phone: '0901000001',
      email: 'postman@example.com',
      address: 'Ha Noi',
      status: 'ACTIVE',
    };
  }

  if (url.includes('/customers/') && url.includes('/contacts') && method === 'POST') {
    return {
      fullName: 'Lien he Postman',
      positionId: '{{positionId}}',
      email: 'contact@example.com',
      phone: '0901000002',
      isPrimary: true,
    };
  }

  if (url.includes('/customers/') && url.includes('/addresses') && method === 'POST') {
    return {
      label: 'Trụ sở',
      addressLine: '123 Duong Postman',
      ward: 'Cau Giay',
      district: 'Cau Giay',
      province: 'Ha Noi',
      isDefault: true,
    };
  }

  if (url.includes('/customer-groups/') && method === 'PATCH') {
    return { name: 'Khách thử nghiệm cập nhật' };
  }

  if (url.includes('/positions/') && method === 'PATCH') {
    return { name: 'Trưởng phòng mua hàng' };
  }

  if (url.includes('/product-categories') && method === 'POST') {
    return { name: 'Văn phòng phẩm', description: 'Danh mục Postman' };
  }

  if (url.includes('/product-categories/') && url.includes('/status')) {
    return { status: 'ACTIVE' };
  }

  if (url.includes('/products') && method === 'POST' && !url.includes('/inventory')) {
    return {
      sku: 'PM-PRODUCT-001',
      name: 'San pham Postman',
      categoryId: '{{categoryId}}',
      unit: 'Cái',
      barcode: 'PM-001',
      description: 'Sản phẩm tạo từ collection',
      status: 'ACTIVE',
    };
  }

  if (url.includes('/products/') && url.includes('/status')) {
    return { status: 'ACTIVE' };
  }

  if (url.includes('/suppliers') && method === 'POST') {
    return {
      code: 'SUP-PM',
      name: 'Nhà cung cấp Postman',
      taxCode: '0100000002',
      phone: '0902000001',
      email: 'supplier@example.com',
      address: 'Ha Noi',
      status: 'ACTIVE',
    };
  }

  if (url.includes('/suppliers/') && url.includes('/status')) {
    return { status: 'ACTIVE' };
  }

  if (url.includes('/warehouse') && method === 'PATCH') {
    return { code: 'MAIN', name: 'Kho trung tâm', address: 'Kho demo', status: 'ACTIVE' };
  }

  if (url.includes('/inventory/check-availability')) {
    return { items: [{ productId: '{{productId}}', quantity: '5.000' }] };
  }

  if (url.includes('/import-orders') && url.endsWith('/import-orders') && method === 'POST') {
    return {
      supplierId: '{{supplierId}}',
      orderDate: '2026-11-05',
      expectedDate: '2026-11-10',
      note: 'Nhap hang tu Postman',
      items: [{ productId: '{{productId}}', quantity: '10.000', unitPrice: '82000.0000' }],
    };
  }

  if (url.includes('/product-receipts') && url.endsWith('/product-receipts') && method === 'POST') {
    return {
      importOrderId: '{{importOrderId}}',
      receivedDate: '2026-11-07',
      note: 'Nhap kho tu Postman',
      items: [{ importOrderItemId: '{{importOrderItemId}}', quantity: '10.000', note: null }],
    };
  }

  if (url.includes('/sale-requests') && url.endsWith('/sale-requests') && method === 'POST') {
    return {
      requestedByContactId: '{{contactId}}',
      requestedDate: '2026-11-05',
      note: 'Yêu cầu mua hàng tạo từ Postman',
      items: [{ productId: '{{productId}}', quantity: '5.000', note: null }],
    };
  }

  if (url.includes('/sale-requests/') && /\/(approve|submit)$/.test(url)) {
    return url.includes('/approve') ? { note: 'Da duyet yeu cau' } : {};
  }

  if (url.includes('/sale-requests/') && /\/(reject|cancel)$/.test(url)) {
    return { reason: 'Khong con nhu cau mua hang' };
  }

  if (url.includes('/quotations') && url.endsWith('/quotations') && method === 'POST') {
    return {
      customerId: '{{customerId}}',
      saleRequestId: '{{saleRequestId}}',
      validFrom: '2026-11-05',
      validUntil: '2026-12-05',
      items: [
        {
          productId: '{{productId}}',
          quantity: '5.000',
          discountPercent: '0.00',
          taxPercent: '8.00',
        },
      ],
    };
  }

  if (url.includes('/quotations/') && /\/(send|accept|reject|cancel)$/.test(url)) {
    return /\/(reject|cancel)$/.test(url) ? { reason: 'Khach huy yeu cau thong qua Postman' } : {};
  }

  if (url.includes('/sales-orders') && url.endsWith('/sales-orders') && method === 'POST') {
    return {
      customerId: '{{customerId}}',
      quotationId: '{{quotationId}}',
      shippingAddressId: '{{addressId}}',
      orderDate: '2026-11-05',
      paymentDueDate: '2026-12-05',
    };
  }

  if (url.includes('/sales-orders/') && url.endsWith('/confirm')) {
    return { reservationStrategy: 'FULL_ONLY' };
  }

  if (url.includes('/sales-orders/') && url.endsWith('/cancel')) {
    return { reason: 'Khach huy don qua Postman' };
  }

  if (url.includes('/sales-orders/') && url.endsWith('/deliveries') && method === 'POST') {
    return {
      assignedTo: '{{deliveryUserId}}',
      deliveryDate: '2026-11-07',
      items: [{ saleOrderItemId: '{{salesOrderItemId}}', quantity: '5.000' }],
    };
  }

  if (url.includes('/deliveries/') && url.endsWith('/deliver')) {
    return {
      receivedBy: 'Nguoi nhan Postman',
      deliveredAt: '2026-11-07T09:30:00+07:00',
      note: 'Da giao',
    };
  }

  if (url.includes('/deliveries/') && url.endsWith('/fail')) {
    return { reason: 'Nguoi nhan khong co mat tai dia diem' };
  }

  if (url.includes('/deliveries/') && url.endsWith('/cancel')) {
    return { reason: 'Tam hoan giao hang' };
  }

  if (
    url.includes('/stock-adjustments') &&
    url.endsWith('/stock-adjustments') &&
    method === 'POST'
  ) {
    return {
      reason: 'Kiem ke bo sung',
      items: [{ productId: '{{productId}}', actualQuantity: '10.000' }],
    };
  }

  if (url.includes('/stock-reservations/') && url.endsWith('/release')) {
    return { reason: 'Huy giu hang theo Postman' };
  }

  if (url.includes('/sale-returns') && url.endsWith('/sale-returns') && method === 'POST') {
    return {
      salesOrderId: '{{salesOrderId}}',
      reason: 'Hang tra theo yeu cau khach',
      items: [
        {
          salesOrderItemId: '{{salesOrderItemId}}',
          quantity: '1.000',
          condition: 'RESALABLE',
          note: null,
        },
      ],
    };
  }

  if (url.includes('/sale-returns/') && url.endsWith('/receive')) {
    return {};
  }

  if (url.includes('/approval-requests/') && url.endsWith('/approve')) {
    return { note: 'Da duyet' };
  }

  if (url.includes('/approval-requests/') && /\/(reject|cancel)$/.test(url)) {
    return { reason: 'Thong tin chua du' };
  }

  if (url.includes('/deliveries/') && url.endsWith('/invoices') && method === 'POST') {
    return { invoiceDate: '2026-11-08', dueDate: '2026-12-08' };
  }

  if (url.includes('/invoices/') && method === 'PATCH') {
    return { invoiceDate: '2026-11-08', dueDate: '2026-12-08' };
  }

  if (url.includes('/invoices/') && url.endsWith('/void')) {
    return { reason: 'Lap lai hoa don dung thong tin' };
  }

  if (url.includes('/pricing/resolve')) {
    return {
      customerId: '{{customerId}}',
      priceDate: '2026-11-05',
      items: [{ productId: '{{productId}}', quantity: '5.000' }],
    };
  }

  if (url.includes('/price-lists') && url.endsWith('/items') && method === 'PUT') {
    return { items: [{ productId: '{{productId}}', unitPrice: '82000.0000', status: 'ACTIVE' }] };
  }

  if (url.includes('/discount-policies') && method === 'POST') {
    return {
      code: 'DISC-PM',
      name: 'Chiet khau Postman',
      discountType: 'PERCENTAGE',
      discountValue: '5.00',
      status: 'ACTIVE',
    };
  }

  if (url.includes('/price-lists') && method === 'POST') {
    return { code: 'PL-PM', name: 'Bang gia Postman', validFrom: '2026-11-01', status: 'ACTIVE' };
  }

  if (url.includes('/price-lists/') && url.includes('/status')) {
    return { status: 'ACTIVE' };
  }

  if (url.includes('/discount-policies/') && url.includes('/status')) {
    return { status: 'ACTIVE' };
  }

  if (url.includes('/product-receipts/') && url.endsWith('/cancel')) {
    return { reason: 'Huy phieu nhap Postman' };
  }

  if (url.includes('/import-orders/') && url.endsWith('/cancel')) {
    return { reason: 'Huy don nhap Postman' };
  }

  if (url.includes('/import-orders/') && /\/(submit|approve)$/.test(url)) {
    return { note: 'Action tu Postman' };
  }

  if (url.includes('/stock-adjustments/') && /\/(cancel)$/.test(url)) {
    return { reason: 'Huy phieu kiem ke' };
  }

  if (url.includes('/sale-returns/') && url.endsWith('/cancel')) {
    return { reason: 'Huy phieu tra hang' };
  }

  if (
    /\/(submit-approval|submit|approve|reject|complete|post|issue|prepare|ship|cancel|allocate-stock|receive)$/.test(
      url,
    )
  ) {
    return /cancel|reject|receive|fail/.test(url) ? { reason: 'Thao tac tu Postman' } : {};
  }

  return {};
}

function captureScript(route) {
  const url = route.route;
  const lines = ['const response = pm.response.json();', 'const data = response?.data;', ''];

  if (url.includes('/auth/login')) {
    lines.push(
      "if (data?.accessToken) pm.environment.set('accessToken', data.accessToken);",
      "if (data?.refreshToken) pm.environment.set('refreshToken', data.refreshToken);",
    );
  } else if (url.includes('/auth/refresh')) {
    lines.push(
      "if (data?.accessToken) pm.environment.set('accessToken', data.accessToken);",
      "if (data?.refreshToken) pm.environment.set('refreshToken', data.refreshToken);",
    );
  }

  const captureRules = [
    ['/customer-groups', 'customerGroupId'],
    ['/positions', 'positionId'],
    ['/customers/', 'customerId'],
    ['/contacts', 'contactId'],
    ['/addresses', 'addressId'],
    ['/product-categories', 'categoryId'],
    ['/products', 'productId'],
    ['/suppliers', 'supplierId'],
    ['/import-orders', 'importOrderId'],
    ['/product-receipts', 'productReceiptId'],
    ['/sale-requests', 'saleRequestId'],
    ['/quotations', 'quotationId'],
    ['/sales-orders', 'salesOrderId'],
    ['/deliveries', 'deliveryId'],
    ['/stock-reservations', 'stockReservationId'],
    ['/stock-adjustments', 'stockAdjustmentId'],
    ['/sale-returns', 'saleReturnId'],
    ['/approval-requests', 'approvalRequestId'],
    ['/invoices', 'invoiceId'],
    ['/users', 'userId'],
  ];

  for (const [fragment, variable] of captureRules) {
    if (url.includes(fragment) && route.method === 'GET') {
      lines.push(
        `if (Array.isArray(data) && data[0]?.id) pm.environment.set('${variable}', data[0].id);`,
      );
    }
  }

  if (route.method === 'POST' && dataCaptureId(route)) {
    const variable = dataCaptureId(route);

    lines.push(`if (data?.id) pm.environment.set('${variable}', data.id);`);
  }

  if (url.includes('/import-orders') && route.method === 'POST') {
    lines.push(
      "if (Array.isArray(data?.items) && data.items[0]?.id) pm.environment.set('importOrderItemId', data.items[0].id);",
    );
  }

  if (url.includes('/sales-orders') && route.method === 'POST') {
    lines.push(
      "if (Array.isArray(data?.items) && data.items[0]?.id) pm.environment.set('salesOrderItemId', data.items[0].id);",
    );
  }

  lines.push(
    "pm.test('HTTP response is successful', function () {",
    '  pm.expect(pm.response.code).to.be.within(200, 299);',
    '});',
  );

  return lines.join('\n');
}

function dataCaptureId(route) {
  const url = route.route;

  if (url.includes('/customer-groups')) {
    return 'customerGroupId';
  }

  if (url.includes('/positions')) {
    return 'positionId';
  }

  if (url.includes('/customers')) {
    return 'customerId';
  }

  if (url.includes('/product-categories')) {
    return 'categoryId';
  }

  if (url.includes('/products')) {
    return 'productId';
  }

  if (url.includes('/suppliers')) {
    return 'supplierId';
  }

  if (url.includes('/import-orders')) {
    return 'importOrderId';
  }

  if (url.includes('/product-receipts')) {
    return 'productReceiptId';
  }

  if (url.includes('/sale-requests')) {
    return 'saleRequestId';
  }

  if (url.includes('/quotations')) {
    return 'quotationId';
  }

  if (url.includes('/sales-orders')) {
    return 'salesOrderId';
  }

  if (url.includes('/deliveries')) {
    return 'deliveryId';
  }

  if (url.includes('/stock-adjustments')) {
    return 'stockAdjustmentId';
  }

  if (url.includes('/sale-returns')) {
    return 'saleReturnId';
  }

  if (url.includes('/approval-requests')) {
    return 'approvalRequestId';
  }

  if (url.includes('/invoices')) {
    return 'invoiceId';
  }

  if (url.includes('/users')) {
    return 'userId';
  }

  return null;
}

function authFor(route) {
  if (route.route.includes('/auth/login')) {
    return { type: 'noauth' };
  }

  if (route.route.includes('/auth/forgot-password')) {
    return { type: 'noauth' };
  }

  if (route.route.includes('/auth/reset-password/')) {
    return { type: 'noauth' };
  }

  if (route.route.includes('/auth/refresh')) {
    return { type: 'noauth' };
  }

  if (route.route.startsWith('/api/v1/health')) {
    return { type: 'noauth' };
  }

  return {
    type: 'bearer',
    bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }],
  };
}

function requestName(route) {
  const action = route.route.replace('/api/v1/', '');

  return `${route.method} ${action}`;
}

function makeRequest(route) {
  const body = bodyFor(route);
  const request = {
    name: requestName(route),
    request: {
      auth: authFor(route),
      method: route.method,
      header: body ? [{ key: 'Content-Type', value: 'application/json', type: 'text' }] : [],
      url: {
        raw: `{{baseUrl}}${route.route.replace('/api/v1', '')}`,
        host: ['{{baseUrl}}'],
        path: route.route.replace('/api/v1/', '').split('/'),
      },
      description: `Nguon: ${route.fileName.replaceAll('\\', '/')}\nGroup: ${route.tag}`,
    },
    response: [],
  };

  if (body) {
    request.request.body = {
      mode: 'raw',
      raw: JSON.stringify(body, null, 2),
      options: { raw: { language: 'json' } },
    };
  }

  request.event = [
    {
      listen: 'test',
      script: {
        type: 'text/javascript',
        exec: captureScript(route).split('\n'),
      },
    },
  ];

  return request;
}

function uniqueRoutes(routes) {
  const seen = new Set();

  return routes.filter((route) => {
    const key = `${route.method} ${route.route}`;

    if (seen.has(key)) {
      return false;
    }

    seen.add(key);

    return true;
  });
}

async function findControllers(directory) {
  const fs = await import('node:fs/promises');
  const entries = await fs.readdir(directory, { recursive: true, withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.controller.ts'))
    .map((entry) => path.join(entry.parentPath ?? entry.path ?? directory, entry.name));
}

const flowOrder = [
  'health',
  'auth',
  'identity',
  'crm',
  'catalog',
  'pricing',
  'procurement',
  'inventory',
  'sales',
  'fulfillment',
  'approvals',
  'billing',
  'reporting',
];

const demoEnvText = await readFile(path.join(backendRoot, '.env.demo'), 'utf8');
const demoEnv = parseEnv(demoEnvText);
const backendEnvText = await readFile(path.join(backendRoot, '.env'), 'utf8');
const backendEnv = parseEnv(backendEnvText);

let allRoutes = [];

for (const file of await findControllers(path.join(backendRoot, 'src'))) {
  const source = await readFile(file, 'utf8');
  const relativeFile = path.relative(root, file).replaceAll('\\', '/');

  allRoutes.push(...parseControllers(source, relativeFile));
}

allRoutes = uniqueRoutes(allRoutes);
allRoutes.sort((left, right) => {
  const leftFile = left.fileName.toLowerCase();
  const rightFile = right.fileName.toLowerCase();
  const leftIndex = flowOrder.findIndex(
    (part) =>
      leftFile.includes(`modules/${part}`) ||
      leftFile.includes(`/${part}/`) ||
      leftFile.includes(`/health/`),
  );
  const rightIndex = flowOrder.findIndex(
    (part) =>
      rightFile.includes(`modules/${part}`) ||
      rightFile.includes(`/${part}/`) ||
      rightFile.includes(`/health/`),
  );
  const leftSort = leftIndex === -1 ? 99 : leftIndex;
  const rightSort = rightIndex === -1 ? 99 : rightIndex;

  return (
    leftSort - rightSort ||
    leftFile.localeCompare(rightFile) ||
    left.route.localeCompare(right.route)
  );
});

const grouped = new Map();

for (const route of allRoutes) {
  let folderName = route.tag || path.basename(route.fileName, '.controller.ts');
  const normalizedFile = route.fileName.toLowerName?.() ?? route.fileName.toLowerCase();

  if (normalizedFile.includes('health')) {
    folderName = '01. Health';
  } else if (normalizedFile.includes('identity')) {
    folderName = `02. Identity - ${route.tag}`;
  } else if (normalizedFile.includes('crm')) {
    folderName = '03. CRM';
  } else if (normalizedFile.includes('catalog')) {
    folderName = '04. Catalog';
  } else if (normalizedFile.includes('pricing')) {
    folderName = '05. Pricing';
  } else if (normalizedFile.includes('procurement')) {
    folderName = '06. Procurement';
  } else if (normalizedFile.includes('inventory')) {
    folderName = '07. Warehouse & Inventory';
  } else if (
    normalizedFile.includes('sale-requests') ||
    normalizedFile.includes('quotations') ||
    normalizedFile.includes('sales-orders')
  ) {
    folderName = '08. Sales Flow';
  } else if (normalizedFile.includes('fulfillment')) {
    folderName = '09. Delivery & Return';
  } else if (normalizedFile.includes('approvals')) {
    folderName = '10. Approvals';
  } else if (normalizedFile.includes('billing')) {
    folderName = '11. Billing';
  } else if (normalizedFile.includes('reporting')) {
    folderName = '12. Reports & Dashboard';
  }

  if (!grouped.has(folderName)) {
    grouped.set(folderName, []);
  }

  grouped.get(folderName).push(makeRequest(route));
}

const collection = {
  info: {
    name: 'B2B System - API Flow',
    description:
      'B2B API collection generated from backend/src controllers. Run requests in folder order. Prefix is /api/v1.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  auth: {
    type: 'bearer',
    bearer: [{ key: 'token', value: '{{accessToken}}', type: 'string' }],
  },
  variable: [{ key: 'baseUrl', value: 'http://127.0.0.1:3000/api/v1' }],
  item: [...grouped.entries()].map(([name, item]) => ({ name, item })),
};

const port = backendEnv.PORT || '3000';
const host = (backendEnv.HOST || '127.0.0.1').replaceAll('"', '');

const environment = {
  id: 'b2b-system-local',
  name: 'B2B System - Local',
  values: [
    { key: 'baseUrl', value: `http://${host}:${port}/api/v1`, type: 'default', enabled: true },
    { key: 'demoUsername', value: 'demo.admin', type: 'default', enabled: true },
    { key: 'demoPassword', value: demoEnv.DEMO_SEED_PASSWORD || '', type: 'secret', enabled: true },
    { key: 'demoEmail', value: 'admin@example.com', type: 'default', enabled: true },
    { key: 'accessToken', value: '', type: 'secret', enabled: true },
    { key: 'refreshToken', value: '', type: 'secret', enabled: true },
    ...[
      'customerGroupId',
      'positionId',
      'customerId',
      'contactId',
      'addressId',
      'categoryId',
      'productId',
      'supplierId',
      'importOrderId',
      'importOrderItemId',
      'productReceiptId',
      'saleRequestId',
      'quotationId',
      'salesOrderId',
      'salesOrderItemId',
      'deliveryUserId',
      'deliveryId',
      'stockReservationId',
      'stockAdjustmentId',
      'saleReturnId',
      'approvalRequestId',
      'invoiceId',
      'userId',
    ].map((key) => ({ key, value: '', type: 'default', enabled: true })),
  ],
  _postman_variable_scope: 'environment',
  _postman_exported_at: new Date().toISOString(),
  _postman_exported_using: 'B2B System generator',
};

await mkdir(outputRoot, { recursive: true });
await writeFile(
  path.join(outputRoot, 'b2b-api.postman_collection.json'),
  JSON.stringify(collection, null, 2),
);
await writeFile(
  path.join(outputRoot, 'b2b-api-local.postman_environment.json'),
  JSON.stringify(environment, null, 2),
);

console.log(`Generated ${allRoutes.length} API requests in ${grouped.size} folders.`);
