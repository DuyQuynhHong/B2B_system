import Link from 'next/link';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';

export default function Page() {
  return (
    <ProtectedAuthShell description="" hidePageHeading title="Ph?n ?nh">
      <div className="page">
        <section className="card module-card">
          <h1>Ph?n ?nh</h1>
          <p>Backend hi?n ch?a c? API qu?n l? ph?n ?nh.</p>
          <Link className="btn" href="/dashboard">
            V? t?ng quan
          </Link>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
