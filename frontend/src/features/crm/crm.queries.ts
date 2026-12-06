'use client';

import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { crmApi } from './crm.api';
import type { CustomerPayload } from './crm.schema';
import type { CustomerListQuery, EntityStatus } from './crm.types';

export const crmQueryKeys = {
  all: ['crm'] as const,
  customersRoot: () => [...crmQueryKeys.all, 'customers'] as const,
  customerLists: () => [...crmQueryKeys.customersRoot(), 'list'] as const,
  customers: (query: CustomerListQuery) => [...crmQueryKeys.customerLists(), query] as const,
  customer: (id: string) => [...crmQueryKeys.customersRoot(), 'detail', id] as const,
};

export function useCustomersQuery(query: CustomerListQuery) {
  const scope = useWorkspaceLocationFilters();
  const filters = { ...query, ...scope };

  return useQuery({
    queryKey: crmQueryKeys.customers(filters),
    queryFn: () => crmApi.customers(filters),
    enabled: !scope.warehouseId,
  });
}

export function useCustomerQuery(id: string) {
  const scope = useWorkspaceLocationFilters();

  return useQuery({
    queryKey: [...crmQueryKeys.customer(id), scope],
    queryFn: () => crmApi.customer(id, scope),
    enabled: !scope.warehouseId,
  });
}

export function useDeleteCustomerMutation() {
  const queryClient = useQueryClient();
  const scope = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã xóa khách hàng.' },
    mutationFn: (id: string) => crmApi.deleteCustomer(id, scope),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.customersRoot() });
    },
  });
}

export function useCreateCustomerMutation() {
  const queryClient = useQueryClient();
  const scope = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã thêm khách hàng.' },
    mutationFn: (input: CustomerPayload) => crmApi.createCustomer(input, scope),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: crmQueryKeys.customerLists() });
    },
  });
}

export function useUpdateCustomerMutation(id: string) {
  const queryClient = useQueryClient();
  const scope = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật khách hàng.' },
    mutationFn: (input: Omit<CustomerPayload, 'code'>) => crmApi.updateCustomer(id, input, scope),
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
  const scope = useWorkspaceLocationFilters();

  return useMutation({
    meta: { successMessage: 'Đã cập nhật trạng thái khách hàng.' },
    mutationFn: (status: EntityStatus) => crmApi.updateCustomerStatus(id, status, scope),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customerLists() }),
        queryClient.invalidateQueries({ queryKey: crmQueryKeys.customer(id) }),
      ]);
    },
  });
}
