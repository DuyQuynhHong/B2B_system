'use client';

import { useQuery } from '@tanstack/react-query';

import { useAuthStore } from '@/features/auth/auth.store';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';

export function useDashboardQuery<T>(
  resource: `dashboard/${string}` | 'reports/product-revenue',
  filters: Record<string, string> = {},
  active = true,
) {
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocation();
  const permission =
    resource === 'reports/product-revenue' ? 'reports.products' : resource.replace('/', '.');
  const query = new URLSearchParams(filters);

  if (location) {
    query.set(location.kind === 'branches' ? 'branchId' : 'warehouseId', location.id);
  }

  return useQuery({
    queryKey: ['dashboard', resource, user?.businessId, user?.id, query.toString()],
    enabled: active && Boolean(user?.permissions.includes(permission)),
    queryFn: async () => {
      const response = await apiClient.get<ApiSuccess<T>>(`/${resource}?${query}`);

      return response.data;
    },
  });
}

export function QueryStatus({
  children,
  loading,
  query,
}: {
  children: React.ReactNode;
  loading: string;
  query: { isPending: boolean; error: Error | null; refetch: () => Promise<unknown> };
}) {
  if (query.isPending) {
    return <p role="status">{loading}</p>;
  }

  if (query.error) {
    return (
      <div className="ikiot-dashboard-query-error">
        <p className="error-block" role="alert">
          {query.error.message}
        </p>
        <button className="btn" onClick={() => void query.refetch()} type="button">
          Thử lại
        </button>
      </div>
    );
  }

  return children;
}
