'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { createResource, listResource } from './retail.api';
import type { WorkspaceModule, WorkspaceRecord, WorkspaceRecordInput } from './workspace.types';

const resourcePaths: Record<string, string> = {
  deliveries: 'deliveries',
  inventory: 'inventory',
  products: 'products',
  'purchase-orders': 'purchases',
  'sales-orders': 'orders',
  suppliers: 'suppliers',
};

function mapRecord(resource: string, row: Record<string, unknown>): WorkspaceRecord {
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    name: String(
      row.name ??
        (resource === 'sales-orders' ? row.customerId : undefined) ??
        (resource === 'purchase-orders' ? row.supplierId : undefined) ??
        '',
    ),
    owner: String(row.totalAmount ?? row.phone ?? row.warehouseId ?? ''),
    status: String(row.status ?? ''),
    updatedAt: String(row.updatedAt ?? ''),
  };
}

export function useWorkspaceModuleQuery(resource: string) {
  const path = resourcePaths[resource];
  const query = useQuery({
    queryKey: ['workspace-module', resource],
    queryFn: () => listResource(path, { page: 1, limit: 100 }),
    enabled: Boolean(path),
  });

  return {
    ...query,
    data: query.data
      ? ({
          columns: [],
          description: '',
          eyebrow: '',
          records: query.data.data.map((row) => mapRecord(resource, row)),
          resource,
          title: resource,
        } satisfies WorkspaceModule)
      : undefined,
  };
}

export function useCreateWorkspaceRecordMutation(resource: string) {
  const client = useQueryClient();
  const path = resourcePaths[resource];

  return useMutation({
    meta: { successMessage: 'Đã thêm nhà cung cấp.' },
    mutationFn: async (input: WorkspaceRecordInput) => {
      if (path !== 'suppliers') {
        throw new Error('Form này chưa đủ thông tin để tạo bản ghi bằng API thật.');
      }

      return createResource(path, { code: input.code, name: input.name });
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['workspace-module', resource] });
    },
  });
}
