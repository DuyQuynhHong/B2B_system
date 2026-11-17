// Isolated browser-test fixture. This server never connects to the real database.
import { createServer } from 'node:http';

const port = Number(process.argv[2]);

if (!Number.isInteger(port) || port < 1024) {
  throw new Error('Pass an explicit test port: node tests/mock-api.mjs 4318');
}

const ids = {
  user: '11111111-1111-4111-8111-111111111111',
  order: '22222222-2222-4222-8222-222222222222',
  customer: '33333333-3333-4333-8333-333333333333',
  product: '44444444-4444-4444-8444-444444444444',
  line: '55555555-5555-4555-8555-555555555555',
  address: '66666666-6666-4666-8666-666666666666',
};
const customer = {
  id: ids.customer,
  code: 'KH-TEST',
  name: 'Công ty TNHH Thương mại Văn phòng Minh Phát',
  status: 'ACTIVE',
  phone: '0901234567',
  email: 'contact@example.test',
};
const product = {
  id: ids.product,
  code: 'VPP-GA4',
  name: 'Giấy in A4 Double A 80gsm — thùng 5 ram',
  unit: 'Thùng',
  basePrice: '85000.0000',
  status: 'ACTIVE',
  category: { id: ids.customer, name: 'Văn phòng phẩm' },
};
const address = {
  id: ids.address,
  address: '128 Nguyễn Văn Trỗi, Phường Phú Nhuận, TP. Hồ Chí Minh',
  isDefault: true,
};
const order = {
  id: ids.order,
  code: 'SO-6B28F910A4D84C91B028D213',
  customerId: ids.customer,
  shippingAddressId: ids.address,
  status: 'PARTIALLY_DELIVERED',
  paymentStatus: 'UNPAID',
  orderDate: '2026-11-10',
  subtotal: '11300000.0000',
  discountAmount: '0.0000',
  taxAmount: '904000.0000',
  totalAmount: '12204000.0000',
  paymentDueDate: '2026-11-20',
  note: 'Giao trong giờ hành chính.',
  customer,
  shippingAddress: address,
  items: [
    {
      id: ids.line,
      product,
      quantity: '100.000',
      deliveredQuantity: '20.000',
      reservedQuantity: '80.000',
      remainingToDeliver: '80.000',
      unitPrice: '85000.0000',
      totalAmount: '9180000.0000',
      discountPercent: '0.00',
      taxPercent: '8.00',
    },
    {
      id: '77777777-7777-4777-8777-777777777777',
      product: {
        ...product,
        id: '88888888-8888-4888-8888-888888888888',
        code: 'VPP-BHS',
        name: 'Bìa hồ sơ nhựa nhiều ngăn dành cho phòng hành chính',
        unit: 'Cái',
      },
      quantity: '200.000',
      deliveredQuantity: '0.000',
      reservedQuantity: '200.000',
      remainingToDeliver: '200.000',
      unitPrice: '12500.0000',
      totalAmount: '2700000.0000',
      discountPercent: '0.00',
      taxPercent: '8.00',
    },
    {
      id: '99999999-9999-4999-8999-999999999999',
      product: {
        ...product,
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        code: 'VPP-BB',
        name: 'Bút bi xanh Thiên Long 0,5 mm',
        unit: 'Cây',
      },
      quantity: '50.000',
      deliveredQuantity: '0.000',
      reservedQuantity: '0.000',
      remainingToDeliver: '50.000',
      unitPrice: '6000.0000',
      totalAmount: '324000.0000',
      discountPercent: '0.00',
      taxPercent: '8.00',
    },
  ],
};
const calls = [];
let refreshes = 0;
let loginSerial = 0;

function send(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(data));
}

function envelope(data) {
  return { success: true, data };
}

function list(data) {
  return { ...envelope(data), meta: { page: 1, limit: 20, total: data.length, totalPages: 1 } };
}

createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${port}`);
  const path = url.pathname.replace(/^\/api\/v1\//, '');
  const chunks = [];

  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const text = Buffer.concat(chunks).toString();
  const body = text ? JSON.parse(text) : {};
  const role = request.headers.authorization?.split('test-access-')[1] ?? 'SALES';
  const user = {
    id: ids.user,
    username: 'tester',
    fullName: 'Nguyễn Thị Phương Thảo',
    email: 'tester@example.test',
    role,
    status: 'ACTIVE',
  };

  if (path === '__test-stats') {
    send(response, 200, { calls, refreshes });

    return;
  }

  calls.push({ path, method: request.method, query: Object.fromEntries(url.searchParams), body });

  if (path === 'auth/login') {
    loginSerial++;

    if (body.password === 'wrongpassword') {
      send(response, 401, {
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Incorrect credentials',
      });

      return;
    }

    const loginRole = [
      'ADMIN',
      'MANAGER',
      'SALES',
      'PURCHASING',
      'WAREHOUSE',
      'DELIVERY',
      'ACCOUNTANT',
    ].includes(body.username)
      ? body.username
      : 'SALES';

    send(
      response,
      200,
      envelope({
        accessToken: `test-access-${loginRole}`,
        refreshToken: `test-refresh-${loginRole}-${loginSerial}`,
        user: { ...user, role: loginRole },
      }),
    );

    return;
  }

  if (path === 'auth/refresh') {
    if (body.refreshToken === 'test-refresh-unavailable') {
      send(response, 503, {
        success: false,
        code: 'TEMPORARY_FAILURE',
        message: 'Temporarily unavailable',
      });

      return;
    }

    refreshes++;
    const refreshedRole =
      String(body.refreshToken).split('test-refresh-')[1]?.split('-')[0] ?? 'SALES';

    send(
      response,
      200,
      envelope({
        accessToken: `test-access-${refreshedRole}`,
        refreshToken: `test-refresh-${refreshedRole}-${refreshes}`,
        user: { ...user, role: refreshedRole },
      }),
    );

    return;
  }

  if (path === '__test-fail-after-refresh' && request.headers.authorization !== 'Bearer expired') {
    response.destroy();

    return;
  }

  if (request.headers.authorization === 'Bearer expired') {
    send(response, 401, { success: false, code: 'ACCESS_TOKEN_EXPIRED', message: 'Expired' });

    return;
  }

  if (path === 'auth/me') {
    send(response, 200, envelope(user));

    return;
  }

  if (request.method !== 'GET') {
    if (body.name === 'CONFLICT') {
      send(response, 409, {
        success: false,
        code: 'CUSTOMER_CODE_TAKEN',
        message: 'Customer code already exists',
        details: ['code must be unique'],
      });

      return;
    }

    if (
      ['auth/logout', 'auth/change-password', 'auth/forgot-password'].includes(path) ||
      path.startsWith('auth/reset-password')
    ) {
      send(response, 200, { success: true, message: 'Done' });
    } else if (path === 'pricing/resolve') {
      send(
        response,
        200,
        envelope({
          customerId: ids.customer,
          items: [
            {
              productId: ids.product,
              quantity: '1.000',
              basePrice: '85000.0000',
              appliedPrice: '85000.0000',
              finalUnitPrice: '85000.0000',
              discountAmount: '0.0000',
            },
          ],
        }),
      );
    } else {
      send(
        response,
        request.method === 'POST' ? 201 : 200,
        envelope({ ...customer, ...body, id: ids.customer }),
      );
    }

    return;
  }

  if (path === 'roles') {
    send(response, 200, envelope(['ADMIN', 'MANAGER', 'SALES']));
  } else if (path === 'sales-orders') {
    send(
      response,
      200,
      list([
        order,
        {
          ...order,
          id: ids.customer,
          code: 'SO-7AC921F0A4D84C91B028D214',
          status: 'DRAFT',
          customerId: ids.customer,
          totalAmount: '1284500000.0000',
        },
      ]),
    );
  } else if (path.endsWith('/payment-summary')) {
    send(
      response,
      200,
      envelope({
        salesOrderId: ids.order,
        totalAmount: '12204000.0000',
        invoicedAmount: '1836000.0000',
        unbilledAmount: '10368000.0000',
        paidAmount: '0.0000',
        invoiceOutstandingAmount: '1836000.0000',
        paymentStatus: 'UNPAID',
      }),
    );
  } else if (path.endsWith('/stock-check')) {
    send(
      response,
      200,
      envelope({
        canFullyReserve: false,
        items: [{ productId: ids.product, shortageQuantity: '50.000' }],
      }),
    );
  } else if (path.startsWith('sales-orders/')) {
    send(response, 200, envelope(order));
  } else if (path.endsWith('/receivables')) {
    send(
      response,
      200,
      envelope({
        customerId: ids.customer,
        outstandingAmount: '1836000.0000',
        overdueAmount: '0.0000',
        invoices: [],
      }),
    );
  } else if (path.endsWith('/addresses')) {
    send(response, 200, envelope([address]));
  } else if (path.endsWith('/contacts')) {
    send(response, 200, envelope([{ id: ids.user, name: 'Nguyễn Minh Anh', isPrimary: true }]));
  } else if (path === 'customers') {
    send(response, 200, list([customer]));
  } else if (path.startsWith('customers/')) {
    send(response, 200, envelope(customer));
  } else if (path === 'products') {
    send(response, 200, list([product]));
  } else if (path.startsWith('products/')) {
    send(
      response,
      200,
      envelope(
        path.endsWith('/inventory')
          ? {
              product,
              quantity: '100.000',
              reservedQuantity: '80.000',
              availableQuantity: '20.000',
            }
          : product,
      ),
    );
  } else if (['product-categories', 'customer-groups', 'positions'].includes(path)) {
    send(response, 200, list([{ id: ids.customer, name: 'Nhóm thử nghiệm', status: 'ACTIVE' }]));
  } else if (path === 'invoices') {
    send(
      response,
      200,
      list([
        {
          id: ids.product,
          code: 'INV-TEST',
          invoiceDate: '2026-11-12',
          dueDate: '2026-11-20',
          status: 'ISSUED',
          totalAmount: '1836000.0000',
          outstandingAmount: '1836000.0000',
        },
      ]),
    );
  } else if (path === 'deliveries') {
    send(
      response,
      200,
      list([
        {
          id: ids.product,
          code: 'DL-TEST',
          deliveryDate: '2026-11-12',
          status: 'DELIVERED',
          receivedBy: 'Nguyễn Minh Anh',
        },
      ]),
    );
  } else if (path === 'warehouse') {
    send(
      response,
      200,
      envelope({
        id: ids.product,
        code: 'MAIN',
        name: 'Kho chính',
        address: 'Địa chỉ thử nghiệm',
        status: 'ACTIVE',
      }),
    );
  } else if (path === 'dashboard/overview') {
    send(
      response,
      200,
      envelope({
        salesOrderCount: 2,
        salesAmount: '12204000.0000',
        outstandingReceivable: '1836000.0000',
        overdueReceivable: '0.0000',
        pendingApprovals: 1,
        pendingDeliveries: 1,
        lowStockProductCount: 1,
      }),
    );
  } else if (path.startsWith('reports/')) {
    send(response, 200, envelope({ totalOrders: 2, totalAmount: '12204000.0000', rows: [] }));
  } else {
    send(response, 200, list([]));
  }
}).listen(port, '127.0.0.1', () => console.log(`Isolated mock API listening on port ${port}`));
