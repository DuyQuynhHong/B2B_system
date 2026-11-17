import type { Field } from './types';

export const text = (key: string, label: string, required = true, max = 200): Field => ({
  key,
  label,
  required,
  max,
});

export const note = (key = 'note', label = 'Ghi chú', max = 4000): Field => ({
  key,
  label,
  kind: 'textarea',
  nullable: true,
  max,
});

export const date = (key: string, label: string, required = true): Field => ({
  key,
  label,
  kind: 'date',
  required,
  nullable: !required,
});

export const reference = (key: string, label: string, lookup?: string, required = true): Field => ({
  key,
  label,
  kind: 'uuid',
  required,
  nullable: !required,
  lookup,
});

export const choice = (
  key: string,
  label: string,
  options: readonly string[],
  required = true,
): Field => ({ key, label, kind: 'select', options, required });

export const money = (key: string, label: string, required = true): Field => ({
  key,
  label,
  kind: 'decimal',
  required,
});

export const quantity = (key = 'quantity', label = 'Số lượng'): Field => ({
  key,
  label,
  kind: 'quantity',
  required: true,
});

export const product = reference('productId', 'Sản phẩm', 'products');

export const customer = reference('customerId', 'Khách hàng', 'customers');

export const reason: Field = { ...text('reason', 'Lý do', true, 1000), kind: 'textarea' };

export const priceFields: Field[] = [
  product,
  quantity(),
  { key: 'discountPercent', label: 'Chiết khấu (%)', kind: 'percent' },
  { key: 'taxPercent', label: 'Thuế (%)', kind: 'percent' },
];
