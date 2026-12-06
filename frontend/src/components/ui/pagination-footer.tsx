import { Select } from './select';

const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

interface PaginationFooterProps {
  page: number;
  setPage: (page: number) => void;
  total: number;
  totalPages: number;
  pageSize?: number;
  pageSizeOptions?: readonly number[];
  onPageSizeChange?: (pageSize: number) => void;
  totalLabel?: string;
  showRange?: boolean;
  isLoading?: boolean;
  className?: string;
  totalClassName?: string;
  buttonClassName?: string;
  ariaLabel?: string;
  inline?: boolean;
}

export function PaginationFooter({
  page,
  setPage,
  total,
  totalPages,
  pageSize = 20,
  pageSizeOptions,
  onPageSizeChange,
  totalLabel = 'giao dịch',
  showRange = false,
  isLoading = false,
  className = '',
  totalClassName = '',
  buttonClassName = 'btn',
  ariaLabel = 'Phân trang',
  inline = false,
}: PaginationFooterProps) {
  const normalizedTotal = Math.max(0, total);
  const normalizedTotalPages = Math.max(1, totalPages);
  const currentPage = Math.min(Math.max(1, page), normalizedTotalPages);
  const resolvedPageSizeOptions = pageSizeOptions ?? DEFAULT_PAGE_SIZE_OPTIONS;
  const rangeStart = normalizedTotal ? (currentPage - 1) * pageSize + 1 : 0;
  const rangeEnd = Math.min(currentPage * pageSize, normalizedTotal);
  const totalText = showRange
    ? normalizedTotal
      ? `Hiển thị ${rangeStart}–${rangeEnd} / ${normalizedTotal} ${totalLabel}`
      : `0 ${totalLabel}`
    : `${normalizedTotal} ${totalLabel}`;
  const rootClassName = [
    'ikiot-pagination',
    inline ? 'ikiot-pagination--inline' : 'ikiot-pagination--fixed',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <footer className={rootClassName}>
      {onPageSizeChange ? (
        <label>
          Hiển thị{' '}
          <Select
            aria-label={`Số ${totalLabel} mỗi trang`}
            disabled={isLoading}
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
          >
            {resolvedPageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </Select>
        </label>
      ) : null}

      <span className={totalClassName}>{totalText}</span>

      <nav aria-label={ariaLabel}>
        <span>
          Trang{' '}
          <strong>
            {currentPage} / {normalizedTotalPages}
          </strong>
        </span>
        <button
          className={buttonClassName}
          disabled={isLoading || currentPage <= 1}
          onClick={() => setPage(currentPage - 1)}
          type="button"
        >
          Trước
        </button>
        <button
          className={buttonClassName}
          disabled={isLoading || currentPage >= normalizedTotalPages}
          onClick={() => setPage(currentPage + 1)}
          type="button"
        >
          Tiếp
        </button>
      </nav>
    </footer>
  );
}
