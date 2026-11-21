import { z } from 'zod';

export const supplierSchema = z.object({
  name: z.string().trim().min(1, 'Vui lòng nhập tên nhà cung cấp.'),
  phone: z.string().trim().min(1, 'Vui lòng nhập số điện thoại.'),
});

export type SupplierFormInput = z.infer<typeof supplierSchema>;
