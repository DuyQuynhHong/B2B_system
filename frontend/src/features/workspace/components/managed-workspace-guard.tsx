'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';

import { useCurrentUserQuery } from '@/features/auth/auth.queries';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes, staffRoutes } from '@/lib/routes';

import {
  isManagedWorkspaceRoute,
  managedWorkspaceHome,
  signInDestination,
} from '../managed-workspace';
import { isSalesStaff, isStaffRoute, isWarehouseStaff } from '../staff-navigation';
import { canAccessWorkspacePage, isPublicWorkspacePath } from '../workspace-access';
import { WorkspaceShell } from './workspace-shell';

export function ManagedWorkspaceGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const sessionUser = useAuthStore((state) => state.session?.user);
  const syncUser = useAuthStore((state) => state.syncUser);
  const currentUser = useCurrentUserQuery();
  const user = currentUser.data?.id === sessionUser?.id ? currentUser.data : sessionUser;
  const isPublic = isPublicWorkspacePath(pathname);
  const managed = user?.managedLocation;
  const home = user && signInDestination(user);
  let redirect: string | undefined;

  if (mounted && !isPublic) {
    if (!user) {
      redirect = pathname.startsWith('/staff/') ? staffRoutes.login : appRoutes.login;
    } else if (managed && !isManagedWorkspaceRoute(pathname, managed.kind)) {
      redirect = managedWorkspaceHome(managed.kind);
    } else if ((isSalesStaff(user) || isWarehouseStaff(user)) && !isStaffRoute(pathname, user)) {
      redirect = home;
    }
  }

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (currentUser.data) {
      syncUser(currentUser.data);
    }
  }, [currentUser.data, sessionUser, syncUser]);

  useEffect(() => {
    if (redirect) {
      router.replace(redirect);
    }
  }, [redirect, router]);

  if (isPublic) {
    return children;
  }

  if (!mounted || redirect || !user || currentUser.isPending) {
    return null;
  }

  if (!currentUser.data) {
    return (
      <main className="mx-auto max-w-lg space-y-3 p-6">
        <p className="error-block" role="alert">
          Không thể kiểm tra quyền truy cập tài khoản.
        </p>
        <button className="btn" onClick={() => void currentUser.refetch()} type="button">
          Thử lại
        </button>
      </main>
    );
  }

  if (sessionUser !== currentUser.data) {
    return null;
  }

  if (!canAccessWorkspacePage(user, pathname)) {
    const checkout = pathname === appRoutes.checkout || pathname === staffRoutes.checkout;

    return (
      <WorkspaceShell
        title=""
        description=""
        hidePageHeading
        staff={pathname.startsWith('/staff/')}
      >
        <div className="error-block" role="alert">
          {checkout
            ? 'Tài khoản chưa được cấp quyền bán tại quầy.'
            : 'Tài khoản chưa được cấp quyền truy cập trang này.'}
        </div>
      </WorkspaceShell>
    );
  }

  return children;
}
