import type { Metadata } from 'next';
import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { appRoutes } from '@/lib/routes';

export const metadata: Metadata = {
  title: 'Không gian làm việc',
};

export default function DashboardPage() {
  return (
    <ProtectedAuthShell
      description="Phiên đăng nhập đã sẵn sàng. Các module nghiệp vụ sẽ được bổ sung vào không gian này."
      title="Không gian làm việc"
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h2 className="font-semibold text-slate-950">Tài khoản và bảo mật</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Quản lý mật khẩu và kiểm tra các thiết lập bảo mật của tài khoản.
        </p>
        <Link
          className="mt-5 inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          href={appRoutes.accountSecurity}
        >
          Mở cài đặt bảo mật
        </Link>
      </section>
    </ProtectedAuthShell>
  );
}
