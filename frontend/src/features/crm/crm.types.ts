export const WALK_IN_CUSTOMER_CODE = 'KH_VANGLAI';

export type EntityStatus = 'ACTIVE' | 'INACTIVE';

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  data: T[];
  meta: PageMeta;
}

export interface Customer {
  id: string;
  homeBranchId?: string | null;
  code: string;
  name: string;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  birthDate: string | null;
  totalSpent?: number;
  orderCount?: number;
  address?: string | null;
  taxCode: string | null;
  email: string | null;
  phone: string | null;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ListQuery {
  page: number;
  limit: number;
  keyword?: string;
}

export interface CustomerLocation {
  branchId?: string;
  warehouseId?: string;
}

export interface CustomerListQuery extends ListQuery, CustomerLocation {
  status?: EntityStatus;
  gender?: string;
  from?: string;
  to?: string;
  excludeWalkIn?: string;
  minSpent?: string;
  maxSpent?: string;
  sort?: 'code' | 'name' | 'createdAt';
  direction?: 'asc' | 'desc';
}

export interface CustomerOrder {
  id: string;
  code: string;
  orderDate: string;
  status: string;
  totalAmount: string;
  branchName: string | null;
  items: { id: string; itemName: string; quantity: string }[];
  paymentMethods: string[];
}
