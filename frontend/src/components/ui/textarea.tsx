import { forwardRef, type TextareaHTMLAttributes } from 'react';

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className = '', ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      className={`min-h-24 w-full resize-y rounded-xl border border-border-strong bg-surface px-3 py-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted hover:border-muted focus:border-primary focus:ring-3 focus:ring-primary-light disabled:cursor-not-allowed disabled:bg-secondary ${className}`}
      {...props}
    />
  );
});
