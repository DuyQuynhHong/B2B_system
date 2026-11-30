import type { ReactNode } from 'react';

export const fieldClass =
  'min-h-11 w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-primary';

export const secondaryAction =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-border px-3 text-sm font-semibold hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary';

export function StaffRequestPager({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (page: number) => void;
}) {
  if (page <= 1 && pages <= 1) {
    return null;
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
      <button
        className={secondaryAction}
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
        type="button"
      >
        Trước
      </button>
      <span>Trang {page}</span>
      <button
        className={secondaryAction}
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
        type="button"
      >
        Tiếp
      </button>
    </div>
  );
}

export function StaffCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-surface p-5 sm:p-6">
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}
