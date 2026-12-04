import { RequiredMark } from '@/components/ui/required-mark';
import type { ReactNode } from 'react';

interface FormFieldProps {
  id: string;
  label: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}

export function FormField({ id, label, error, required = false, children }: FormFieldProps) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-foreground" htmlFor={id}>
        {label}
        {required ? <RequiredMark /> : null}
      </label>
      {children}
      <p className="mt-1.5 min-h-5 text-sm text-[color:var(--error-text)]" id={`${id}-error`}>
        {error ?? ''}
      </p>
    </div>
  );
}
