'use client';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { managedWorkspaceHome } from '@/features/workspace/managed-workspace';
import { WorkforcePanel } from './workforce-panel';

export default function WorkforcePage() {
  const managedLocation = useAuthStore((state) => state.session?.user.managedLocation);
  const title = 'Phân ca và chấm công';

  return (
    <ProtectedAuthShell description="" hidePageHeading title={title}>
      <div className="ikiot-inner-page gap-6">
        <CatalogListHeading
          scoped
          description="Phân ca theo tuần và xem tổng thời gian làm việc theo tháng."
          homeHref={managedLocation ? managedWorkspaceHome(managedLocation.kind) : undefined}
          section="Nhân viên"
          title={title}
        />
        <WorkforcePanel />
      </div>
    </ProtectedAuthShell>
  );
}
