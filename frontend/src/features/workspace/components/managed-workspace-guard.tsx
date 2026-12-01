'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { useAuthStore } from '@/features/auth/auth.store';

import {
  isManagedWorkspaceRoute,
  managedWorkspaceHome,
  signInDestination,
} from '../managed-workspace';
import { isSalesStaff, isStaffRoute, isWarehouseStaff } from '../staff-navigation';

export function ManagedWorkspaceGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useAuthStore((state) => state.session?.user);
  const managed = user?.managedLocation;
  const redirect =
    managed && !isManagedWorkspaceRoute(pathname, managed.kind)
      ? managedWorkspaceHome(managed.kind)
      : user && (isSalesStaff(user) || isWarehouseStaff(user)) && !isStaffRoute(pathname, user)
        ? signInDestination(user)
        : undefined;

  useEffect(() => {
    if (redirect) {
      router.replace(redirect);
    }
  }, [redirect, router]);

  return redirect ? null : children;
}
