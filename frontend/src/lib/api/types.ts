export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiMessageSuccess {
  success: true;
  message: string;
}

export interface ApiErrorBody {
  success: false;
  statusCode: number;
  code: string;
  message: string;
  details?: string[];
}

export type UserRole =
  'ADMIN' | 'MANAGER' | 'SALES' | 'PURCHASING' | 'WAREHOUSE' | 'DELIVERY' | 'ACCOUNTANT';

export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}
