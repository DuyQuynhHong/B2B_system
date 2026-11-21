'use client';

import { ChevronDown } from 'lucide-react';

interface DropdownFilterProps {
  options: string[];
  value: string;
  open: boolean;
  onChange: (value: string) => void;
  onToggle: () => void;
  triggerClassName?: string;
}

export function DropdownFilter({
  options,
  value,
  open,
  onChange,
  onToggle,
  triggerClassName = 'ikiot-filter',
}: DropdownFilterProps) {
  return (
    <div className="ikiot-dropdown">
      <button aria-expanded={open} className={triggerClassName} onClick={onToggle} type="button">
        {value}
        <ChevronDown />
      </button>
      {open ? (
        <div className="ikiot-dropdown-menu" role="menu">
          {options.map((option) => (
            <button
              className={option === value ? 'is-active' : ''}
              key={option}
              onClick={() => onChange(option)}
              role="menuitem"
              type="button"
            >
              {option}
              {option === value ? <span>✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
