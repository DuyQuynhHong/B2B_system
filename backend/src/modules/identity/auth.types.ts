export interface AuthPrincipal {
  sessionId: string;
  userId: string;
  businessId: string;
  branchId: string | null;
  roleCode?: string;
  systemRole?: boolean;
  permissions: string[];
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
