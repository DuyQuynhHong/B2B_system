import { z } from 'zod';

export const productSchema = z.object({
  code: z.string().trim().min(1, 'Vui lòng nhập mã sản phẩm.'),
  name: z.string().trim().min(1, 'Vui lòng nhập tên sản phẩm.'),
  owner: z.string().trim().min(1, 'Vui lòng nhập đơn vị tính.'),
});

export type ProductFormInput = z.infer<typeof productSchema>;
