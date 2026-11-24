'use client';

import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ComponentPropsWithoutRef } from 'react';

import styles from './quantity-input.module.css';

interface QuantityInputProps extends Omit<
  ComponentPropsWithoutRef<'input'>,
  'type' | 'value' | 'defaultValue' | 'onChange'
> {
  value: number | string;
  onValueChange: (value: string) => void;
  digitsOnly?: boolean;
}

export function QuantityInput({
  value,
  onValueChange,
  digitsOnly = false,
  className = '',
  disabled,
  readOnly,
  min = 0,
  max,
  step = 1,
  onKeyDown,
  ...inputProps
}: QuantityInputProps) {
  const minimum = Math.max(0, Number(min));
  const maximum = max === undefined ? Infinity : Number(max);
  const increment = step === 'any' ? 1 : Number(step);
  const current = String(value).trim() === '' ? NaN : Number(value);
  const cannotStep = disabled || readOnly || maximum < minimum || increment <= 0;
  const canIncrease = !cannotStep && (!Number.isFinite(current) || current < maximum);
  const canDecrease = !cannotStep && Number.isFinite(current) && current > minimum;

  function changeBy(direction: 1 | -1) {
    if (direction === 1 ? !canIncrease : !canDecrease) {
      return;
    }

    const base = Number.isFinite(current) ? current : 0;
    const next = Math.min(
      maximum,
      Math.max(minimum, Number((base + direction * increment).toFixed(12))),
    );

    if (Number.isFinite(next)) {
      onValueChange(String(next));
    }
  }

  return (
    <div className={`${styles.root} ${className}`} data-quantity-input="">
      <input
        {...inputProps}
        className={styles.field}
        data-quantity-field=""
        disabled={disabled}
        inputMode={
          inputProps.inputMode ?? (increment === 1 && step !== 'any' ? 'numeric' : 'decimal')
        }
        max={max}
        min={minimum}
        onChange={(event) => {
          const next = event.target.value;

          if (!digitsOnly || /^\d*$/.test(next)) {
            onValueChange(next);
          }
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event);

          if (!event.defaultPrevented && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            event.preventDefault();
            changeBy(event.key === 'ArrowUp' ? 1 : -1);
          }
        }}
        readOnly={readOnly}
        step={step}
        type="number"
        value={value}
      />
      <div className={styles.buttons}>
        <button
          aria-label="Tăng số lượng"
          disabled={!canIncrease}
          onClick={() => changeBy(1)}
          type="button"
        >
          <ChevronUp aria-hidden="true" size={12} />
        </button>
        <button
          aria-label="Giảm số lượng"
          disabled={!canDecrease}
          onClick={() => changeBy(-1)}
          type="button"
        >
          <ChevronDown aria-hidden="true" size={12} />
        </button>
      </div>
    </div>
  );
}
