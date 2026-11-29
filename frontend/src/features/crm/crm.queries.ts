'use client';

import { notify } from '@/components/ui/action-feedback';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { crmApi } from './crm.api';
import type {
  AddressPayload,
  ContactPayload,
  CustomerGroupPayload,
  CustomerPayload,
  PositionInput,
} from './crm.schema';
import type { CustomerListQuery, EntityStatus, ListQuery } from './crm.types';

export const crmQueryKeys = {
  all: ['crm'] as const,
  customersRoot: () => [...crmQueryKeys.all, 'customers'] as const,
  customerLists: () => [...crmQueryKeys.customersRoot(), 'list'] as const,
  customers: (query: CustomerListQuery) => [...crmQueryKeys.customerLists(), query] as const,
  customer: (id: string) => [...crmQueryKeys.customersRoot(), 'detail', id] as const,
  contacts: (id: string) => [...crmQueryKeys.customer(id), 'contacts'] as const,
  addresses: (id: string) => [...crmQueryKeys.customer(id), 'addresses'] as const,
  receivables: (id: string) => [...crmQueryKeys.customer(id), 'receivables'] as const,
  groupsRoot: () => [...crmQueryKeys.all, 'groups'] as const,
  groups: (query: ListQuery) => [...crmQueryKeys.groupsRoot(), query] as const,
  positionsRoot: () => [...crmQueryKeys.all, 'positions'] as const,
  positions: (query: ListQuery) => [...crmQueryKeys.positionsRoot(), query] as const,
};

export function useCustomersQuery(query: CustomerListQuery) {
  return useQuery({
    queryKey: crmQueryKeys.customers(query),
    queryFn: () => crmApi.customers(query),
  });
}

export function useCustomerQuery(id: string) {
  return useQuery({ queryKey: crmQueryKeys.customer(id), queryFn: () => crmApi.customer(id) });
}

export function useDeleteCustomerMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã xóa khách hàng.' },
    mutationFn: (id: string) => crmApi.deleteCustomer(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.customersRoot() });
    },
  });
}

export function useGroupsQuery(query: ListQuery, enabled = true) {
  return useQuery({
    queryKey: crmQueryKeys.groups(query),
    queryFn: () => crmApi.groups(query),
    enabled,
  });
}

export function usePositionsQuery(query: ListQuery) {
  return useQuery({
    queryKey: crmQueryKeys.positions(query),
    queryFn: () => crmApi.positions(query),
  });
}

export function useContactsQuery(customerId: string, enabled = true) {
  return useQuery({
    queryKey: crmQueryKeys.contacts(customerId),
    queryFn: () => crmApi.contacts(customerId),
    enabled,
  });
}

export function useAddressesQuery(customerId: string, enabled = true) {
  return useQuery({
    queryKey: crmQueryKeys.addresses(customerId),
    queryFn: () => crmApi.addresses(customerId),
    enabled,
  });
}

export function useReceivablesQuery(customerId: string, enabled: boolean) {
  return useQuery({
    queryKey: crmQueryKeys.receivables(customerId),
    queryFn: () => crmApi.receivables(customerId),
    enabled,
  });
}

export function useCreateCustomerMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã thêm khách hàng.' },
    mutationFn: (input: CustomerPayload) => crmApi.createCustomer(input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.customerLists() });
    },
  });
}

export function useUpdateCustomerMutation(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật khách hàng.' },
    mutationFn: (input: Omit<CustomerPayload, 'code'>) => crmApi.updateCustomer(id, input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customerLists() }),
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customer(id) }),
      ]);
    },
  });
}

export function useCustomerStatusMutation(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật trạng thái khách hàng.' },
    mutationFn: (status: EntityStatus) => crmApi.updateCustomerStatus(id, status),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customerLists() }),
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customer(id) }),
      ]);
    },
  });
}

interface CatalogVariables<T> {
  id?: string;
  input: T;
}

export function useCustomerGroupMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: CatalogVariables<CustomerGroupPayload>) =>
      id ? crmApi.updateGroup(id, input) : crmApi.createGroup(input),
    onSuccess: async (_, { id }) => {
      notify(id ? 'Đã cập nhật nhóm khách hàng.' : 'Đã thêm nhóm khách hàng.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.groupsRoot() }),
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customerLists() }),
      ]);
    },
  });
}

export function usePositionMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: CatalogVariables<PositionInput>) =>
      id ? crmApi.updatePosition(id, input) : crmApi.createPosition(input),
    onSuccess: async (_, { id }) => {
      notify(id ? 'Đã cập nhật chức vụ.' : 'Đã thêm chức vụ.');
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.positionsRoot() });
    },
  });
}

interface CustomerChildVariables<T> {
  id?: string;
  input: T;
}

export function useContactMutation(customerId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: CustomerChildVariables<ContactPayload>) =>
      id ? crmApi.updateContact(customerId, id, input) : crmApi.createContact(customerId, input),
    onSuccess: async (_, { id }) => {
      notify(id ? 'Đã cập nhật người liên hệ.' : 'Đã thêm người liên hệ.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.contacts(customerId) }),
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customer(customerId) }),
      ]);
    },
  });
}

export function useDeleteContactMutation(customerId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã xóa người liên hệ.' },
    mutationFn: (id: string) => crmApi.deleteContact(customerId, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.contacts(customerId) });
    },
  });
}

export function useAddressMutation(customerId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: CustomerChildVariables<AddressPayload>) =>
      id ? crmApi.updateAddress(customerId, id, input) : crmApi.createAddress(customerId, input),
    onSuccess: async (_, { id }) => {
      notify(id ? 'Đã cập nhật địa chỉ.' : 'Đã thêm địa chỉ.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.addresses(customerId) }),
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customer(customerId) }),
      ]);
    },
  });
}

export function useDeleteAddressMutation(customerId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    meta: { successMessage: 'Đã xóa địa chỉ.' },
    mutationFn: (id: string) => crmApi.deleteAddress(customerId, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.addresses(customerId) });
    },
  });
}
