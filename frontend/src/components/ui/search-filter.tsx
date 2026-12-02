'use client';

import { Check, ChevronDown } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

interface SearchFilterOption {
  value: string;
  label: string;
  group?: string;
  content?: ReactNode;
  disabled?: boolean;
}

interface SearchFilterProps {
  options: readonly (string | SearchFilterOption)[];
  value: string;
  onChange: (value: string) => void;
  className?: string;
  triggerClassName?: string;
  ariaLabel?: string;
  triggerLabel?: string;
  triggerContent?: ReactNode;
  triggerRef?: RefObject<HTMLButtonElement | null>;
  triggerId?: string;
  disabled?: boolean;
  required?: boolean;
}

export function SearchFilter({
  options,
  value,
  onChange,
  className,
  triggerClassName = 'ikiot-filter',
  ariaLabel,
  triggerLabel,
  triggerContent,
  triggerRef,
  triggerId,
  disabled = false,
  required,
}: SearchFilterProps) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const localTriggerRef = useRef<HTMLButtonElement>(null);
  const buttonRef = triggerRef ?? localTriggerRef;
  const menuRef = useRef<HTMLDivElement>(null);
  const items = options.map((option) =>
    typeof option === 'string' ? { value: option, label: option } : option,
  );
  const groups = new Map<string | undefined, SearchFilterOption[]>();

  for (const option of items) {
    const group = 'group' in option ? option.group : undefined;
    const entries = groups.get(group) ?? [];

    entries.push(option);
    groups.set(group, entries);
  }

  const label = triggerLabel ?? items.find((item) => item.value === value)?.label ?? value;

  useEffect(() => {
    if (!open) {
      return;
    }

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const menu = menuRef.current;
    const fitMenu = () => {
      if (!menu) {
        return;
      }

      menu.style.translate = '';
      const { left, right } = menu.getBoundingClientRect();
      const viewport = document.documentElement.clientWidth;
      const offset = Math.max(8 - left, 0) - Math.max(right - viewport + 8, 0);

      if (offset) {
        menu.style.translate = `${offset}px`;
      }
    };
    const selected = menu?.querySelector<HTMLElement>('[aria-selected="true"]:not(:disabled)');
    const first = menu?.querySelector<HTMLElement>('[role="option"]:not(:disabled)');

    fitMenu();
    (selected ?? first)?.focus({ preventScroll: true });

    if (selected && menu) {
      menu.scrollTop = Math.max(0, selected.offsetTop - menu.clientHeight / 2);
    }

    document.addEventListener('pointerdown', closeOnOutsideClick);
    window.addEventListener('resize', fitMenu);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      window.removeEventListener('resize', fitMenu);
    };
  }, [open]);

  const closeAndFocus = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const handleKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof HTMLButtonElement) {
      event.preventDefault();

      if (!event.repeat) {
        event.target.click();
      }

      return;
    }

    if (open && (event.key === 'Escape' || event.key === 'Tab')) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
      }

      closeAndFocus();

      return;
    }

    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      return;
    }

    event.preventDefault();

    if (!open) {
      setOpen(true);

      return;
    }

    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [],
    );
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const last = buttons.length - 1;
    const previous = index <= 0 ? last : index - 1;
    const next = index >= last ? 0 : index + 1;

    switch (event.key) {
      case 'Home':
        buttons[0]?.focus();
        break;
      case 'End':
        buttons[last]?.focus();
        break;
      case 'ArrowUp':
        buttons[previous]?.focus();
        break;
      default:
        buttons[next]?.focus();
    }
  };

  return (
    <div
      className={['ikiot-dropdown', className].filter(Boolean).join(' ')}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
        }
      }}
      onKeyDown={handleKeys}
      ref={rootRef}
    >
      <button
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-required={required}
        className={`search-filter-trigger ${triggerClassName}`}
        onClick={() => setOpen((current) => !current)}
        ref={buttonRef}
        disabled={disabled}
        id={triggerId}
        role="combobox"
        type="button"
      >
        {triggerContent ?? <span>{label}</span>}
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </button>
      {open ? (
        <div
          aria-label={ariaLabel ?? label}
          className="ikiot-dropdown-menu search-filter-menu"
          id={menuId}
          ref={menuRef}
          role="listbox"
        >
          {Array.from(groups, ([group, entries]) => {
            const buttons = entries.map((option) => (
              <button
                aria-label={option.content ? option.label : undefined}
                aria-selected={option.value === value}
                className={option.value === value ? 'is-active' : ''}
                disabled={option.disabled}
                key={option.value}
                onClick={() => {
                  closeAndFocus();
                  onChange(option.value);
                }}
                role="option"
                tabIndex={-1}
                type="button"
              >
                {option.content ?? <span>{option.label}</span>}
                {option.value === value ? (
                  <Check aria-hidden="true" className="size-5 shrink-0" />
                ) : null}
              </button>
            ));

            return group ? (
              <div aria-label={group} className="search-filter-group" key={group} role="group">
                <span aria-hidden="true" className="search-filter-group-label">
                  {group}
                </span>
                {buttons}
              </div>
            ) : (
              buttons
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
