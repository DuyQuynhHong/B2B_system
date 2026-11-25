import type { ReactNode } from 'react';

export function SalesTable({
  children,
  state,
  tableClassName,
  className = '',
}: {
  children: ReactNode;
  state: ReactNode;
  tableClassName: string;
  className?: string;
}) {
  return (
    <div className={`catalog-list-table-wrap orders-list-table-wrap ${className}`}>
      <table className={`catalog-list-table orders-list-table ${tableClassName}`}>{children}</table>
      {state}
    </div>
  );
}
