import { z } from 'zod';

export const orderSchema = z.object({
  customer: z.string().trim().min(1, 'Vui lòng nhập khách hàng.'),
  total: z.string().trim().min(1, 'Vui lòng nhập giá trị đơn.'),
});

export type OrderFormInput = z.infer<typeof orderSchema>;
