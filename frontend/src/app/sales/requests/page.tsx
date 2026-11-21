import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function SalesRequestsPage() {
  return (
    <ProtectedAuthShell description="" hidePageHeading title="Yêu cầu bán hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Yêu cầu bán hàng</h1>
            <p>Tiếp nhận và xử lý yêu cầu.</p>
          </div>
        </div>
        <section className="card module-card">
          <p>Backend hiện chưa có API lưu và theo dõi yêu cầu bán hàng.</p>
          <Link className="btn btn-primary" href="/sales/orders">
            Xem đơn bán hàng
          </Link>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
