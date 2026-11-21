import type { Metadata } from 'next';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { CustomersScreen } from '@/features/crm/components/customers-screen';

export const metadata: Metadata = { title: 'Khách hàng' };

export default function CustomersPage() {
  return (
    <ProtectedAuthShell
      hidePageHeading
      description="Quản lý hồ sơ, thông tin liên hệ và trạng thái khách hàng."
      title="Khách hàng"
    >
      <CustomersScreen />
    </ProtectedAuthShell>
  );
}
