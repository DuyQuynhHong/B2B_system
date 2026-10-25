import type { suppliers } from '../../../../generated/prisma/client.js';
import type { SupplierResponse } from './supplier-response.interface.js';

export function toSupplierResponse(row: suppliers): SupplierResponse {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    taxCode: row.tax_code,
    email: row.email,
    phone: row.phone,
    address: row.address,
    status: row.status,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}
