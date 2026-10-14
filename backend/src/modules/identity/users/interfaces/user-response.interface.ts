import type { user_role, user_status } from '../../../../../generated/prisma/enums.js';

export interface UserResponse {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: user_status;
  role: user_role;
  createdAt: Date;
  updatedAt: Date;
}
