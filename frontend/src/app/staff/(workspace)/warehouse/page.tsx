'use client';

import Link from 'next/link';

import { useAuthStore } from '@/features/auth/auth.store';
import { isWarehouseStaff, warehouseStaffTasks } from '@/features/workspace/staff-navigation';
import { staffRoutes } from '@/lib/routes';

export default function StaffWarehousePage() {
  const user = useAuthStore((state) => state.session?.user);

  if (!isWarehouseStaff(user)) {
    return (
      <Link className="btn" href={staffRoutes.checkIn}>
        Về trang chấm công
      </Link>
    );
  }

  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {warehouseStaffTasks
        .filter(({ permission }) => user?.permissions.includes(permission))
        .map(({ label, href, icon: Icon }) => (
          <Link
            className="card flex min-w-0 items-center gap-3 p-4 hover:border-primary"
            href={href}
            key={href}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0 text-primary" />
            <strong className="detail-text text-sm">{label}</strong>
          </Link>
        ))}
    </div>
  );
}
