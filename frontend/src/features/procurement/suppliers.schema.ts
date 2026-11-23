import { z } from 'zod';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .transform((value) => value || null);

export const supplierSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên nhà cung cấp.')
    .max(250, 'Tên nhà cung cấp tối đa 250 ký tự.'),
  contactName: optionalText(250),
  phone: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập số điện thoại.')
    .regex(/^\d{10,11}$/, 'Số điện thoại phải có 10–11 chữ số.'),
  email: z
    .string()
    .trim()
    .max(254, 'Email tối đa 254 ký tự.')
    .refine((value) => !value || z.email().safeParse(value).success, 'Email không hợp lệ.')
    .transform((value) => value || null),
  creditLimit: z
    .string()
    .trim()
    .refine(
      (value) =>
        !value ||
        (/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(value) && value.replaceAll('.', '').length <= 16),
      'Hạn mức tín dụng phải là số nguyên không âm, tối đa 16 chữ số.',
    )
    .transform((value) => value.replaceAll('.', '') || null),
  address: optionalText(200),
});

export type SupplierFormInput = z.input<typeof supplierSchema>;

export type SupplierPayload = z.output<typeof supplierSchema>;
