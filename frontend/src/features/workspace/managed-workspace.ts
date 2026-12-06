import type { AuthUser, ManagedLocation } from '@/lib/api/types';
import { appRoutes, staffRoutes } from '@/lib/routes';

import { workspaceNavigation, type WorkspaceNavigationGroup } from './workspace-navigation';
import { isSalesStaff, isWarehouseStaff } from './staff-navigation';

const commonRoutes = new Set<string>([
  appRoutes.inventory,
  appRoutes.productsList,
  appRoutes.combos,
  appRoutes.createImportOrder,
  appRoutes.importOrders,
  appRoutes.stockTransfers,
  appRoutes.stockAdjustments,
  appRoutes.staffWorkforce,
  appRoutes.staffSchedule,
]);

const branchRoutes = new Set<string>([
  appRoutes.orders,
  appRoutes.createOrder,
  appRoutes.checkout,
  appRoutes.promotions,
  appRoutes.customers,
]);

export function managedWorkspaceHome(kind: ManagedLocation['kind']) {
  return kind === 'branches' ? '/manage/branch' : '/manage/warehouse';
}

export function signInDestination(user: AuthUser, staff = false) {
  if (user.managedLocation) {
    return managedWorkspaceHome(user.managedLocation.kind);
  }

  if (isWarehouseStaff(user)) {
    return staffRoutes.warehouse;
  }

  return staff || isSalesStaff(user) ? staffRoutes.checkIn : appRoutes.dashboard;
}

export function isManagedWorkspaceRoute(path: string, kind: ManagedLocation['kind']) {
  return (
    path === managedWorkspaceHome(kind) ||
    path === appRoutes.accountSecurity ||
    commonRoutes.has(path) ||
    (kind === 'branches' &&
      (branchRoutes.has(path) ||
        /^\/sales\/orders\/[^/]+$/.test(path) ||
        path.startsWith(`${appRoutes.customers}/`)))
  );
}

export function managementNavigation(kind: ManagedLocation['kind']): WorkspaceNavigationGroup[] {
  const dashboard = workspaceNavigation[0]!.items[0]!;
  const groups = workspaceNavigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => isManagedWorkspaceRoute(item.href, kind)),
    }))
    .filter((group) => group.items.length > 0);

  return [
    {
      label: 'Quản lý',
      collapsible: false,
      items: [
        { ...dashboard, href: managedWorkspaceHome(kind) },
        { label: 'Tồn kho', href: appRoutes.inventory },
      ],
    },
    ...groups,
  ];
}
