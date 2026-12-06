import type { AuthUser, ManagedLocation } from '@/lib/api/types';
import { appRoutes, staffRoutes } from '@/lib/routes';

import { canManageHolidays } from './holiday-access';

const permissionsByPath: Readonly<Record<string, string | readonly string[]>> = {
  [appRoutes.dashboard]: [
    'dashboard.overview',
    'dashboard.inventory-alerts',
    'dashboard.order-status',
    'dashboard.recent-orders',
    'dashboard.branch-performance',
    'dashboard.products',
    'dashboard.revenue',
    'reports.products',
  ],
  [appRoutes.reports]: [
    'reports.sales',
    'reports.products',
    'reports.customers',
    'reports.cashflow',
    'reports.inventory',
    'orders.read',
  ],
  [appRoutes.employeeReports]: 'reports.employees',
  [appRoutes.revenueReports]: 'reports.sales',
  [appRoutes.cashReconciliation]: 'cash-settlements.read',
  [appRoutes.cashflow]: 'cashbook.read',
  [appRoutes.staffs]: 'users.read',
  [appRoutes.staffRoles]: 'roles.read',
  [appRoutes.staffSchedule]: 'employee-schedules.read',
  [appRoutes.productsList]: 'products.read',
  '/catalog/products': 'products.read',
  [appRoutes.inventory]: 'inventory.read',
  [appRoutes.categories]: 'categories.read',
  [appRoutes.brands]: 'brands.read',
  [appRoutes.combos]: 'combos.read',
  [appRoutes.exchangeSuppliers]: 'suppliers.read',
  '/procurement/suppliers': 'suppliers.read',
  [appRoutes.purchaseOrders]: 'purchases.read',
  [appRoutes.importOrders]: 'purchases.read',
  [appRoutes.createImportOrder]: 'purchases.write',
  [appRoutes.stockTransfers]: 'stock-transfers.read',
  [appRoutes.stockAdjustments]: 'stock-adjustments.read',
  [appRoutes.createOrder]: 'orders.write',
  [appRoutes.orders]: 'orders.read',
  [appRoutes.orderReturns]: 'returns.read',
  [appRoutes.invoices]: 'invoices.read',
  [appRoutes.fulfillments]: 'orders.read',
  [appRoutes.shipments]: 'deliveries.read',
  [appRoutes.shipper]: 'deliveries.my',
  [appRoutes.cashDrawersToday]: 'cash-settlements.read',
  [appRoutes.cashDrawersHistory]: 'cash-settlements.read',
  [appRoutes.customers]: 'customers.read',
  [appRoutes.promotions]: 'promotions.read',
  [appRoutes.storeConfiguration]: 'business.read',
  '/account/configuration/branches': 'branches.read',
  '/account/configuration/warehouses': 'warehouses.read',
  '/account/billing': 'subscriptions.read',
  [appRoutes.checkout]: 'pos.read',
  [staffRoutes.checkout]: 'pos.read',
};

const publicPaths = new Set<string>([
  '/',
  appRoutes.landing,
  appRoutes.login,
  appRoutes.register,
  appRoutes.forgotPassword,
  staffRoutes.login,
]);

export function isPublicWorkspacePath(path: string) {
  return publicPaths.has(path) || path.startsWith('/reset-password/');
}

const branchOnlyRoutes = new Set<string>([
  appRoutes.checkout,
  staffRoutes.checkout,
  appRoutes.promotions,
  appRoutes.customers,
]);

export function canAccessWorkspacePage(
  user: AuthUser,
  path: string,
  selectedKind?: ManagedLocation['kind'],
) {
  const assignedKind = user.managedLocation?.kind ?? user.workLocation?.kind;
  const warehouseAssigned =
    assignedKind === 'warehouses' || (!assignedKind && !user.branchId && Boolean(user.warehouseId));
  const viewingWarehouse = (assignedKind ?? selectedKind) === 'warehouses' || warehouseAssigned;

  if (path === appRoutes.createOrder && warehouseAssigned) {
    return false;
  }

  if (
    viewingWarehouse &&
    (branchOnlyRoutes.has(path) || path.startsWith(`${appRoutes.customers}/`))
  ) {
    return false;
  }

  if (
    path.startsWith(appRoutes.storeConfiguration) &&
    (user.managedLocation || user.workLocation || user.branchId || user.warehouseId)
  ) {
    return false;
  }

  if (path === appRoutes.staffHolidays) {
    return canManageHolidays(user);
  }

  if (path === appRoutes.staffWorkforce || path === appRoutes.staffSchedule) {
    return Boolean(
      user.managedLocation ||
      (!user.workLocation &&
        user.permissions.includes('employee-schedules.read') &&
        !user.branchId &&
        !user.warehouseId),
    );
  }

  if (path.startsWith('/manage/')) {
    return (
      path ===
      (user.managedLocation?.kind === 'branches'
        ? '/manage/branch'
        : user.managedLocation?.kind === 'warehouses'
          ? '/manage/warehouse'
          : undefined)
    );
  }

  const resource =
    path.startsWith(`${appRoutes.orders}/`) && path !== appRoutes.createOrder
      ? appRoutes.orders
      : path.startsWith(`${appRoutes.customers}/`)
        ? appRoutes.customers
        : path;
  const rule = permissionsByPath[resource];

  if (!rule) {
    return true;
  }

  return typeof rule === 'string'
    ? user.permissions.includes(rule)
    : rule.some((permission) => user.permissions.includes(permission));
}
