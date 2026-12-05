export interface ManagedLocation {
  kind: 'branches' | 'warehouses';
  id: string;
  name: string;
}

export interface AuthPrincipal {
  sessionId: string;
  userId: string;
  businessId: string;
  roleCode?: string;
  branchId: string | null;
  warehouseId?: string | null;
  managedLocation?: ManagedLocation;
  workLocation?: ManagedLocation;
  isBusinessManager?: boolean;
  permissions: string[];
}

export function assignedLocation(
  principal: Pick<AuthPrincipal, 'managedLocation' | 'workLocation'>,
) {
  return principal.managedLocation ?? principal.workLocation;
}

export function isLocationScoped(principal: AuthPrincipal) {
  return Boolean(assignedLocation(principal) || principal.branchId || principal.warehouseId);
}

export interface AuthRequest {
  headers: { authorization?: string };
  ip?: string;
  principal?: AuthPrincipal;
}

export const BUSINESS_PERMISSIONS = [
  'business.read',
  'business.update',
  'business.usage.read',
  'business.limits.read',
] as const;

export const ACCESS_TOKEN_SECONDS = 15 * 60;

export const REFRESH_TOKEN_SECONDS = 30 * 24 * 60 * 60;

export const RESET_TOKEN_SECONDS = 30 * 60;
