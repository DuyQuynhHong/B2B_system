import type { SupplierStatus } from './supplier-status.enum.js';

export interface SupplierResponse {
  id: string;
  code: string;
  name: string;
  taxCode: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  status: SupplierStatus;
  createdAt: string;
  updatedAt: string;
}
