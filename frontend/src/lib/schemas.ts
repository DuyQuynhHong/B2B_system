import { z } from 'zod';
import Decimal from 'decimal.js';
import { isValidPhoneNumber } from 'libphonenumber-js/max';
import type { Field, FormDefinition } from './types';

export const passwordSchema = z
  .string()
  .min(12, 'Mật khẩu tối thiểu 12 ký tự.')
  .max(128)
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])/s, 'Mật khẩu cần chữ thường, chữ hoa và chữ số.');

export const loginSchema = z.object({
  username: z.string().min(3, 'Nhập tên đăng nhập từ 3 ký tự.').max(50),
  password: z.string().min(8, 'Mật khẩu tối thiểu 8 ký tự.').max(128),
});

export const forgotSchema = z.object({ email: z.email('Email không hợp lệ.') });

export const resetSchema = z.object({
  token: z.string().min(32, 'Liên kết đặt lại không hợp lệ.').max(512),
  newPassword: passwordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: passwordSchema,
});

function validateField(field: Field, raw: string): string | undefined {
  const value = field.kind === 'password' ? raw : raw.trim();

  if (!value) {
    return field.required ? `${field.label} là bắt buộc.` : undefined;
  }

  if (field.max && value.length > field.max) {
    return `${field.label} tối đa ${field.max} ký tự.`;
  }

  if (field.min && value.length < field.min) {
    return `${field.label} tối thiểu ${field.min} ký tự.`;
  }

  if (field.validation === 'vn-phone' && !isValidPhoneNumber(value, 'VN')) {
    return 'Số điện thoại Việt Nam không hợp lệ.';
  }

  if (field.validation === 'pricing-money' && !/^(?:0|[1-9]\d{0,14})(?:\.\d{1,4})?$/.test(value)) {
    return 'Nhập số tiền không âm, không có số 0 thừa ở đầu; tối đa 4 số thập phân.';
  }

  if (field.kind === 'email' && !z.email().safeParse(value).success) {
    return 'Email không hợp lệ.';
  }

  if (field.kind === 'uuid' && !z.uuid({ version: 'v4' }).safeParse(value).success) {
    return 'Chọn bản ghi hoặc nhập UUID v4 hợp lệ.';
  }

  if (
    field.kind === 'date' &&
    (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value + 'T00:00:00Z')) ||
      new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value)
  ) {
    return 'Ngày không hợp lệ; dùng YYYY-MM-DD.';
  }

  if (
    field.kind === 'timestamp' &&
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  ) {
    return 'Nhập ISO có giây và múi giờ, ví dụ 2026-11-14T10:30:00+07:00.';
  }

  if (field.kind === 'decimal' && !/^\d{1,15}(?:\.\d{1,4})?$/.test(value)) {
    return 'Nhập số không âm, tối đa 15 chữ số nguyên và 4 số thập phân; dùng dấu chấm.';
  }

  if (
    field.kind === 'quantity' &&
    (!/^\d{1,15}(?:\.\d{1,3})?$/.test(value) || new Decimal(value).lte(0))
  ) {
    return 'Số lượng phải dương, tối đa 15 chữ số nguyên và 3 số thập phân.';
  }

  if (field.key === 'actualQuantity' && !/^\d{1,15}(?:\.\d{1,3})?$/.test(value)) {
    return 'Số thực đếm không âm, tối đa 3 số thập phân.';
  }

  if (field.kind === 'percent' && !/^(?:\d{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)$/.test(value)) {
    return 'Phần trăm từ 0 đến 100, tối đa 2 số thập phân.';
  }

  if (field.options && !field.options.includes(value)) {
    return 'Chọn một giá trị hợp lệ.';
  }

  if (field.kind === 'password' && !passwordSchema.safeParse(value).success) {
    return 'Mật khẩu 12–128 ký tự, gồm chữ hoa, chữ thường và chữ số.';
  }

  if (field.key === 'username' && !/^[A-Za-z0-9._-]{3,50}$/.test(value)) {
    return 'Tên đăng nhập 3–50 ký tự: chữ, số, dấu chấm, gạch dưới hoặc gạch ngang.';
  }

  return undefined;
}

