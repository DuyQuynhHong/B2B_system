import type { Metadata } from 'next';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { CustomerGroupsScreen } from '@/features/crm/components/catalog-screens';

export const metadata: Metadata = { title: 'Nhóm khách hàng' };

export default function CustomerGroupsPage() {
  return (
    <ProtectedAuthShell
      title="Nhóm khách hàng"
      description="Phân loại khách hàng theo chính sách bán hàng và chăm sóc."
    >
      <CustomerGroupsScreen />
    </ProtectedAuthShell>
  );
}
