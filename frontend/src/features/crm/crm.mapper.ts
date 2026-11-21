import type { CustomerInput, CustomerPayload } from './crm.schema';
import type { Customer } from './crm.types';

export function toCustomerFormValues(customer?: Customer | null): CustomerInput {
  return {
    code: customer?.code ?? '',
    name: customer?.name ?? '',
    taxCode: customer?.taxCode ?? '',
    email: customer?.email ?? '',
    phone: customer?.phone ?? '',
    customerGroupId: customer?.customerGroup?.id ?? '',
  };
}

export function toCustomerUpdatePayload(input: CustomerPayload) {
  return {
    name: input.name,
    taxCode: input.taxCode,
    email: input.email,
    phone: input.phone,
    customerGroupId: input.customerGroupId,
  };
}

export function formatCustomerStatus(status: Customer['status']): string {
  return status === 'ACTIVE' ? 'Hoạt động' : 'Ngừng hoạt động';
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(value));
}
