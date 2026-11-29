import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { LoginForm } from '@/features/auth/components/login-form';

export const metadata: Metadata = { title: 'Đăng nhập nhân viên' };

export default function StaffLoginPage() {
  return (
    <AuthPageShell
      description="Sử dụng tài khoản được doanh nghiệp cấp để vào khu vực làm việc."
      eyebrow="Khu vực nhân viên"
      title="Đăng nhập nhân viên"
    >
      <LoginForm staff />
    </AuthPageShell>
  );
}
