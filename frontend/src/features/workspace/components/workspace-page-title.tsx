'use client';

import { useWorkspaceLocation } from '../workspace-location.store';

export function WorkspacePageTitle({ title }: { title: string }) {
  const location = useWorkspaceLocation();

  return `${title} - ${location?.name ?? 'Tổng'}`;
}
