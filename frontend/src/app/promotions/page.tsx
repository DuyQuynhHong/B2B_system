import type { Metadata } from 'next';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { PromotionsScreen } from '@/features/promotions/components/promotions-screen';

export const metadata: Metadata = { title: 'Khuyến mãi' };

export default function PromotionsPage() {
  return (
    <ProtectedAuthShell
      hidePageHeading
      description="Quản lý các chương trình khuyến mãi và mã giảm giá."
      title="Khuyến mãi"
    >
      <PromotionsScreen />
    </ProtectedAuthShell>
  );
}
