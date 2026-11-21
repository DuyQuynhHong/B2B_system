import { z } from 'zod';

export const purchaseSchema = z.object({
  supplier: z.string().trim().min(1, 'Vui lòng chọn nhà cung cấp.'),
  note: z.string().max(200),
});

export type PurchaseFormInput = z.infer<typeof purchaseSchema>;
