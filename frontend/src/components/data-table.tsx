import { mapDisplay, mapLabel, readPath } from '@/lib/mappers';
import type { DataRow } from '@/lib/types';
import { Badge } from './ui';

export function DataTable({
  rows,
  columns,
  selectedId,
  onSelect,
  resolveName,
}: {
  rows: DataRow[];
  columns: string[];
  selectedId?: string;
  onSelect?: (row: DataRow) => void;
  resolveName?: (row: DataRow, key: string) => string;
}) {
  if (!rows.length) {
    return <p className="empty-state">Không có bản ghi phù hợp trong danh sách này.</p>;
  }

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                className={/(Amount|Price|Quantity|quantity)$/.test(column) ? 'number' : ''}
              >
                {mapLabel(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            const id = String(row.id ?? readPath(row, 'product.id') ?? index);

            return (
              <tr
                key={id}
                aria-selected={id === selectedId}
                className={onSelect ? 'selectable-row' : ''}
              >
                {columns.map((column, columnIndex) => {
                  const content =
                    column === 'status' || column === 'paymentStatus' ? (
                      <Badge value={readPath(row, column)} />
                    ) : ['customerId', 'supplierId'].includes(column) && resolveName ? (
                      resolveName(row, column)
                    ) : (
                      mapDisplay(row, column)
                    );

                  return (
                    <td
                      key={column}
                      className={/(Amount|Price|Quantity|quantity)$/.test(column) ? 'number' : ''}
                    >
                      {columnIndex === 0 && onSelect ? (
                        <button type="button" className="record-link" onClick={() => onSelect(row)}>
                          {content}
                        </button>
                      ) : (
                        content
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Facts({ row, fields }: { row: DataRow; fields: string[] }) {
  return (
    <dl className="facts">
      {fields
        .filter((field) => row[field] !== undefined)
        .map((field) => (
          <div key={field}>
            <dt>{mapLabel(field)}</dt>
            <dd>
              {field === 'status' || field === 'paymentStatus' ? (
                <Badge value={row[field]} />
              ) : (
                mapDisplay(row, field)
              )}
            </dd>
          </div>
        ))}
    </dl>
  );
}

export function Summary({ row }: { row: DataRow }) {
  const entries = Object.entries(row).filter(
    ([key, value]) =>
      key !== 'id' &&
      key !== 'customerId' &&
      key !== 'salesOrderId' &&
      (typeof value === 'number' || (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value))),
  );

  if (!entries.length) {
    return null;
  }

  return (
    <div className="summary-grid">
      {entries.map(([key]) => (
        <div className="card p-5" key={key}>
          <p className="text-xs text-muted">{mapLabel(key)}</p>
          <p className="mt-2 text-xl font-semibold tabular-nums">{mapDisplay(row, key)}</p>
        </div>
      ))}
    </div>
  );
}
