'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface DropdownFilterProps {
  options: string[];
  value: string;
  open: boolean;
  onChange: (value: string) => void;
  onToggle: () => void;
  triggerClassName?: string;
  ariaLabel?: string;
}

export function DropdownFilter({
  options,
  value,
  open,
  onChange,
  onToggle,
  triggerClassName = 'ikiot-filter',
  ariaLabel,
}: DropdownFilterProps) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        onToggle();
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onToggle();
      }
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [onToggle, open]);

  return (
    <div className="ikiot-dropdown" ref={rootRef}>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        className={triggerClassName}
        onClick={onToggle}
        role="combobox"
        type="button"
      >
        <span>{value}</span>
        <ChevronDown />
      </button>
      {open ? (
        <div aria-label={value} className="ikiot-dropdown-menu" role="listbox">
          {options.map((option) => (
            <button
              aria-selected={option === value}
              className={option === value ? 'is-active' : ''}
              key={option}
              onClick={() => onChange(option)}
              role="option"
              type="button"
            >
              {option}
              {option === value ? <Check aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
