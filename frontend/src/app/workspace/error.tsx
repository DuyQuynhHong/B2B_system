'use client';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <main className="page">
      <section className="card p-6">
        <h1>Không hiển thị được trang</h1>
        <p className="mt-3 text-muted">
          Có lỗi trong quá trình hiển thị. Dữ liệu trên backend không bị thay đổi bởi lỗi hiển thị
          này.
        </p>
        <button className="btn btn-primary mt-5" onClick={reset}>
          Thử lại
        </button>
      </section>
    </main>
  );
}
