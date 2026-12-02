import {
  ArrowLeftRight,
  Boxes,
  Package,
  PackageCheck,
  PackagePlus,
  ClipboardList,
} from 'lucide-react';

import type { AuthUser } from '@/lib/api/types';
import { appRoutes, staffRoutes } from '@/lib/routes';

export const warehouseStaffTasks = [
  { label: 'Tồn kho', href: appRoutes.inventory, permission: 'inventory.read', icon: Boxes },
  { label: 'Hàng hóa', href: appRoutes.productsList, permission: 'products.read', icon: Package },
  { label: 'Combo', href: appRoutes.combos, permission: 'combos.read', icon: Package },
  {
    label: 'Tạo đơn nhập',
    href: appRoutes.createImportOrder,
    permission: 'purchases.write',
    icon: PackagePlus,
  },
  {
    label: 'Danh sách đơn nhập',
    href: appRoutes.importOrders,
    permission: 'purchases.read',
    icon: ClipboardList,
  },
  {
    label: 'Chuyển kho',
    href: appRoutes.stockTransfers,
    permission: 'stock-transfers.read',
    icon: ArrowLeftRight,
  },
  {
    label: 'Điều chỉnh tồn kho',
    href: appRoutes.stockAdjustments,
    permission: 'stock-adjustments.read',
    icon: PackageCheck,
  },
];

export function isWarehouseStaff(user?: AuthUser) {
  return Boolean(
    user &&
    !user.managedLocation &&
    (user.role.code === 'WAREHOUSE' || user.workLocation?.kind === 'warehouses'),
  );
}

export function isSalesStaff(user?: AuthUser) {
  return user?.role.code === 'SALES' && !user.managedLocation;
}

export function staffCanRegisterSchedule(user?: AuthUser) {
  return user?.workLocation?.kind !== 'warehouses';
}

export function isStaffRoute(path: string, user: AuthUser) {
  if (
    path === staffRoutes.checkIn ||
    path === staffRoutes.profile ||
    path === staffRoutes.mySchedule
  ) {
    return true;
  }

  if (path === staffRoutes.registerSchedule) {
    return staffCanRegisterSchedule(user);
  }

  if (isWarehouseStaff(user)) {
    return (
      path === staffRoutes.warehouse ||
      warehouseStaffTasks.some(
        ({ href, permission }) => href === path && user.permissions.includes(permission),
      )
    );
  }

  return path === staffRoutes.checkout && user.permissions.includes('pos.read');
}
