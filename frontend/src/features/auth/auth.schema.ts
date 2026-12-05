import { z } from 'zod';

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên đăng nhập.')
    .min(3, 'Tên đăng nhập phải có ít nhất 3 ký tự.')
    .max(50, 'Tên đăng nhập không được vượt quá 50 ký tự.'),
  password: z
    .string()
    .min(1, 'Vui lòng nhập mật khẩu.')
    .min(12, 'Mật khẩu phải có ít nhất 12 ký tự.')
    .max(128, 'Mật khẩu không được vượt quá 128 ký tự.'),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập email.')
    .email('Email không đúng định dạng.')
    .max(255, 'Email không được vượt quá 255 ký tự.'),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

const accountPasswordSchema = z
  .string()
  .min(1, 'Vui lòng nhập mật khẩu mới.')
  .min(12, 'Mật khẩu phải có ít nhất 12 ký tự.')
  .max(128, 'Mật khẩu không được vượt quá 128 ký tự.')
  .regex(/[a-z]/, 'Mật khẩu phải có ít nhất một chữ thường.')
  .regex(/[A-Z]/, 'Mật khẩu phải có ít nhất một chữ hoa.')
  .regex(/[0-9]/, 'Mật khẩu phải có ít nhất một chữ số.');

export const registerSchema = z
  .object({
    businessName: z.string().trim().min(1, 'Vui lòng nhập tên cửa hàng.').max(200),
    firstName: z.string().trim().min(1, 'Vui lòng nhập họ.').max(49),
    lastName: z.string().trim().min(1, 'Vui lòng nhập tên.').max(50),
    phone: z
      .string()
      .trim()
      .regex(/^0[0-9]{9}$/, 'Nhập số điện thoại 10 chữ số, bắt đầu bằng 0.'),
    email: z.string().trim().email('Email không đúng định dạng.').max(254),
    password: accountPasswordSchema,
    confirmPassword: z.string().min(1, 'Vui lòng nhập lại mật khẩu.'),
  })
  .refine((input) => input.password === input.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

export type RegisterInput = z.infer<typeof registerSchema>;

export const resetPasswordSchema = z
  .object({
    newPassword: accountPasswordSchema,
    confirmPassword: z.string().min(1, 'Vui lòng nhập lại mật khẩu mới.'),
  })
  .refine((input) => input.newPassword === input.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Vui lòng nhập mật khẩu hiện tại.')
      .min(12, 'Mật khẩu hiện tại phải có ít nhất 12 ký tự.')
      .max(128, 'Mật khẩu hiện tại không được vượt quá 128 ký tự.'),
    newPassword: accountPasswordSchema,
    confirmPassword: z.string().min(1, 'Vui lòng nhập lại mật khẩu mới.'),
  })
  .refine((input) => input.currentPassword !== input.newPassword, {
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại.',
    path: ['newPassword'],
  })
  .refine((input) => input.newPassword === input.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp.',
    path: ['confirmPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
