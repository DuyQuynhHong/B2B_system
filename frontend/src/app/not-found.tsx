import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="configuration-page">
      <div className="card p-6">
        <p className="text-sm text-muted">404</p>
        <h1>Không tìm thấy trang</h1>
        <Link className="btn btn-primary mt-5" href="/workspace">
          Về không gian làm việc
        </Link>
      </div>
    </main>
  );
}
