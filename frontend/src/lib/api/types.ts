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

export type UserRole = 'MANAGER' | 'SALES' | 'WAREHOUSE' | 'ACCOUNTANT';

export interface AuthUser {
  id: string;
  businessId: string;
  branchId: string | null;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  firstName?: string | null;
  lastName?: string | null;
  gender?: string | null;
  dob?: string | null;
  address?: string | null;
  role: { id: string; code: UserRole; name: string };
  permissions: string[];
  business: { id: string; code: string; name: string };
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  accessTokenExpiresAt?: string;
  refreshExpiresAt: string;
  user: AuthUser;
}
