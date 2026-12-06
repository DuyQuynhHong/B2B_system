import { z } from 'zod';

export const customerSchema = z.object({
  homeBranchId: z.uuid().nullable().optional(),
  gender: z.enum(['', 'MALE', 'FEMALE', 'OTHER']).transform((value) => value || null),
  birthDate: z
    .string()
    .refine(
      (value) =>
        !value ||
        (z.iso.date().safeParse(value).success &&
          value <= new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })),
      'Ngày sinh không hợp lệ hoặc ở tương lai.',
    )
    .transform((value) => value || null),
  code: z.string().trim().max(50),
  name: z.string().trim().min(1, 'Nhập tên khách hàng.').max(250),
  email: z
    .string()
    .trim()
    .max(254, 'Tối đa 254 ký tự.')
    .refine((value) => !value || z.email().safeParse(value).success, 'Email không hợp lệ.')
    .transform((value) => value || null),
  phone: z
    .string()
    .trim()
    .max(30)
    .transform((value) => value || null),
  address: z
    .string()
    .trim()
    .max(200)
    .transform((value) => value || null),
});

export type CustomerInput = z.input<typeof customerSchema>;

export type CustomerPayload = z.output<typeof customerSchema>;
