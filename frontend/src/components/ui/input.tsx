import { forwardRef, type InputHTMLAttributes } from 'react';

type InputProps = InputHTMLAttributes<HTMLInputElement>;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className = '', ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={`h-11 w-full rounded-xl border border-border-strong bg-surface px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted hover:border-muted focus:border-primary focus:ring-3 focus:ring-primary-light disabled:cursor-not-allowed disabled:bg-secondary ${className}`}
      {...props}
    />
  );
});
