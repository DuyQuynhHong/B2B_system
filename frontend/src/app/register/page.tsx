import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { RegisterForm } from '@/features/auth/components/register-form';

export const metadata: Metadata = {
  title: 'Đăng ký',
  description: 'Tạo tài khoản sử dụng hệ thống DH Kiot.',
};

export default function RegisterPage() {
  return (
    <AuthPageShell
      description="Tạo tài khoản quản lý chuỗi cửa hàng của bạn ngay hôm nay."
      title="Đăng ký tài khoản iKiot"
      variant="register"
    >
      <RegisterForm />
    </AuthPageShell>
  );
}
