'use client';

import { useMockApiMutation, useMockApiQuery } from '@/lib/mock-api/use-mock-api';

import { apiEndpoints } from '@/lib/api/endpoints';

import type { WorkspaceModule, WorkspaceRecord, WorkspaceRecordInput } from './workspace.types';

export function useWorkspaceModuleQuery(resource: string) {
  const query = useMockApiQuery<{ items: WorkspaceRecord[] }>(
    ['workspace-module', resource],
    apiEndpoints.mock.module(resource),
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
  return useMockApiMutation<WorkspaceRecordInput, WorkspaceRecord>(
    ['workspace-module', resource],
    apiEndpoints.mock.module(resource),
  );
}
