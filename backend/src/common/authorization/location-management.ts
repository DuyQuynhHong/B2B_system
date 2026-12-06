import { DEFAULT_ROLE_PERMISSIONS, LOCATION_MANAGER_ROLES } from './permissions.js';

export function managementPermissions(kind: 'branches' | 'warehouses'): readonly string[] {
  return DEFAULT_ROLE_PERMISSIONS[LOCATION_MANAGER_ROLES[kind]];
}

export function staffPermissions(role: 'SALES' | 'WAREHOUSE', permissions: string[]) {
  const allowed = rolePermissionScope(role)!;

  return permissions.filter((permission) => allowed.includes(permission));
}

export function rolePermissionScope(code: unknown): readonly string[] | undefined {
  switch (code) {
    case LOCATION_MANAGER_ROLES.branches:
      return managementPermissions('branches');
    case LOCATION_MANAGER_ROLES.warehouses:
      return managementPermissions('warehouses');
    case 'WAREHOUSE':
      return [...managementPermissions('warehouses'), 'deliveries.my'];
    case 'SALES':
      return [...DEFAULT_ROLE_PERMISSIONS.SALES, 'pos.discount', 'deliveries.my'];
    default:
      return undefined;
  }
}
