import type { Metadata } from 'next';

import { ChangePasswordForm } from '@/features/auth/components/change-password-form';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export const metadata: Metadata = {
  title: 'Bảo mật tài khoản',
};

export default function AccountSecurityPage() {
  return (
    <ProtectedAuthShell
      description="Đổi mật khẩu định kỳ và không sử dụng lại mật khẩu ở hệ thống khác."
      title="Bảo mật tài khoản"
    >
      <ChangePasswordForm />
    </ProtectedAuthShell>
  );
}
