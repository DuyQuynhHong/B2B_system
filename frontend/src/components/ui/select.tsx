import { forwardRef, type SelectHTMLAttributes } from 'react';

type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className = '', ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      className={`h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none transition-colors hover:border-muted focus:border-primary focus:ring-3 focus:ring-primary-light disabled:cursor-not-allowed disabled:bg-secondary ${className}`}
      {...props}
    />
  );
});
