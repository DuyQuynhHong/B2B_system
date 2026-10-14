import type { user_status } from '../../../../generated/prisma/enums.js';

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

export interface RoleResponse {
  id: string;
  name: string;
  description: string | null;
  createdAt: Date;
}

export interface UserResponse {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: user_status;
  role: string;
  createdAt: Date;
  updatedAt: Date;
}
