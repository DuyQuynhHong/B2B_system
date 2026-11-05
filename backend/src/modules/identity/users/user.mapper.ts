import type { user_role, user_status } from '../../../../generated/prisma/enums.js';
import type { UserResponse } from './interfaces/user-response.interface.js';

interface UserFields {
  id: string;
  username: string;
  full_name: string;
  email: string;
  phone: string | null;
  status: user_status;
  created_at: Date;
  updated_at: Date;
  role: user_role;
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
  role: true,
} as const;

export function toUserResponse(user: UserFields): UserResponse {
  return {
    id: user.id,
    username: user.username,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    status: user.status,
    role: user.role,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}
