const baseUrl = process.env.B2B_BASE_URL || 'http://127.0.0.1:3002/api/v1';

function demoPassword() {
  if (process.env.DEMO_SEED_PASSWORD) {
    return process.env.DEMO_SEED_PASSWORD;
  }

  throw new Error(
    'DEMO_SEED_PASSWORD is required. Start from backend/.env.demo or set it in the terminal.',
  );
}

const password = demoPassword();
let accessToken = '';

async function request(method, route, body, roleToken = accessToken) {
  const headers = { 'Content-Type': 'application/json' };

  if (roleToken) {
    headers.Authorization = `Bearer ${roleToken}`;
  }

  const response = await fetch(`${baseUrl}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload = null;

  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = text;
    }
  }

  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload !== null
        ? payload.message || payload.code || JSON.stringify(payload)
        : payload;

    throw new Error(`${method} ${route} -> ${response.status}: ${message}`);
  }

  return payload?.data ?? payload;
}

function oneItem(payload) {
  if (Array.isArray(payload)) {
    return payload[0];
  }

  if (payload?.data && Array.isArray(payload.data)) {
    return payload.data[0];
  }

  return payload;
}

async function login(username) {
  const payload = await request(
    'POST',
    '/auth/login',
    {
      username,
      password,
    },
    '',
  );

  accessToken = payload.accessToken;
  console.log(`✓ Login ${username}`);

  return accessToken;
}

async function useRole(username) {
  await login(username);
}

function detailId(payload) {
  const item = oneItem(payload);

  if (!item?.id) {
    throw new Error('Response did not contain an id');
  }

  return item.id;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function plusDays(days) {
  const date = new Date();

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

async function main() {
  await request('GET', '/health');
  await request('GET', '/health/ready');
  console.log('✓ Health');

  await useRole('demo.sales01');
  const customers = await request('GET', '/customers?limit=1');
  const customer = oneItem(customers);

  if (!customer?.id) {
    throw new Error('No demo customer found');
  }

  const contacts = await request('GET', `/customers/${customer.id}/contacts`);
  const contact = oneItem(contacts);

  if (!contact?.id) {
    throw new Error('No demo contact found for the customer');
  }

  const addresses = await request('GET', `/customers/${customer.id}/addresses`);
  const address = oneItem(addresses);

  if (!address?.id) {
    throw new Error('No demo address found for the customer');
  }

  const products = await request('GET', '/products?limit=1');
  const product = oneItem(products);

  if (!product?.id) {
    throw new Error('No demo product found');
  }

  await useRole('demo.delivery01');
  const deliveryUser = await request('GET', '/auth/me');

  if (!deliveryUser?.id) {
    throw new Error('Could not resolve active demo delivery user');
  }

  await useRole('demo.purchasing01');
  const suppliers = await request('GET', '/suppliers?limit=1');
  const supplier = oneItem(suppliers);

  if (!supplier?.id) {
    throw new Error('No demo supplier found');
  }

  const importOrder = await request('POST', '/import-orders', {
    supplierId: supplier.id,
    orderDate: today(),
    expectedDate: plusDays(3),
    note: 'Tự động chạy flow Postman',
    items: [{ productId: product.id, quantity: '2.000', unitPrice: '82000.0000' }],
  });
  const importOrderId = importOrder.id;
  const importOrderItemId = importOrder.items?.[0]?.id;

  console.log(`✓ Import order: ${importOrder.code}`);

  await request('POST', `/import-orders/${importOrderId}/submit`, { note: 'Gửi duyệt tự động' });
  await useRole('demo.manager');
  await request('POST', `/import-orders/${importOrderId}/approve`, { note: 'Duyệt tự động' });
  console.log('✓ Import order submitted and approved');

  await useRole('demo.warehouse01');
  const receipt = await request('POST', '/product-receipts', {
    importOrderId,
    receivedDate: today(),
    note: 'Nhập kho tự động',
    items: [{ importOrderItemId, quantity: '2.000', note: null }],
  });

  await request('POST', `/product-receipts/${receipt.id}/post`);
  console.log(`✓ Product receipt posted: ${receipt.code}`);

  await useRole('demo.sales01');
  const saleRequest = await request('POST', '/sale-requests', {
    requestedByContactId: contact.id,
    requestedDate: today(),
    note: 'Yêu cầu mua hàng tự động',
    items: [{ productId: product.id, quantity: '1.000', note: null }],
  });

  await request('POST', `/sale-requests/${saleRequest.id}/submit`, {});
  await request('POST', `/sale-requests/${saleRequest.id}/approve`, { note: 'Duyệt tự động' });
  console.log(`✓ Sale request approved: ${saleRequest.code}`);

  const quotation = await request('POST', '/quotations', {
    customerId: customer.id,
    saleRequestId: saleRequest.id,
    validFrom: today(),
    validUntil: plusDays(30),
    items: [
      { productId: product.id, quantity: '1.000', discountPercent: '0.00', taxPercent: '8.00' },
    ],
  });

  await request('POST', `/quotations/${quotation.id}/send`, {});
  await request('POST', `/quotations/${quotation.id}/accept`, {});
  console.log(`✓ Quotation sent and accepted: ${quotation.code}`);

  const salesOrder = await request('POST', '/sales-orders', {
    customerId: customer.id,
    quotationId: quotation.id,
    shippingAddressId: address.id,
    orderDate: today(),
    paymentDueDate: plusDays(30),
  });

  console.log(`✓ Sales order: ${salesOrder.code}`);

  await request('POST', `/sales-orders/${salesOrder.id}/confirm`, {
    reservationStrategy: 'FULL_ONLY',
  });
  const stockCheck = await request('GET', `/sales-orders/${salesOrder.id}/stock-check`);
  const confirmedOrder = await request('GET', `/sales-orders/${salesOrder.id}`);
  const salesOrderItemId =
    salesOrder.items?.[0]?.id ??
    confirmedOrder.items?.[0]?.id ??
    stockCheck.items?.[0]?.saleOrderItemId ??
    stockCheck.items?.[0]?.salesOrderItemId;

  if (!salesOrderItemId) {
    throw new Error('Could not resolve salesOrderItemId');
  }

  console.log('✓ Sales order confirmed and stock reserved');

  await useRole('demo.warehouse01');
  const delivery = await request('POST', `/sales-orders/${salesOrder.id}/deliveries`, {
    assignedTo: deliveryUser.id,
    deliveryDate: today(),
    items: [{ saleOrderItemId: salesOrderItemId, quantity: '1.000' }],
  });

  await request('POST', `/deliveries/${delivery.id}/prepare`, {});
  await request('POST', `/deliveries/${delivery.id}/ship`, {});
  console.log(`✓ Delivery prepared and shipped: ${delivery.code}`);

  await useRole('demo.delivery01');
  await request('POST', `/deliveries/${delivery.id}/deliver`, {
    receivedBy: 'Khach hàng kiểm thử',
    deliveredAt: new Date().toISOString(),
    note: 'Đã giao thành công',
  });
  console.log('✓ Delivery completed');

  await useRole('demo.accountant01');
  const invoice = await request('POST', `/deliveries/${delivery.id}/invoices`, {
    invoiceDate: today(),
    dueDate: plusDays(30),
  });

  await request('POST', `/invoices/${invoice.id}/issue`, {});
  console.log(`✓ Invoice issued: ${invoice.code}`);

  await useRole('demo.admin');
  await request('GET', '/dashboard/overview');
  await request(
    'GET',
    `/reports/sales?fromDate=${plusDays(-30)}&toDate=${plusDays(30)}&groupBy=day`,
  );
  await request('GET', `/reports/purchases?fromDate=${plusDays(-30)}&toDate=${plusDays(30)}`);
  await request('GET', '/reports/inventory');
  await request('GET', '/reports/receivables');
  console.log('✓ Dashboard and reports completed');

  console.log('\nB2B demo flow completed.');
  console.log(
    JSON.stringify(
      {
        customerId: customer.id,
        productId: product.id,
        supplierId: supplier.id,
        importOrderId,
        saleRequestId: saleRequest.id,
        quotationId: quotation.id,
        salesOrderId: salesOrder.id,
        deliveryId: delivery.id,
        invoiceId: invoice.id,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(`\nFlow failed: ${error.message}`);
  console.error(error.stack);
  process.exitCode = 1;
});
