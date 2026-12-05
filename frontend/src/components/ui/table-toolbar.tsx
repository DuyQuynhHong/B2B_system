'use client';

import { Check, Filter } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import styles from './table-toolbar.module.css';

type ColumnOption = { key: string; label: string };

type ColumnSettings = {
  options: ColumnOption[];
  hidden: ReadonlySet<string>;
  toggle: (key: string) => void;
};

export function useTableColumns<Key extends string>(
  labels: Record<Key, string>,
  unavailable: readonly NoInfer<Key>[] = [],
) {
  const options = Object.entries<string>(labels)
    .filter(([key]) => !unavailable.some((column) => column === key))
    .map(([key, label]) => ({ key, label }));
  const availableKeys = options.map(({ key }) => key);
  const [hiddenKeys, setHidden] = useState<ReadonlySet<string>>(() => new Set());
  const hidden = new Set(availableKeys.filter((key) => hiddenKeys.has(key)));

  function toggle(key: string) {
    setHidden((current) => {
      const next = new Set(availableKeys.filter((column) => current.has(column)));

      if (next.delete(key)) {
        return next;
      }

      if (next.size >= options.length - 1) {
        return current;
      }

      next.add(key);

      return next;
    });
  }

  return {
    options,
    hidden,
    toggle,
    cell: (key: Key) => ({ hidden: hidden.has(key), 'data-table-column': key }),
    label: (key: Key) => labels[key],
    span: (fixedColumns = 0) => options.length - hidden.size + fixedColumns,
  };
}

export function TableToolbar({
  children,
  columns,
  filtersClassName,
  className,
}: {
  children: ReactNode;
  columns: ColumnSettings;
  filtersClassName?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }

    function closeOutside(event: PointerEvent) {
      const target = event.target as Node;

      if (!root.current?.contains(target) && !menu.current?.contains(target)) {
        setOpen(false);
      }
    }

    document.addEventListener('pointerdown', closeOutside);

    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [open]);

  useLayoutEffect(() => {
    const anchor = trigger.current;
    const popup = menu.current;

    if (!open || !anchor || !popup) {
      return;
    }

    function positionMenu() {
      if (!anchor || !popup) {
        return;
      }

      const gap = 6;
      const margin = 8;
      const { top, right, bottom } = anchor.getBoundingClientRect();
      const below = window.innerHeight - bottom - gap - margin;
      const above = top - gap - margin;
      const openAbove = below < popup.scrollHeight && above > below;
      const available = Math.max(openAbove ? above : below, 0);
      const viewportWidth = document.documentElement.clientWidth;

      popup.style.maxHeight = `min(22rem, ${available}px)`;
      popup.style.left = `${Math.max(margin, Math.min(right, viewportWidth - margin) - popup.offsetWidth)}px`;
      popup.style.top = `${openAbove ? top - gap - popup.offsetHeight : bottom + gap}px`;
    }

    positionMenu();
    popup.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
    window.addEventListener('resize', positionMenu);
    window.addEventListener('scroll', positionMenu, true);

    return () => {
      window.removeEventListener('resize', positionMenu);
      window.removeEventListener('scroll', positionMenu, true);
    };
  }, [open]);

  return (
    <div className={[styles.toolbar, className].filter(Boolean).join(' ')}>
      <div className={[styles.filters, filtersClassName].filter(Boolean).join(' ')}>{children}</div>
      <div
        className={styles.columns}
        ref={root}
        onBlur={(event) => {
          if (
            !event.currentTarget.contains(event.relatedTarget) &&
            !menu.current?.contains(event.relatedTarget)
          ) {
            setOpen(false);
          }
        }}
        onKeyDown={(event) => {
          if (open && event.key === 'Escape') {
            event.stopPropagation();
            setOpen(false);
            trigger.current?.focus();
          }
        }}
      >
        <button
          aria-controls={open ? menuId : undefined}
          aria-expanded={open}
          aria-label="Hiển thị cột"
          className={`btn ${styles.trigger}`}
          onClick={() => setOpen((current) => !current)}
          ref={trigger}
          type="button"
        >
          <Filter aria-hidden="true" size={16} />
          <span>Hiển thị cột</span>
        </button>
        {open
          ? createPortal(
              <div
                aria-label="Hiển thị cột"
                className={styles.menu}
                id={menuId}
                ref={menu}
                role="group"
              >
                {columns.options.map(({ key, label }) => {
                  const visible = !columns.hidden.has(key);

                  return (
                    <button
                      aria-checked={visible}
                      aria-disabled={visible && columns.hidden.size === columns.options.length - 1}
                      className={styles.option}
                      key={key}
                      onClick={() => columns.toggle(key)}
                      role="checkbox"
                      type="button"
                    >
                      <span aria-hidden="true" className={styles.check}>
                        {visible ? <Check size={15} /> : null}
                      </span>
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>,
              document.body,
            )
          : null}
      </div>
    </div>
  );
}
