import type { Metadata } from 'next';

import { AuthPageShell } from '@/features/auth/components/auth-page-shell';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';

export const metadata: Metadata = {
  title: 'Đặt lại mật khẩu',
  description: 'Thiết lập mật khẩu mới cho tài khoản B2B System.',
};

interface ResetPasswordPageProps {
  params: Promise<{ token: string }>;
}

export default async function ResetPasswordPage({ params }: ResetPasswordPageProps) {
  const { token } = await params;

  return (
    <AuthPageShell
      description="Tạo mật khẩu mới đủ mạnh để bảo vệ tài khoản doanh nghiệp của bạn."
      eyebrow="Bảo mật tài khoản"
      title="Đặt lại mật khẩu"
    >
      <ResetPasswordForm token={token} />
    </AuthPageShell>
  );
}
