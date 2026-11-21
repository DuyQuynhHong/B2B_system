import { z } from 'zod';

export const requestSchema = z.object({
  requester: z.string().trim().min(1, 'Vui lòng nhập người yêu cầu.'),
  detail: z.string().trim().min(1, 'Vui lòng nhập nội dung yêu cầu.'),
});

export type RequestFormInput = z.infer<typeof requestSchema>;
