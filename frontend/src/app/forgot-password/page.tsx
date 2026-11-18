import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form';

export const metadata: Metadata = {
  title: 'Quên mật khẩu',
  description: 'Yêu cầu hướng dẫn đặt lại mật khẩu B2B System.',
};

export default function ForgotPasswordPage() {
  return (
    <AuthPageShell
      description="Nhập email công việc để nhận liên kết đặt lại mật khẩu."
      eyebrow="Khôi phục tài khoản"
      title="Quên mật khẩu"
    >
      <ForgotPasswordForm />
    </AuthPageShell>
  );
}
