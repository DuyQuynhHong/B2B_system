import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function QuotationsPage() {
  return (
    <ProtectedAuthShell description="" hidePageHeading title="Báo giá">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Báo giá</h1>
            <p>Tạo và theo dõi báo giá.</p>
          </div>
        </div>
        <section className="card module-card">
          <p>Backend hiện chưa có API lưu và theo dõi báo giá.</p>
          <Link className="btn btn-primary" href="/sales/orders">
            Xem đơn bán hàng
          </Link>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
