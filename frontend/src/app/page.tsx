import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { LoginForm } from '@/features/auth/components/login-form';

export const metadata: Metadata = {
  title: 'Đăng nhập',
  description: 'Đăng nhập vào hệ thống iKiot.',
};

export default function LoginPage() {
  return (
    <AuthPageShell
      description="Nhập tên đăng nhập và mật khẩu để vào hệ thống."
      title="Đăng nhập tài khoản"
      variant="login"
    >
      <LoginForm />
    </AuthPageShell>
  );
}
