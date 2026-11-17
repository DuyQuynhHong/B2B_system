import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, LoaderCircle, Search, X } from 'lucide-react';
import { ApiError, errorMessage } from '@/lib/api/errors';
import { mapLabel, mapTone } from '@/lib/mappers';
import type { Option } from '@/lib/types';

export function Badge({ value }: { value: unknown }) {
  return (
    <span className={`badge badge-${mapTone(value)}`}>
      <span className="badge-dot" />
      {mapLabel(String(value ?? '—'))}
    </span>
  );
}

export function ErrorBlock({ error, retry }: { error: unknown; retry?: () => void }) {
  return (
    <div className="error-block" role="alert">
      <p className="font-medium">{errorMessage(error)}</p>
      {error instanceof ApiError && (
        <p className="mt-1 text-xs">
          Mã lỗi: {error.code}
          {error.status ? ` · HTTP ${error.status}` : ''}
        </p>
      )}
      {error instanceof ApiError && error.details.length > 0 && (
        <ul className="mt-2 list-inside list-disc text-sm">
          {error.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
      {retry && (
        <button type="button" className="btn mt-3" onClick={retry}>
          Thử lại
        </button>
      )}
    </div>
  );
}

export function Loading({ label = 'Đang tải dữ liệu…' }: { label?: string }) {
  return (
    <div className="loading-block" role="status" aria-busy="true">
      <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" />
      <span>{label}</span>
    </div>
  );
}

export function Dialog({
  title,
  children,
  onClose,
  busy = false,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const previous = document.activeElement;

    ref.current?.showModal();

    return () => {
      ref.current?.close();

      if (previous instanceof HTMLElement) {
        previous.focus();
      }
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal ${wide ? 'modal-wide' : ''}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();

        if (!busy) {
          onClose();
        }
      }}
      onClick={(event) => {
        if (event.target === ref.current && !busy) {
          onClose();
        }
      }}
    >
      <header className="modal-header">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Đóng"
          disabled={busy}
          onClick={onClose}
        >
          <X className="size-4" />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export function Select({
  value,
  onChange,
  options,
  label,
  id,
  disabled = false,
  invalid = false,
  placeholder = 'Chọn…',
}: {
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  label: string;
  id?: string;
  disabled?: boolean;
  invalid?: boolean;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const popupId = useId();
  const selected = options.find((option) => option.value === value);
  const visible = options.filter((option) =>
    option.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')),
  );

  useEffect(() => {
    const dismiss = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', dismiss);

    return () => document.removeEventListener('mousedown', dismiss);
  }, []);

  return (
    <div
      className="select-root"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setOpen(false);
          event.stopPropagation();
        }
      }}
    >
      <button
        id={id}
        type="button"
        className={`input select-trigger ${invalid ? 'input-error' : ''}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={popupId}
        disabled={disabled}
        onClick={() => {
          setOpen(!open);
          setSearch('');
        }}
      >
        <span className={value ? '' : 'text-muted'}>
          {selected?.label ?? (value || placeholder)}
        </span>
        <ChevronDown
          className={`size-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && (
        <div className="select-popup">
          <label className="sr-only" htmlFor={`${popupId}-search`}>
            Tìm trong {label}
          </label>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
            <input
              autoFocus
              id={`${popupId}-search`}
              className="input pl-9"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm trong danh sách…"
            />
          </div>
          <div role="listbox" id={popupId} aria-label={label} className="select-options">
            <button
              type="button"
              className="select-option text-muted"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
            >
              Bỏ chọn
            </button>
            {visible.map((option) => (
              <button
                type="button"
                className="select-option"
                role="option"
                aria-selected={value === option.value}
                key={option.value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <span>{option.label}</span>
                {value === option.value && <Check className="size-4 shrink-0" />}
              </button>
            ))}
            {!visible.length && (
              <p className="py-4 text-center text-sm text-muted">Không có kết quả.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
