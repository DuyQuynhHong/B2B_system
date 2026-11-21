import type { CustomerInput, CustomerPayload } from './crm.schema';
import type { Customer } from './crm.types';

export function toCustomerFormValues(customer?: Customer | null): CustomerInput {
  return {
    code: customer?.code ?? '',
    name: customer?.name ?? '',
    address: customer?.address ?? '',
    email: customer?.email ?? '',
    phone: customer?.phone ?? '',
  };
}

export function toCustomerUpdatePayload(input: CustomerPayload) {
  return {
    name: input.name,
    address: input.address,
    email: input.email,
    phone: input.phone,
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
