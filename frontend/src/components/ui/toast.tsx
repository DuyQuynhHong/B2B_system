'use client';

import { CheckCircle2, CircleAlert, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';

export type ToastType = 'success' | 'info' | 'warning' | 'error' | 'loading';

interface ToastProps {
  message: string;
  type?: ToastType;
  onClose?: () => void;
  inStack?: boolean;
  durationMs?: number;
}

const appearances = {
  success: {
    Icon: CheckCircle2,
    color: 'border-success/30 bg-success-bg text-success',
  },
  info: { Icon: Info, color: 'border-border-strong bg-surface-overlay text-cat-1' },
  warning: { Icon: TriangleAlert, color: 'border-warning/35 bg-surface-overlay text-warning' },
  error: { Icon: CircleAlert, color: 'border-error-border bg-surface-overlay text-error-text' },
  loading: { Icon: LoaderCircle, color: 'border-border-strong bg-surface-overlay text-muted' },
};

export function Toast({
  message,
  type = 'success',
  onClose,
  inStack = false,
  durationMs = 3500,
}: ToastProps) {
  const [dismissedMessage, setDismissedMessage] = useState<string>();
  const { Icon, color } = appearances[type];
  const close = () => {
    setDismissedMessage(message);
    onClose?.();
  };
  const dismiss = useEffectEvent(close);

  useEffect(() => {
    if (type === 'loading') {
      return;
    }

    const timeout = window.setTimeout(() => dismiss(), durationMs);

    return () => window.clearTimeout(timeout);
  }, [durationMs, message, type]);

  if (dismissedMessage === message) {
    return null;
  }

  return (
    <div
      className={`flex items-start gap-3 rounded-lg border p-4 text-sm shadow-xl ${inStack ? 'pointer-events-auto' : 'fixed top-5 right-5 left-5 z-[100] max-w-sm sm:left-auto'} ${color}`}
      data-toast-type={type}
      role={type === 'warning' || type === 'error' ? 'alert' : 'status'}
    >
      <Icon
        aria-hidden
        className={`mt-0.5 size-5 shrink-0 ${type === 'loading' ? 'animate-spin' : ''}`}
      />
      <span className={type === 'success' ? 'flex-1 font-semibold' : 'flex-1 text-foreground'}>
        {message}
      </span>
      {type !== 'loading' ? (
        <button
          aria-label="Đóng thông báo"
          className="opacity-75 hover:opacity-100"
          onClick={close}
          type="button"
        >
          <X className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
