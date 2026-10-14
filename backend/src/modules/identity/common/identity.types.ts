export const SYSTEM_ROLES = ['ADMIN', 'MANAGER', 'SALES', 'WAREHOUSE', 'ACCOUNTANT'] as const;
export type SystemRole = typeof SYSTEM_ROLES[number];

export interface AuthenticatedUser {
  id: string;
  username: string;
  role: string;
  sessionId: string;
  accessTokenId: string;
}

export interface AuthenticatedRequest {
  user: AuthenticatedUser;
}
