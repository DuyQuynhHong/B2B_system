import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiRequest } from '@/lib/api/client';
import { ApiError, errorMessage } from '@/lib/api/errors';
import { allowed, features, getFeature } from '@/lib/features';
import {
  mapEndpoint,
  mapList,
  mapOptions,
  mapRecord,
  mapRows,
  mapReferenceName,
} from '@/lib/mappers';
import type { DataRow, Field, QueryParams, Role, User } from '@/lib/types';

export function useSession() {
  return useQuery({
    queryKey: ['session'],
    queryFn: async ({ signal }) => {
      const result = await apiRequest<User>('auth/me', { signal });

      if (!result.data) {
        throw new ApiError('Không nhận được thông tin đăng nhập.', 401, 'AUTH_REQUIRED');
      }

      return result.data;
    },
    retry: false,
    staleTime: 60000,
  });
}

export function useResourceList(endpoint: string, query: QueryParams, enabled = true) {
  return useQuery({
    queryKey: ['api', endpoint, query],
    queryFn: ({ signal }) => apiRequest<unknown>(endpoint, { query, signal }),
    enabled,
  });
}

export function useResourceDetail(endpoint: string, id: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['api', endpoint, id],
    queryFn: async ({ signal }) => {
      const result = await apiRequest<unknown>(`${endpoint}/${encodeURIComponent(id ?? '')}`, {
        signal,
      });

      return mapRecord(result.data);
    },
    enabled: enabled && Boolean(id),
  });
}

export function useRelated(path: string, query: QueryParams = {}, enabled = true) {
  return useResourceList(path, query, enabled);
}

export function useToolResult(path: string) {
  const client = useQueryClient();
  const query = useQuery<unknown>({
    queryKey: ['tool-result', path],
    queryFn: async () => null,
    enabled: false,
  });

  return {
    data: query.data,
    save: (data: unknown) => client.setQueryData(['tool-result', path], data),
  };
}

export function useApiMutation() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({ path, method, body }: { path: string; method: string; body?: unknown }) =>
      apiRequest<unknown>(path, { method, body }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['api'] });
      toast.success('Yêu cầu đã thực hiện thành công.');
    },
    onError: (error) => {
      toast.error(errorMessage(error));
    },
    retry: false,
  });
}

export function useAuthMutation(path: string) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (body: unknown) => apiRequest<unknown>(path, { method: 'POST', body }),
    onSuccess: () => {
      client.clear();
    },
    retry: false,
  });
}

export function useLookup(field: Field, values: Record<string, string>, role: Role) {
  const source = field.fromItems ?? field.lookup ?? '';
  const feature = getFeature(source);
  const parentId = field.dependsOn ? values[field.dependsOn] : undefined;
  const needsParent = Boolean(field.dependsOn);
  const permitted = Boolean(feature && allowed(feature.roles, role));
  const endpoint = field.fromItems
    ? `${feature?.endpoint}/${encodeURIComponent(parentId ?? '')}`
    : mapEndpoint(feature?.endpoint ?? source, values);
  const query: QueryParams =
    field.fromItems || ['addresses', 'contacts'].includes(source) ? {} : { page: 1, limit: 100 };
  const data = useResourceList(endpoint, query, permitted && (!needsParent || Boolean(parentId)));
  const result = field.fromItems
    ? mapRows(mapRecord(data.data?.data).items)
    : mapList(data.data ?? { success: true, data: [] }).rows;
  const options = mapOptions(
    source === 'users'
      ? result.filter((row) => row.role === 'DELIVERY' && row.status === 'ACTIVE')
      : result,
  );

  return {
    options,
    permitted,
    isLoading: data.isLoading,
    error: data.error,
    needsParent: needsParent && !parentId,
    total: data.data?.meta?.total ?? result.length,
  };
}

export function useReferenceNames(role: Role) {
  const customers = useResourceList(
    'customers',
    { page: 1, limit: 100 },
    Boolean(role && allowed(getFeature('customers')?.roles, role)),
  );
  const suppliers = useResourceList(
    'suppliers',
    { page: 1, limit: 100 },
    Boolean(role && allowed(getFeature('suppliers')?.roles, role)),
  );

  return (row: DataRow, key: string): string => {
    const data =
      key === 'customerId' ? customers.data : key === 'supplierId' ? suppliers.data : undefined;

    return mapReferenceName(row, key, mapList(data ?? { success: true }).rows);
  };
}

export function defaultResource(role: Role): string {
  const preferred: Record<Role, string> = {
    ADMIN: 'dashboard',
    MANAGER: 'dashboard',
    SALES: 'sales-orders',
    PURCHASING: 'import-orders',
    WAREHOUSE: 'product-receipts',
    DELIVERY: 'deliveries',
    ACCOUNTANT: 'invoices',
  };

  return (
    preferred[role] ?? features.find((feature) => allowed(feature.roles, role))?.key ?? 'products'
  );
}
