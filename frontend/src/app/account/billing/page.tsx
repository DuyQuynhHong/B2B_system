import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function BillingPage() {
  return (
    <ProtectedAuthShell
      description="Quản lý gói dịch vụ và thanh toán của cửa hàng."
      title="Thanh toán"
    >
      <Link href="/account">← Tài khoản</Link>
      <p>Thông tin thanh toán sẽ được hiển thị tại đây khi dịch vụ hỗ trợ.</p>
    </ProtectedAuthShell>
  );
}
