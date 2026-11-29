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

export interface CustomerGroup {
  id: string;
  name: string;
  description: string | null;
}

export interface Position {
  id: string;
  name: string;
}

export interface Customer {
  id: string;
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
  customerGroup: CustomerGroup | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerContact {
  id: string;
  customerId: string;
  name: string;
  phone: string | null;
  email: string | null;
  position: Position | null;
  isPrimary: boolean;
}

export interface CustomerAddress {
  id: string;
  customerId: string;
  address: string;
  province: string | null;
  district: string | null;
  ward: string | null;
  isDefault: boolean;
}

export interface CustomerDetail extends Customer {
  contacts: CustomerContact[];
  addresses: CustomerAddress[];
}

export interface CustomerReceivables {
  customerId: string;
  issuedAmount: string;
  paidAmount: string;
  outstandingAmount: string;
  overdueAmount: string;
  invoices: unknown[];
}

export interface ListQuery {
  page: number;
  limit: number;
  keyword?: string;
}

export interface CustomerListQuery extends ListQuery {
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
