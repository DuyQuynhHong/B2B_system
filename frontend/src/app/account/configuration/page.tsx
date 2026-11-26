import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function ConfigurationPage() {
  return (
    <ProtectedAuthShell description="Thông tin và cấu hình cửa hàng." title="Cấu hình">
      <Link href="/account">← Tài khoản</Link>
      <p>Cấu hình cửa hàng sẽ được hiển thị tại đây khi dịch vụ hỗ trợ.</p>
    </ProtectedAuthShell>
  );
}
