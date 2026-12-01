'use client';

import { Search, X } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';

import styles from './search-list.module.css';

interface SearchListProps<T> {
  ariaLabel: string;
  placeholder?: string;
  inputId?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  autoFocus?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  value: string;
  onChange: (value: string) => void;
  items: readonly T[];
  onSelect: (item: T) => void;
  renderItem: (item: T) => ReactNode;
  isItemDisabled?: (item: T) => boolean;
  isItemSelected?: (item: T) => boolean;
  multiple?: boolean;
  showResults?: boolean;
  overlay?: boolean;
  loading?: boolean;
  loadingMessage?: string;
  error?: string;
  emptyMessage?: string;
  header?: ReactNode;
  footer?: ReactNode;
  endAction?: ReactNode;
  onInputKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}

export function SearchList<T extends { id: string }>({
  ariaLabel,
  placeholder,
  inputId,
  inputRef,
  autoFocus,
  disabled,
  readOnly,
  maxLength = 200,
  value,
  onChange,
  items,
  onSelect,
  renderItem,
  isItemDisabled,
  isItemSelected,
  multiple,
  showResults = Boolean(value.trim()),
  overlay,
  loading,
  loadingMessage = 'Đang tìm…',
  error,
  emptyMessage = 'Không có kết quả phù hợp.',
  header,
  footer,
  endAction,
  onInputKeyDown,
}: SearchListProps<T>) {
  const resultsId = useId();
  const fallbackRef = useRef<HTMLInputElement>(null);
  const field = inputRef ?? fallbackRef;
  const [activeId, setActiveId] = useState<string>();
  const [dismissed, setDismissed] = useState(false);
  const expanded = showResults && !dismissed;
  const results = loading || error ? [] : items;
  const enabled = results.filter((item) => !disabled && !isItemDisabled?.(item));
  const active = enabled.find((item) => item.id === activeId);
  const optionId = (id: string) => `${resultsId}-${id}`;

  function change(text: string) {
    setDismissed(false);
    setActiveId(undefined);
    onChange(text);
  }

  function select(item: T) {
    setActiveId(undefined);

    if (overlay && !multiple) {
      setDismissed(true);
    }

    onSelect(item);
  }

  function handleKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (event.key === 'Escape' && expanded) {
      event.preventDefault();
      event.stopPropagation();
      setDismissed(true);
      setActiveId(undefined);

      return;
    }

    if (showResults && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      setDismissed(false);
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const index = active ? enabled.indexOf(active) : direction === 1 ? -1 : enabled.length;
      const next = enabled[Math.max(0, Math.min(enabled.length - 1, index + direction))];

      if (next) {
        setActiveId(next.id);
        requestAnimationFrame(() =>
          document.getElementById(optionId(next.id))?.scrollIntoView({ block: 'nearest' }),
        );
      }

      return;
    }

    if (event.key === 'Enter' && expanded && active) {
      event.preventDefault();
      select(active);

      return;
    }

    onInputKeyDown?.(event);

    if (event.key === 'Enter' && expanded) {
      event.preventDefault();
    }
  }

  return (
    <div
      className={styles.root}
      onBlur={(event) => {
        if (overlay && !event.currentTarget.contains(event.relatedTarget)) {
          setDismissed(true);
          setActiveId(undefined);
        }
      }}
    >
      <div className={styles.fieldRow}>
        <div className={styles.field}>
          <Search aria-hidden="true" size={16} />
          <input
            aria-activedescendant={expanded && active ? optionId(active.id) : undefined}
            aria-autocomplete="list"
            aria-controls={expanded ? resultsId : undefined}
            aria-expanded={expanded}
            aria-label={ariaLabel}
            autoComplete="off"
            autoFocus={autoFocus}
            disabled={disabled}
            id={inputId}
            maxLength={maxLength}
            onChange={(event) => change(event.target.value)}
            onFocus={() => setDismissed(false)}
            onKeyDown={handleKeys}
            placeholder={placeholder}
            readOnly={readOnly}
            ref={field}
            role="combobox"
            value={value}
          />
          {value && !disabled && !readOnly ? (
            <button
              aria-label="Xóa tìm kiếm"
              onClick={() => {
                change('');
                field.current?.focus();
              }}
              type="button"
            >
              <X aria-hidden="true" size={16} />
            </button>
          ) : null}
        </div>
        {endAction}
      </div>
      {expanded ? (
        <div className={styles.panel} data-overlay={overlay}>
          {header ? <div className={styles.slot}>{header}</div> : null}
          {loading || error || !results.length ? (
            <p className={styles.message} role={error ? 'alert' : 'status'}>
              {loading ? loadingMessage : error || emptyMessage}
            </p>
          ) : null}
          <div
            aria-label={ariaLabel}
            aria-multiselectable={multiple}
            className={styles.list}
            id={resultsId}
            role="listbox"
          >
            {results.map((item) => (
              <button
                aria-selected={isItemSelected?.(item) ?? false}
                className={styles.option}
                data-active={active?.id === item.id}
                disabled={disabled || isItemDisabled?.(item)}
                id={optionId(item.id)}
                key={item.id}
                onClick={() => select(item)}
                onMouseDown={(event) => event.preventDefault()}
                role="option"
                tabIndex={-1}
                type="button"
              >
                {renderItem(item)}
              </button>
            ))}
          </div>
          {footer ? <div className={styles.slot}>{footer}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
