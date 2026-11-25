import { z } from 'zod';

const optionalMoney = z
  .string()
  .trim()
  .refine((value) => !value || /^\d{1,16}(?:\.\d{1,4})?$/.test(value), 'Số tiền không hợp lệ.')
  .transform((value) => value || null);

const optionalLimit = z
  .string()
  .trim()
  .refine(
    (value) => !value || (/^\d+$/.test(value) && Number(value) > 0),
    'Giới hạn phải là số nguyên lớn hơn 0.',
  )
  .transform((value) => (value ? Number(value) : null));

export const promotionSchema = z
  .object({
    name: z.string().trim().min(1, 'Nhập tên chương trình.').max(200, 'Tối đa 200 ký tự.'),
    description: z
      .string()
      .trim()
      .max(2000, 'Tối đa 2.000 ký tự.')
      .transform((value) => value || null),
    discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    discountValue: z
      .string()
      .trim()
      .refine(
        (value) => /^\d{1,16}(?:\.\d{1,4})?$/.test(value) && Number(value) > 0,
        'Giá trị giảm phải lớn hơn 0.',
      ),
    maxDiscountAmount: optionalMoney,
    minOrderAmount: z
      .string()
      .trim()
      .refine(
        (value) => /^\d{1,16}(?:\.\d{1,4})?$/.test(value),
        'Giá trị đơn tối thiểu không hợp lệ.',
      ),
    allBranches: z.boolean(),
    branchIds: z.array(z.string()),
    scope: z.enum(['ALL', 'CATEGORY', 'PRODUCT']),
    categoryIds: z.array(z.string()).max(100, 'Chọn tối đa 100 danh mục.'),
    productIds: z.array(z.string()).max(100, 'Chọn tối đa 100 sản phẩm.'),
    startDate: z.iso.date('Chọn ngày bắt đầu.'),
    endDate: z.iso.date('Chọn ngày kết thúc.'),
    allowStacking: z.boolean(),
    usageLimit: optionalLimit,
    perCustomerLimit: optionalLimit,
  })
  .superRefine((value, context) => {
    if (value.discountType === 'PERCENTAGE' && Number(value.discountValue) > 100) {
      context.addIssue({
        code: 'custom',
        path: ['discountValue'],
        message: 'Mức giảm phần trăm không được vượt quá 100%.',
      });
    }

    if (!value.allBranches && value.branchIds.length === 0) {
      context.addIssue({
        code: 'custom',
        path: ['branchIds'],
        message: 'Chọn ít nhất một chi nhánh áp dụng.',
      });
    }

    if (value.scope === 'CATEGORY' && !value.categoryIds.length) {
      context.addIssue({
        code: 'custom',
        path: ['categoryIds'],
        message: 'Chọn danh mục áp dụng.',
      });
    }

    if (value.scope === 'PRODUCT' && !value.productIds.length) {
      context.addIssue({ code: 'custom', path: ['productIds'], message: 'Chọn sản phẩm áp dụng.' });
    }

    if (value.endDate < value.startDate) {
      context.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'Ngày kết thúc phải từ ngày bắt đầu trở đi.',
      });
    }
  });

export type PromotionInput = z.input<typeof promotionSchema>;

export type PromotionFormValue = z.output<typeof promotionSchema>;

export interface PromotionPayload {
  name: string;
  description: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: string;
  maxDiscountAmount: string | null;
  minOrderAmount: string;
  branchIds: string[];
  scope: 'ALL' | 'CATEGORY' | 'PRODUCT';
  categoryIds: string[];
  productIds: string[];
  startAt: string;
  endAt: string;
  allowStacking: boolean;
  usageLimit: number | null;
  perCustomerLimit: number | null;
}

export function promotionPayload(value: PromotionFormValue): PromotionPayload {
  return {
    name: value.name,
    description: value.description,
    discountType: value.discountType,
    discountValue: value.discountValue,
    maxDiscountAmount: value.discountType === 'PERCENTAGE' ? value.maxDiscountAmount : null,
    minOrderAmount: value.minOrderAmount,
    branchIds: value.allBranches ? [] : value.branchIds,
    scope: value.scope,
    categoryIds: value.scope === 'CATEGORY' ? value.categoryIds : [],
    productIds: value.scope === 'PRODUCT' ? value.productIds : [],
    startAt: new Date(`${value.startDate}T00:00:00+07:00`).toISOString(),
    endAt: new Date(`${value.endDate}T23:59:59.999+07:00`).toISOString(),
    allowStacking: value.allowStacking,
    usageLimit: value.usageLimit,
    perCustomerLimit: value.perCustomerLimit,
  };
}
