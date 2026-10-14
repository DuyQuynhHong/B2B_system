import type { user_status } from '../../../../generated/prisma/enums.js';
import type { RoleResponse, UserResponse } from './identity.types.js';

interface RoleRow {
  id: string;
  name: string;
  description: string | null;
  created_at: Date;
}

interface UserRow {
  id: string;
  username: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: user_status;
  created_at: Date;
  updated_at: Date;
  roles: { id: string; name: string };
}

export const userSelect = {
  id: true,
  username: true,
  full_name: true,
  email: true,
  phone: true,
  status: true,
  created_at: true,
  updated_at: true,
  roles: { select: { id: true, name: true } },
} as const;

export function mapRole(role: RoleRow): RoleResponse {
  return { id: role.id, name: role.name, description: role.description, createdAt: role.created_at };
}

export function mapUser(user: UserRow): UserResponse {
  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    role: user.roles.name,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}
