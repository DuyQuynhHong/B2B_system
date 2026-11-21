'use client';

import { useApiMutation, useApiQuery } from '@/lib/api/use-api';

import { apiEndpoints } from '@/lib/api/endpoints';

import type { WorkspaceModule, WorkspaceRecord, WorkspaceRecordInput } from './workspace.types';

export function useWorkspaceModuleQuery(resource: string) {
  const query = useApiQuery<{ items: WorkspaceRecord[] }>(
    ['workspace-module', resource],
    apiEndpoints.workspace.module(resource),
  );

  return {
    ...query,
    data: query.data
      ? ({
          columns: [],
          description: '',
          eyebrow: '',
          records: query.data.items,
          resource,
          title: resource,
        } satisfies WorkspaceModule)
      : undefined,
  };
}

export function useCreateWorkspaceRecordMutation(resource: string) {
  return useApiMutation<WorkspaceRecordInput, WorkspaceRecord>(
    ['workspace-module', resource],
    apiEndpoints.workspace.module(resource),
  );
}
