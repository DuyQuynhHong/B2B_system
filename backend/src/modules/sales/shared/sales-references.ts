import { Prisma } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound } from '../../../common/http-errors.js';
import { calendarDate } from '../../../common/request-validation.js';

export type SalesTx = Prisma.TransactionClient;

export async function lockSalesParents(
  tx: SalesTx,
  requests: (string | null | undefined)[],
  quotes: (string | null | undefined)[] = [],
) {
  const sorted = (ids: (string | null | undefined)[]) =>
    [...new Set(ids.filter((id): id is string => !!id).map((id) => id.toLowerCase()))].sort();

  // Shared hierarchy: request -> quotation -> sales order -> delivery -> stock (sorted product IDs).
  for (const id of sorted(requests)) {
    await tx.$queryRaw`SELECT id FROM sale_requests WHERE id = ${id}::uuid FOR UPDATE`;
  }

  for (const id of sorted(quotes)) {
    await tx.$queryRaw`SELECT id FROM quotations WHERE id = ${id}::uuid FOR UPDATE`;
  }
}

export async function activeCustomer(tx: SalesTx, id: string) {
  const customer = await tx.customers.findUnique({ where: { id } });

  if (!customer) {
    throw notFound('CUSTOMER_NOT_FOUND', 'Customer not found');
  }

  if (customer.status !== 'ACTIVE') {
    throw conflict('CUSTOMER_INACTIVE', 'The customer must be active');
  }

  return customer;
}

export async function activeProducts(tx: SalesTx, ids: string[]) {
  const products = await tx.products.findMany({
    where: { id: { in: ids.map((id) => id.toLowerCase()) } },
    select: { id: true, status: true },
  });

  if (products.length !== new Set(ids.map((id) => id.toLowerCase())).size) {
    throw notFound('PRODUCT_NOT_FOUND', 'One or more products were not found');
  }

  if (products.some((product) => product.status !== 'ACTIVE')) {
    throw conflict('PRODUCT_INACTIVE', 'All document products must be active');
  }
}

export async function validRequest(tx: SalesTx, id: string | null | undefined, customerId: string) {
  if (!id) {
    return;
  }

  const request = await tx.sale_requests.findUnique({
    where: { id },
    include: { customer_contacts: true },
  });

  if (!request) {
    throw notFound('SALE_REQUEST_NOT_FOUND', 'Sale request not found');
  }

  if (request.customer_contacts.customer_id !== customerId.toLowerCase()) {
    throw badRequest(
      'SALE_REQUEST_CUSTOMER_MISMATCH',
      'The sale request must belong to the selected customer',
    );
  }

  if (!['SUBMITTED', 'QUOTED', 'APPROVED'].includes(request.status)) {
    throw conflict(
      'SALE_REQUEST_INVALID_STATUS',
      'The linked sale request must be SUBMITTED, QUOTED or APPROVED',
    );
  }
}

export async function shippingAddress(tx: SalesTx, id: string, customerId: string) {
  const address = await tx.customer_addresses.findFirst({ where: { id, deleted_at: null } });

  if (!address) {
    throw notFound('ADDRESS_NOT_FOUND', 'Shipping address not found or deleted');
  }

  if (address.customer_id !== customerId.toLowerCase()) {
    throw badRequest(
      'SHIPPING_ADDRESS_CUSTOMER_MISMATCH',
      'The shipping address must belong to the order customer',
    );
  }
}

export function dateRange(from?: string, to?: string) {
  if (from && to && from > to) {
    throw badRequest('INVALID_DATE_RANGE', 'fromDate must be on or before toDate');
  }

  return { ...(from ? { gte: calendarDate(from) } : {}), ...(to ? { lte: calendarDate(to) } : {}) };
}
