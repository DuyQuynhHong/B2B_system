import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { LoginForm } from '@/features/auth/components/login-form';

export const metadata: Metadata = {
  title: 'Đăng nhập',
  description: 'Đăng nhập vào hệ thống quản lý vận hành B2B.',
};

export default function LoginPage() {
  return (
    <AuthPageShell
      description="Sử dụng tài khoản được doanh nghiệp cấp để tiếp tục công việc."
      eyebrow="Chào mừng trở lại"
      title="Đăng nhập hệ thống"
    >
      <LoginForm />
    </AuthPageShell>
  );
}