export function buildFormSchema(definition: FormDefinition, edit = false) {
  return z
    .object({
      values: z.record(z.string(), z.string()),
      items: z.array(z.object({ values: z.record(z.string(), z.string()) })),
    })
    .superRefine((data, context) => {
      const validate = (
        fields: Field[],
        values: Record<string, string>,
        prefix: (string | number)[],
      ) => {
        for (const field of fields) {
          if (edit && field.createOnly) {
            continue;
          }

          const message = validateField(field, values[field.key] ?? '');

          if (message) {
            context.addIssue({ code: 'custom', message, path: [...prefix, field.key] });
          }
        }
      };

      validate(definition.fields, data.values, ['values']);

      if (definition.items && (!edit || definition.editItems !== false)) {
        if ((!definition.itemsOptional || !data.values.quotationId) && !data.items.length) {
          context.addIssue({
            code: 'custom',
            message: 'Thêm ít nhất một dòng hàng.',
            path: ['items'],
          });
        }

        if (data.items.length > 500) {
          context.addIssue({ code: 'custom', message: 'Tối đa 500 dòng hàng.', path: ['items'] });
        }

        const keys = new Set<string>();

        data.items.forEach((item, index) => {
          validate(definition.items ?? [], item.values, ['items', index, 'values']);
          const key =
            String(
              item.values.productId ??
                item.values.saleOrderItemId ??
                item.values.importOrderItemId ??
                '',
            ).toLowerCase() +
            (item.values.minQuantity
              ? ':' +
                (/^\d+(?:\.\d+)?$/.test(item.values.minQuantity)
                  ? new Decimal(item.values.minQuantity).toString()
                  : item.values.minQuantity)
              : '');

          if (key && keys.has(key)) {
            context.addIssue({
              code: 'custom',
              message: 'Dòng hàng hoặc bậc số lượng bị trùng.',
              path: ['items', index, 'values', definition.items?.[0]?.key ?? 'productId'],
            });
          }

          keys.add(key);
        });
      }

      for (const [start, end] of [
        ['orderDate', 'expectedDate'],
        ['orderDate', 'paymentDueDate'],
        ['validFrom', 'validUntil'],
        ['startDate', 'endDate'],
        ['invoiceDate', 'dueDate'],
      ]) {
        if (
          start &&
          end &&
          data.values[start] &&
          data.values[end] &&
          data.values[start]! > data.values[end]!
        ) {
          context.addIssue({
            code: 'custom',
            message: 'Ngày kết thúc không được trước ngày bắt đầu.',
            path: ['values', end],
          });
        }
      }

      if (
        definition.fields.some((field) => field.key === 'customerGroupId') &&
        data.values.customerGroupId &&
        data.values.customerId &&
        definition.items?.some((field) => field.key === 'price')
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Chỉ chọn khách cụ thể hoặc nhóm khách.',
          path: ['values', 'customerGroupId'],
        });
      }

      const discount = data.values.discountValue;

      const minimum = data.values.minQuantity;
      const maximum = data.values.maxQuantity;

      if (
        minimum &&
        maximum &&
        /^\d+(\.\d+)?$/.test(minimum) &&
        /^\d+(\.\d+)?$/.test(maximum) &&
        new Decimal(maximum).lt(minimum)
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Số lượng tối đa không nhỏ hơn số lượng tối thiểu.',
          path: ['values', 'maxQuantity'],
        });
      }

      if (
        data.values.discountType === 'PERCENTAGE' &&
        discount &&
        /^\d+(\.\d+)?$/.test(discount) &&
        new Decimal(discount).gt(100)
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Chiết khấu phần trăm không vượt 100.',
          path: ['values', 'discountValue'],
        });
      }
    });
}
