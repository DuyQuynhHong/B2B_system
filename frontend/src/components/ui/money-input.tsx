import type { ComponentProps } from 'react';

function displayMoneyInput(value: string | number, grouping: boolean) {
  const [whole, fraction] = String(value).split('.');
  const integer = grouping ? whole?.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : whole;

  return `${integer ?? ''}${fraction === undefined ? '' : `,${fraction}`}`;
}

type MoneyInputProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange'> & {
  value: string | number;
  onValueChange: (value: string) => void;
  fractionDigits?: number;
  grouping?: boolean;
};

export function MoneyInput({
  value,
  onValueChange,
  fractionDigits = 4,
  grouping = true,
  ...props
}: MoneyInputProps) {
  return (
    <input
      {...props}
      type="text"
      inputMode={fractionDigits ? 'decimal' : 'numeric'}
      value={displayMoneyInput(value, grouping)}
      onChange={(event) => {
        const field = event.currentTarget;
        const fromEnd = field.value
          .slice(field.selectionEnd ?? field.value.length)
          .replace(/[^\d,]/g, '').length;
        const [whole = '', fraction] = field.value.replace(/[^\d,]/g, '').split(',');
        const raw = whole.replace(/^0+(?=\d)/, '').slice(0, 16);
        const next =
          fractionDigits && fraction !== undefined
            ? `${raw || '0'}.${fraction.slice(0, fractionDigits)}`
            : raw;

        onValueChange(next);

        requestAnimationFrame(() => {
          if (document.activeElement !== field) {
            return;
          }

          let position = field.value.length;
          let remaining = fromEnd;

          while (position > 0 && remaining > 0) {
            position -= 1;

            if (/[\d,]/.test(field.value.charAt(position))) {
              remaining -= 1;
            }
          }

          field.setSelectionRange(position, position);
        });
      }}
    />
  );
}
