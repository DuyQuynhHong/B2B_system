import { z } from 'zod';

export const quotationSchema = z.object({
  customer: z.string().trim().min(1, 'Vui lòng nhập khách hàng.'),
  validity: z.string().trim().min(1, 'Vui lòng nhập thời hạn báo giá.'),
});

export type QuotationFormInput = z.infer<typeof quotationSchema>;
