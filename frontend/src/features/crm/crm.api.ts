import { normalizeApiError } from '@/lib/api/api-error';
import { apiClient } from '@/lib/api/client';
import { apiEndpoints } from '@/lib/api/endpoints';
import type { ApiSuccess } from '@/lib/api/types';

import type { CustomerPayload } from './crm.schema';
import type {
  Customer,
  CustomerOrder,
  CustomerListQuery,
  CustomerLocation,
  EntityStatus,
  PaginatedResult,
} from './crm.types';

function withQuery(path: string, query: object): string {
  const params = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  });

  return params.size ? `${path}?${params}` : path;
}

async function execute<T>(request: Promise<ApiSuccess<T>>): Promise<T> {
  try {
    return (await request).data;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

interface ApiPageSuccess<T> {
  success: true;
  data: T[];
  meta: PaginatedResult<T>['meta'];
}

async function executePage<T>(request: Promise<ApiPageSuccess<T>>): Promise<PaginatedResult<T>> {
  try {
    const response = await request;

    return { data: response.data, meta: response.meta };
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export const crmApi = {
  deleteCustomer: (id: string, scope: CustomerLocation = {}) =>
    execute<{ deleted: boolean }>(
      apiClient.delete(withQuery(apiEndpoints.crm.customer(id), scope)),
    ),
  customerOrders: (id: string, page: number, scope: CustomerLocation = {}) =>
    executePage<CustomerOrder>(
      apiClient.get(
        withQuery(`${apiEndpoints.crm.customer(id)}/orders`, { ...scope, page, limit: 10 }),
      ),
    ),
  exportCustomers: (query: CustomerListQuery) =>
    apiClient.get<Blob>(withQuery(`${apiEndpoints.crm.customers}/export`, query), {
      responseType: 'blob',
    }),
  customers: (query: CustomerListQuery) =>
    executePage<Customer>(apiClient.get(withQuery(apiEndpoints.crm.customers, query))),
  customer: (id: string, scope: CustomerLocation = {}) =>
    execute<Customer>(apiClient.get(withQuery(apiEndpoints.crm.customer(id), scope))),
  createCustomer: (input: CustomerPayload, scope: CustomerLocation = {}) =>
    execute<Customer>(
      apiClient.post(withQuery(apiEndpoints.crm.customers, scope), {
        ...input,
        code: input.code || undefined,
      }),
    ),
  updateCustomer: (
    id: string,
    input: Omit<CustomerPayload, 'code'>,
    scope: CustomerLocation = {},
  ) => execute<Customer>(apiClient.patch(withQuery(apiEndpoints.crm.customer(id), scope), input)),
  updateCustomerStatus: (id: string, status: EntityStatus, scope: CustomerLocation = {}) =>
    execute<Customer>(
      apiClient.patch(withQuery(apiEndpoints.crm.customerStatus(id), scope), { status }),
    ),
};
