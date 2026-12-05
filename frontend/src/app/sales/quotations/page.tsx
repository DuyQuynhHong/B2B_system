import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { QuotationsScreen } from '@/features/sales/quotations-screen';

export default function QuotationsPage() {
  return (
    <ProtectedAuthShell title="Báo giá" description="">
      <QuotationsScreen />
    </ProtectedAuthShell>
  );
}
