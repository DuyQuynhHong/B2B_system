import type { Metadata } from 'next';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { CustomerDetailScreen } from '@/features/crm/components/customer-detail-screen';

export const metadata: Metadata = { title: 'Chi tiết khách hàng' };

export default async function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <ProtectedAuthShell
      description="Theo dõi hồ sơ, người liên hệ, địa chỉ và công nợ của khách hàng."
      title="Chi tiết khách hàng"
    >
      <CustomerDetailScreen customerId={id} />
    </ProtectedAuthShell>
  );
}
