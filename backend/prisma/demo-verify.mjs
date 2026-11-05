import assert from 'node:assert/strict';
import { Prisma } from '../dist/generated/prisma/client.js';

const Decimal = Prisma.Decimal.clone({ precision: 48, rounding: Prisma.Decimal.ROUND_HALF_UP });
const number = (value) => new Decimal(value ?? 0);
const total = (rows, field) => rows.reduce((sum, row) => sum.plus(row[field]), number(0));
const equal = (actual, expected, label) =>
  assert.ok(number(actual).equals(expected), `${label}: ${actual} != ${expected}`);
const index = (rows) => new Map((rows ?? []).map((row) => [row.id, row]));
const date = (value) => new Date(value).getTime();

export function verifyDemoData(data, warehouse, anchor) {
  const maps = Object.fromEntries(
    Object.entries(data).map(([table, rows]) => [table, index(rows)]),
  );
  const rows = (table) => data[table] ?? [];
  const by = (table, field, value) => rows(table).filter((row) => row[field] === value);
  const get = (table, id) => {
    const row = maps[table]?.get(id);

    assert.ok(row, `Missing ${table}:${id}`);

    return row;
  };
  const role = (id, expected) => assert.equal(get('users', id).role, expected);
  const financialLines = (table, parentField, headers) => {
    for (const header of headers) {
      const lines = by(table, parentField, header.id);

      assert.ok(lines.length, `${table}: header without items`);
      const subtotal = lines.reduce(
        (sum, line) => sum.plus(number(line.quantity).mul(line.unit_price)),
        number(0),
      );

      equal(header.subtotal, subtotal, `${table} subtotal`);
      equal(header.discount_amount, total(lines, 'discount_amount'), `${table} discount`);
      equal(header.total_amount, total(lines, 'total_amount'), `${table} total`);
      equal(
        header.total_amount,
        number(header.subtotal).minus(header.discount_amount).plus(header.tax_amount),
        `${table} header equation`,
      );

      for (const line of lines) {
        const base = number(line.quantity).mul(line.unit_price);
        const discount = base.mul(line.discount_percent).div(100).toDecimalPlaces(4);
        const tax = base.minus(discount).mul(line.tax_percent).div(100).toDecimalPlaces(4);

        equal(line.discount_amount, discount, `${table} line discount`);
        equal(line.total_amount, base.minus(discount).plus(tax), `${table} line total`);
      }
    }
  };

  for (const customer of rows('customers')) {
    const primary = by('customer_contacts', 'customer_id', customer.id).filter(
      (row) => row.is_primary && !row.deleted_at,
    );
    const defaults = by('customer_addresses', 'customer_id', customer.id).filter(
      (row) => row.is_default && !row.deleted_at,
    );

    assert.equal(primary.length, 1);
    assert.equal(defaults.length, 1);
  }

  for (const request of rows('sale_requests')) {
    get('customer_contacts', request.requested_by_contact_id);
    assert.ok(by('sale_request_items', 'sale_request_id', request.id).length);
  }

  financialLines('quotation_items', 'quotation_id', rows('quotations'));
  financialLines('sale_order_items', 'sales_order_id', rows('sales_orders'));

  for (const quote of rows('quotations')) {
    const request = get('sale_requests', quote.sale_request_id);

    assert.equal(
      get('customer_contacts', request.requested_by_contact_id).customer_id,
      quote.customer_id,
    );
    assert.ok(date(quote.valid_until) >= date(quote.valid_from));
    role(quote.created_by, 'SALES');
  }

  for (const order of rows('import_orders')) {
    role(order.created_by, 'PURCHASING');
    get('suppliers', order.supplier_id);
    assert.ok(date(order.expected_date) >= date(order.order_date));
    const items = by('import_order_items', 'import_order_id', order.id);

    equal(order.total_amount, total(items, 'total_amount'), 'Purchase order total');

    for (const item of items) {
      equal(
        item.total_amount,
        number(item.quantity).mul(item.unit_price).toDecimalPlaces(4),
        'Purchase line total',
      );
      const posted = by('product_receipt_items', 'import_order_item_id', item.id).filter(
        (row) => get('product_receipts', row.product_receipt_id).status === 'POSTED',
      );

      equal(item.received_quantity, total(posted, 'quantity'), 'Received quantity');
      assert.ok(number(item.received_quantity).lte(item.quantity));

      if (order.status === 'RECEIVED') {
        equal(item.received_quantity, item.quantity, 'Fully received purchase');
      }

      if (['DRAFT', 'SUBMITTED', 'APPROVED', 'CANCELLED'].includes(order.status)) {
        equal(item.received_quantity, 0, 'Unreceived purchase');
      }
    }

    if (order.status === 'PARTIALLY_RECEIVED') {
      assert.ok(
        items.some((item) => number(item.received_quantity).gt(0)) &&
          items.some((item) => number(item.received_quantity).lt(item.quantity)),
      );
    }
  }

  for (const receipt of rows('product_receipts')) {
    role(receipt.received_by, 'WAREHOUSE');
    assert.equal(receipt.warehouse_id, warehouse.id);
    const order = get('import_orders', receipt.import_order_id);

    assert.ok(date(receipt.received_date) >= date(order.order_date));

    for (const item of by('product_receipt_items', 'product_receipt_id', receipt.id)) {
      assert.equal(get('import_order_items', item.import_order_item_id).import_order_id, order.id);
    }
  }

  for (const order of rows('sales_orders')) {
    role(order.created_by, 'SALES');
    assert.equal(
      get('customer_addresses', order.shipping_address_id).customer_id,
      order.customer_id,
    );
    const quote = get('quotations', order.quotation_id);

    assert.equal(quote.customer_id, order.customer_id);
    assert.equal(quote.status, 'ACCEPTED');
    const items = by('sale_order_items', 'sales_order_id', order.id);
    const quoteItems = by('quotation_items', 'quotation_id', quote.id);

    assert.equal(items.length, quoteItems.length);

    for (const item of items) {
      const quoted = quoteItems.find((line) => line.product_id === item.product_id);

      assert.ok(quoted);

      for (const field of [
        'quantity',
        'unit_price',
        'discount_percent',
        'tax_percent',
        'total_amount',
      ]) {
        equal(item[field], quoted[field], 'Quote snapshot ' + field);
      }

      const shipped = by('delivery_items', 'sale_order_item_id', item.id).filter(
        (line) => get('deliveries', line.delivery_id).status === 'DELIVERED',
      );

      equal(item.delivered_quantity, total(shipped, 'quantity'), 'Delivered quantity');
      const reservations = by('stock_reservations', 'sale_order_item_id', item.id);
      const active = total(
        reservations.filter((row) => row.status === 'ACTIVE'),
        'quantity',
      );
      const consumed = total(
        reservations.filter((row) => row.status === 'CONSUMED'),
        'quantity',
      );

      equal(consumed, item.delivered_quantity, 'Consumed reservation');
      assert.ok(active.plus(item.delivered_quantity).lte(item.quantity));

      if (['DRAFT', 'CANCELLED'].includes(order.status)) {
        equal(active.plus(item.delivered_quantity), 0, 'Inactive order stock');
      }
    }

    const invoices = by('invoices', 'sales_order_id', order.id).filter(
      (invoice) => !['VOID', 'DRAFT'].includes(invoice.status),
    );
    const paid = total(invoices, 'paid_amount');
    const expectedStatus = invoices.some((invoice) => invoice.status === 'OVERDUE')
      ? 'OVERDUE'
      : paid.gte(order.total_amount)
        ? 'PAID'
        : paid.gt(0)
          ? 'PARTIALLY_PAID'
          : 'UNPAID';

    assert.equal(order.payment_status, expectedStatus);
    assert.ok(total(invoices, 'total_amount').lte(order.total_amount));

    if (order.status === 'COMPLETED') {
      equal(paid, order.total_amount, 'Completed order paid');
    }

    if (['DELIVERED', 'COMPLETED'].includes(order.status)) {
      for (const item of items) {
        equal(item.delivered_quantity, item.quantity, 'Full delivery');
      }
    }
  }

  for (const delivery of rows('deliveries')) {
    const order = get('sales_orders', delivery.sales_order_id);

    role(delivery.assigned_to, 'DELIVERY');
    assert.equal(
      get('customer_addresses', delivery.shipping_address_id).customer_id,
      order.customer_id,
    );
    assert.ok(date(delivery.delivery_date) >= date(order.order_date));

    if (delivery.status === 'DELIVERED') {
      assert.ok(delivery.delivered_at && delivery.received_by);
    }

    if (delivery.status === 'FAILED') {
      assert.ok(delivery.failure_reason);
    }

    if (delivery.status === 'CANCELLED') {
      assert.ok(delivery.cancel_reason);
    }

    for (const line of by('delivery_items', 'delivery_id', delivery.id)) {
      assert.equal(get('sale_order_items', line.sale_order_item_id).sales_order_id, order.id);
    }
  }

  for (const invoice of rows('invoices')) {
    const delivery = get('deliveries', invoice.delivery_id);
    const order = get('sales_orders', invoice.sales_order_id);

    assert.equal(delivery.status, 'DELIVERED');
    assert.equal(delivery.sales_order_id, order.id);
    assert.equal(invoice.customer_id, order.customer_id);
    assert.ok(date(invoice.invoice_date) >= date(delivery.delivery_date));
    assert.ok(date(invoice.due_date) >= date(invoice.invoice_date));
    const items = by('invoice_items', 'invoice_id', invoice.id);

    equal(
      invoice.subtotal,
      items.reduce((sum, item) => sum.plus(number(item.quantity).mul(item.unit_price)), number(0)),
      'Invoice subtotal',
    );
    equal(invoice.discount_amount, total(items, 'discount_amount'), 'Invoice discount');
    equal(invoice.tax_amount, total(items, 'tax_amount'), 'Invoice tax');
    equal(invoice.total_amount, total(items, 'total_amount'), 'Invoice total');
    equal(
      invoice.total_amount,
      number(invoice.subtotal).minus(invoice.discount_amount).plus(invoice.tax_amount),
      'Invoice equation',
    );

    for (const item of items) {
      const delivered = get('delivery_items', item.delivery_item_id);
      const saleItem = get('sale_order_items', delivered.sale_order_item_id);

      assert.equal(delivered.delivery_id, delivery.id);
      assert.equal(item.product_id, saleItem.product_id);
      equal(item.quantity, delivered.quantity, 'Invoice delivery quantity');
      equal(item.unit_price, saleItem.unit_price, 'Invoice unit price');
      equal(
        item.total_amount,
        number(item.quantity)
          .mul(item.unit_price)
          .minus(item.discount_amount)
          .plus(item.tax_amount),
        'Invoice line equation',
      );
    }

    const allocations = by('payment_allocations', 'invoice_id', invoice.id);
    const paid = total(
      allocations.filter((row) => get('payments', row.payment_id).status === 'COMPLETED'),
      'amount',
    );

    equal(invoice.paid_amount, paid, 'Invoice allocations');
    assert.ok(paid.lte(invoice.total_amount));

    if (['DRAFT', 'VOID'].includes(invoice.status)) {
      equal(paid, 0, 'Unissued or void invoice');
    }

    if (invoice.status === 'PAID') {
      equal(paid, invoice.total_amount, 'Paid invoice');
    }

    if (invoice.status === 'PARTIALLY_PAID') {
      assert.ok(paid.gt(0) && paid.lt(invoice.total_amount));
    }

    if (invoice.status === 'OVERDUE') {
      assert.ok(date(invoice.due_date) < date(anchor) && paid.lt(invoice.total_amount));
    }

    if (invoice.status === 'ISSUED') {
      assert.ok(date(invoice.due_date) >= date(anchor) && paid.isZero());
    }

    if (invoice.status === 'VOID') {
      assert.ok(invoice.void_reason);
    }
  }

  for (const delivery of rows('deliveries')) {
    assert.ok(
      by('invoices', 'delivery_id', delivery.id).filter((invoice) => invoice.status !== 'VOID')
        .length <= 1,
    );
  }

  for (const payment of rows('payments')) {
    role(payment.created_by, 'ACCOUNTANT');
    const allocations = by('payment_allocations', 'payment_id', payment.id);

    assert.ok(total(allocations, 'amount').lte(payment.amount));

    for (const allocation of allocations) {
      const invoice = get('invoices', allocation.invoice_id);

      assert.equal(invoice.customer_id, payment.customer_id);
      assert.ok(!['DRAFT', 'VOID'].includes(invoice.status));
      assert.ok(date(payment.payment_date) >= date(invoice.invoice_date));
    }

    if (payment.status === 'COMPLETED') {
      equal(total(allocations, 'amount'), payment.amount, 'Fully allocated demo payment');
    } else {
      assert.equal(allocations.length, 0);
    }
  }

  const referenceTables = {
    PRODUCT_RECEIPT: 'product_receipts',
    DELIVERY: 'deliveries',
    SALE_RETURN: 'sale_returns',
    STOCK_ADJUSTMENT: 'stock_adjustments',
    STOCK_RESERVATION: 'stock_reservations',
  };

  for (const transaction of rows('inventory_transactions')) {
    const document = get(referenceTables[transaction.reference_type], transaction.reference_id);

    role(transaction.created_by, 'WAREHOUSE');
    assert.equal(transaction.warehouse_id, warehouse.id);

    if (transaction.type === 'RECEIPT') {
      assert.equal(document.status, 'POSTED');
      const lines = by('product_receipt_items', 'product_receipt_id', document.id).filter(
        (item) =>
          get('import_order_items', item.import_order_item_id).product_id ===
          transaction.product_id,
      );

      equal(transaction.quantity, total(lines, 'quantity'), 'Receipt ledger');
    } else if (transaction.type === 'DELIVERY') {
      assert.equal(document.status, 'DELIVERED');
      const lines = by('delivery_items', 'delivery_id', document.id).filter(
        (item) =>
          get('sale_order_items', item.sale_order_item_id).product_id === transaction.product_id,
      );

      equal(transaction.quantity, total(lines, 'quantity'), 'Delivery ledger');
    } else if (transaction.type === 'CUSTOMER_RETURN') {
      assert.ok(['RECEIVED', 'COMPLETED'].includes(document.status));
      const lines = by('sale_return_items', 'sale_return_id', document.id).filter(
        (item) =>
          item.condition === 'RESALABLE' &&
          get('sale_order_items', item.sale_order_item_id).product_id === transaction.product_id,
      );

      equal(transaction.quantity, total(lines, 'quantity'), 'Return ledger');
    } else if (transaction.type.startsWith('ADJUSTMENT_')) {
      assert.equal(document.status, 'POSTED');
      const item = by('stock_adjustment_items', 'stock_adjustment_id', document.id).find(
        (item) => item.product_id === transaction.product_id,
      );

      equal(transaction.quantity, number(item.difference).abs(), 'Adjustment ledger');
      assert.equal(
        transaction.type,
        number(item.difference).gt(0) ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
      );
    } else {
      assert.equal(
        get('sale_order_items', document.sale_order_item_id).product_id,
        transaction.product_id,
      );
      equal(transaction.quantity, document.quantity, 'Reservation ledger');
    }
  }

  for (const inventory of rows('inventory')) {
    const transactions = by('inventory_transactions', 'product_id', inventory.product_id);
    const inbound = total(
      transactions.filter((row) =>
        ['RECEIPT', 'CUSTOMER_RETURN', 'ADJUSTMENT_IN'].includes(row.type),
      ),
      'quantity',
    );
    const outbound = total(
      transactions.filter((row) =>
        ['DELIVERY', 'SUPPLIER_RETURN', 'ADJUSTMENT_OUT'].includes(row.type),
      ),
      'quantity',
    );

    equal(inventory.quantity, inbound.minus(outbound), 'Inventory ledger balance');
    const reservations = rows('stock_reservations').filter(
      (row) =>
        row.status === 'ACTIVE' &&
        get('sale_order_items', row.sale_order_item_id).product_id === inventory.product_id,
    );

    equal(inventory.reserved_quantity, total(reservations, 'quantity'), 'Active reservations');
    const reserved = total(
      transactions.filter((row) => row.type === 'RESERVATION'),
      'quantity',
    ).minus(
      total(
        transactions.filter((row) => row.type === 'RELEASE'),
        'quantity',
      ),
    );

    equal(inventory.reserved_quantity, reserved, 'Reservation ledger balance');
    assert.ok(
      number(inventory.quantity).gte(inventory.reserved_quantity) &&
        number(inventory.reserved_quantity).gte(0),
    );
  }

  for (const item of rows('stock_adjustment_items')) {
    equal(
      item.difference,
      number(item.actual_quantity).minus(item.system_quantity),
      'Adjustment equation',
    );
  }

  for (const returned of rows('sale_returns')) {
    const order = get('sales_orders', returned.sales_order_id);

    role(returned.created_by, 'SALES');
    assert.equal(
      get('customer_contacts', returned.requested_by_contact_id).customer_id,
      order.customer_id,
    );

    for (const item of by('sale_return_items', 'sale_return_id', returned.id)) {
      const saleItem = get('sale_order_items', item.sale_order_item_id);

      assert.equal(saleItem.sales_order_id, order.id);
      assert.ok(number(item.quantity).lte(saleItem.delivered_quantity));
    }
  }

  for (const approval of rows('approval_requests')) {
    const table = {
      SALE_RETURN: 'sale_returns',
      STOCK_ADJUSTMENT: 'stock_adjustments',
      DISCOUNT_POLICY: 'discount_policies',
      SALES_ORDER: 'sales_orders',
    }[approval.type];

    get(table, approval.reference_id);

    if (approval.status === 'PENDING') {
      assert.ok(!approval.processed_by && !approval.processed_at);
    } else {
      role(approval.processed_by, 'MANAGER');
      assert.ok(date(approval.processed_at) >= date(approval.created_at));
    }
  }

  const receivables = rows('invoices').filter((invoice) =>
    ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(invoice.status),
  );

  return {
    records: Object.values(data).reduce((sum, rows) => sum + rows.length, 0),
    counts: Object.fromEntries(Object.entries(data).map(([table, rows]) => [table, rows.length])),
    invoiceReceivables: receivables
      .reduce(
        (sum, invoice) => sum.plus(number(invoice.total_amount).minus(invoice.paid_amount)),
        number(0),
      )
      .toFixed(4),
    overdueReceivables: receivables
      .filter((invoice) => date(invoice.due_date) < date(anchor))
      .reduce(
        (sum, invoice) => sum.plus(number(invoice.total_amount).minus(invoice.paid_amount)),
        number(0),
      )
      .toFixed(4),
    physicalStockUnits: total(rows('inventory'), 'quantity').toFixed(3),
    reservedStockUnits: total(rows('inventory'), 'reserved_quantity').toFixed(3),
  };
}
