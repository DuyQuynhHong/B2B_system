'use client';

import { usePathname, useRouter } from 'next/navigation';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';

import { notify } from '@/components/ui/action-feedback';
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
import { useWorkspaceLocation } from '../workspace-location.store';
import { WorkspaceShell } from './workspace-shell';

export function ManagedWorkspaceGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const location = useWorkspaceLocation();
  const [mounted, setMounted] = useState(false);
  const sessionUser = useAuthStore((state) => state.session?.user);
  const syncUser = useAuthStore((state) => state.syncUser);
  const currentUser = useCurrentUserQuery();
  const user = currentUser.data?.id === sessionUser?.id ? currentUser.data : sessionUser;
  const userId = user?.id;
  const assigned = Boolean(user?.managedLocation ?? user?.workLocation);
  const scope = location ? `${location.kind}:${location.id}` : 'chain';
  const scopeName = location?.name ?? 'Toàn bộ chuỗi';
  const previousScope = useRef<{ userId: string | undefined; scope: string }>(undefined);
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

  useEffect(() => {
    const previous = previousScope.current;

    previousScope.current = { userId, scope };

    if (userId && !assigned && previous?.userId === userId && previous.scope !== scope) {
      notify(`Đã chuyển sang: ${scopeName}`, 'success', 6000);
    }
  }, [assigned, scope, scopeName, userId]);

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

  if (!canAccessWorkspacePage(user, pathname, location?.kind)) {
    const checkout = pathname === appRoutes.checkout || pathname === staffRoutes.checkout;

    return (
      <WorkspaceShell
        title=""
        description=""
        hidePageHeading
        staff={pathname.startsWith('/staff/')}
      >
        <div className="error-block" role="alert">
          {location?.kind === 'warehouses' && pathname === appRoutes.promotions
            ? 'Khuyến mãi chỉ áp dụng tại chi nhánh bán hàng.'
            : location?.kind === 'warehouses' &&
                (pathname === appRoutes.customers || pathname.startsWith(`${appRoutes.customers}/`))
              ? 'Hãy chọn một chi nhánh hoặc phạm vi tổng để xem khách hàng.'
              : checkout
                ? 'Tài khoản chưa được cấp quyền bán tại quầy.'
                : 'Tài khoản chưa được cấp quyền truy cập trang này.'}
        </div>
      </WorkspaceShell>
    );
  }

  if (
    location?.kind === 'warehouses' &&
    (pathname === appRoutes.cashDrawersToday || pathname === appRoutes.cashDrawersHistory)
  ) {
    return (
      <WorkspaceShell title="Két tiền" description="Két tiền được quản lý tại chi nhánh bán hàng.">
        <p className="text-sm text-muted">Hãy chọn một chi nhánh để xem két tiền.</p>
      </WorkspaceShell>
    );
  }

  return <Fragment key={scope}>{children}</Fragment>;
}
