import { z } from 'zod';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .transform((value) => value || null);

export const customerSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã khách hàng.').max(30, 'Tối đa 30 ký tự.'),
  name: z.string().trim().min(1, 'Nhập tên khách hàng.').max(200, 'Tối đa 200 ký tự.'),
  taxCode: optionalText(30),
  email: z
    .string()
    .trim()
    .max(255, 'Tối đa 255 ký tự.')
    .refine((value) => !value || z.email().safeParse(value).success, 'Email không hợp lệ.')
    .transform((value) => value || null),
  phone: z.string().regex(/^[0-9]{10,11}$/, {
    message: 'Số điện thoại phải có 10–11 chữ số',
  }),
  customerGroupId: z.string().transform((value) => value || null),
});

export const customerGroupSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên nhóm.').max(100, 'Tối đa 100 ký tự.'),
  description: optionalText(500),
});

export const positionSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên chức vụ.').max(100, 'Tối đa 100 ký tự.'),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, 'Nhập tên người liên hệ.').max(120, 'Tối đa 120 ký tự.'),
  phone: z.string().regex(/^[0-9]{10,11}$/, {
    message: 'Số điện thoại phải có 10–11 chữ số',
  }),
  email: z
    .string()
    .trim()
    .max(255, 'Tối đa 255 ký tự.')
    .refine((value) => !value || z.email().safeParse(value).success, 'Email không hợp lệ.')
    .transform((value) => value || null),
  positionId: z.string().transform((value) => value || null),
  isPrimary: z.boolean(),
});

export const addressSchema = z.object({
  address: z.string().trim().min(1, 'Nhập địa chỉ.').max(500, 'Tối đa 500 ký tự.'),
  province: optionalText(100),
  district: optionalText(100),
  ward: optionalText(100),
  isDefault: z.boolean(),
});

export type CustomerInput = z.input<typeof customerSchema>;

export type CustomerPayload = z.output<typeof customerSchema>;

export type CustomerGroupInput = z.input<typeof customerGroupSchema>;

export type CustomerGroupPayload = z.output<typeof customerGroupSchema>;

export type PositionInput = z.input<typeof positionSchema>;

export type ContactInput = z.input<typeof contactSchema>;

export type ContactPayload = z.output<typeof contactSchema>;

export type AddressInput = z.input<typeof addressSchema>;

export type AddressPayload = z.output<typeof addressSchema>;
