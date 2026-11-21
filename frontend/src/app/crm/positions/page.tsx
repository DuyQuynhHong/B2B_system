import type { Metadata } from 'next';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { PositionsScreen } from '@/features/crm/components/catalog-screens';

export const metadata: Metadata = { title: 'Chức vụ liên hệ' };

export default function PositionsPage() {
  return (
    <ProtectedAuthShell
      title="Chức vụ liên hệ"
      description="Chuẩn hóa chức vụ của người liên hệ trong hồ sơ khách hàng."
    >
      <PositionsScreen />
    </ProtectedAuthShell>
  );
}
