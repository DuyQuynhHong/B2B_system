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

export type UserRole = 'MANAGER' | 'BRANCH_MANAGER' | 'WAREHOUSE_MANAGER' | 'SALES' | 'WAREHOUSE';

export interface ManagedLocation {
  kind: 'branches' | 'warehouses';
  id: string;
  name: string;
}

export interface AuthUser {
  id: string;
  businessId: string;
  branchId: string | null;
  warehouseId?: string | null;
  managedLocation?: ManagedLocation;
  workLocation?: ManagedLocation;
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
