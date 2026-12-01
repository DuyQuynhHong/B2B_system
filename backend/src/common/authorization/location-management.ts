import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_CODES } from './permissions.js';

const locationPermissions = [
  'branches.read',
  'warehouses.read',
  'brands.read',
  'categories.read',
  'products.read',
  'combos.read',
  'inventory.read',
  'inventory.export',
  'inventory.write',
  'data.cost.read',
  'suppliers.read',
] as const;

const stockOperations = ['purchases.', 'stock-adjustments.', 'stock-transfers.'];
const branchOperations = ['pos.', 'orders.'];

export function managementPermissions(kind: 'branches' | 'warehouses'): string[] {
  return PERMISSION_CODES.filter(
    (permission) =>
      locationPermissions.some((code) => code === permission) ||
      stockOperations.some((prefix) => permission.startsWith(prefix)) ||
      (kind === 'branches' &&
        (permission === 'users.read' ||
          permission === 'customers.read' ||
          branchOperations.some((prefix) => permission.startsWith(prefix)))),
  );
}

export function staffPermissions(role: 'SALES' | 'WAREHOUSE', permissions: string[]) {
  const allowed =
    role === 'WAREHOUSE'
      ? managementPermissions('warehouses')
      : [...DEFAULT_ROLE_PERMISSIONS.SALES, 'pos.discount'];

  return permissions.filter((permission) => allowed.includes(permission));
}
