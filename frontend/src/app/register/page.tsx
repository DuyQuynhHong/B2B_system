import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { RegisterForm } from '@/features/auth/components/register-form';

export const metadata: Metadata = {
  title: 'Đăng ký',
  description: 'Tạo tài khoản sử dụng hệ thống iKiot.',
};

export default function RegisterPage() {
  return (
    <AuthPageShell
      description="Tạo tài khoản mới để bắt đầu quản lý hoạt động kinh doanh."
      eyebrow="Chào mừng bạn"
      title="Đăng ký tài khoản"
    >
      <RegisterForm />
    </AuthPageShell>
  );
}
