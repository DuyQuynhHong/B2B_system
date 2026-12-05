import { normalizeApiError } from '@/lib/api/api-error';
import { apiClient } from '@/lib/api/client';
import { apiEndpoints } from '@/lib/api/endpoints';
import type { ApiMessageSuccess, ApiSuccess } from '@/lib/api/types';

import type {
  AddressPayload,
  ContactPayload,
  CustomerGroupPayload,
  CustomerPayload,
  PositionInput,
} from './crm.schema';
import type {
  Customer,
  CustomerOrder,
  CustomerDetail,
  CustomerAddress,
  CustomerContact,
  CustomerGroup,
  CustomerListQuery,
  CustomerReceivables,
  EntityStatus,
  ListQuery,
  PaginatedResult,
  Position,
} from './crm.types';

function withQuery(path: string, query: object): string {
  const params = new URLSearchParams();

  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  });

  return `${path}?${params.toString()}`;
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

async function executeMessage(request: Promise<ApiMessageSuccess>): Promise<string> {
  try {
    return (await request).message;
  } catch (error: unknown) {
    throw normalizeApiError(error);
  }
}

export const crmApi = {
  deleteCustomer: (id: string) =>
    execute<{ deleted: boolean }>(apiClient.delete(apiEndpoints.crm.customer(id))),
  customerOrders: (id: string, page: number) =>
    executePage<CustomerOrder>(
      apiClient.get(withQuery(`${apiEndpoints.crm.customer(id)}/orders`, { page, limit: 10 })),
    ),
  exportCustomers: (query: CustomerListQuery) =>
    apiClient.get<Blob>(withQuery(`${apiEndpoints.crm.customers}/export`, query), {
      responseType: 'blob',
    }),
  customers: (query: CustomerListQuery) =>
    executePage<Customer>(apiClient.get(withQuery(apiEndpoints.crm.customers, query))),
  customer: async (id: string): Promise<CustomerDetail> => {
    const customer = await execute<Customer>(apiClient.get(apiEndpoints.crm.customer(id)));

    return { ...customer, contacts: [], addresses: [] };
  },
  createCustomer: (input: CustomerPayload) =>
    execute<Customer>(
      apiClient.post(apiEndpoints.crm.customers, {
        ...input,
        code: input.code || undefined,
      }),
    ),
  updateCustomer: (id: string, input: Omit<CustomerPayload, 'code'>) =>
    execute<Customer>(apiClient.patch(apiEndpoints.crm.customer(id), input)),
  updateCustomerStatus: (id: string, status: EntityStatus) =>
    execute<Customer>(apiClient.patch(apiEndpoints.crm.customerStatus(id), { status })),
  receivables: (id: string) =>
    execute<CustomerReceivables>(apiClient.get(apiEndpoints.crm.customerReceivables(id))),
  groups: (query: ListQuery) =>
    executePage<CustomerGroup>(apiClient.get(withQuery(apiEndpoints.crm.customerGroups, query))),
  createGroup: (input: CustomerGroupPayload) =>
    execute<CustomerGroup>(apiClient.post(apiEndpoints.crm.customerGroups, input)),
  updateGroup: (id: string, input: CustomerGroupPayload) =>
    execute<CustomerGroup>(apiClient.patch(apiEndpoints.crm.customerGroup(id), input)),
  groupMembers: (id: string, query: ListQuery) =>
    executePage<Pick<Customer, 'id' | 'code' | 'name'>>(
      apiClient.get(withQuery(apiEndpoints.crm.groupMembers(id), query)),
    ),
  setGroupMember: (id: string, customerId: string, assigned: boolean) => {
    const path = apiEndpoints.crm.groupMember(id, customerId);

    return execute<{ assigned: boolean }>(assigned ? apiClient.put(path) : apiClient.delete(path));
  },
  positions: (query: ListQuery) =>
    executePage<Position>(apiClient.get(withQuery(apiEndpoints.crm.positions, query))),
  createPosition: (input: PositionInput) =>
    execute<Position>(apiClient.post(apiEndpoints.crm.positions, input)),
  updatePosition: (id: string, input: PositionInput) =>
    execute<Position>(apiClient.patch(apiEndpoints.crm.position(id), input)),
  contacts: (customerId: string) =>
    execute<CustomerContact[]>(apiClient.get(apiEndpoints.crm.customerContacts(customerId))),
  createContact: (customerId: string, input: ContactPayload) =>
    execute<CustomerContact>(apiClient.post(apiEndpoints.crm.customerContacts(customerId), input)),
  updateContact: (customerId: string, id: string, input: ContactPayload) =>
    execute<CustomerContact>(
      apiClient.patch(apiEndpoints.crm.customerContact(customerId, id), input),
    ),
  deleteContact: (customerId: string, id: string) =>
    executeMessage(apiClient.delete(apiEndpoints.crm.customerContact(customerId, id))),
  addresses: (customerId: string) =>
    execute<CustomerAddress[]>(apiClient.get(apiEndpoints.crm.customerAddresses(customerId))),
  createAddress: (customerId: string, input: AddressPayload) =>
    execute<CustomerAddress>(apiClient.post(apiEndpoints.crm.customerAddresses(customerId), input)),
  updateAddress: (customerId: string, id: string, input: AddressPayload) =>
    execute<CustomerAddress>(
      apiClient.patch(apiEndpoints.crm.customerAddress(customerId, id), input),
    ),
  deleteAddress: (customerId: string, id: string) =>
    executeMessage(apiClient.delete(apiEndpoints.crm.customerAddress(customerId, id))),
};
