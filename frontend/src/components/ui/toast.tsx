'use client';

import { CheckCircle2, CircleAlert, Info, LoaderCircle, TriangleAlert, X } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';

export type ToastType = 'success' | 'info' | 'warning' | 'error' | 'loading';

interface ToastProps {
  message: string;
  type?: ToastType;
  onClose?: () => void;
}

const appearances = {
  success: {
    Icon: CheckCircle2,
    color: 'border-emerald-400/40 bg-emerald-900/95 text-emerald-100',
  },
  info: { Icon: Info, color: 'border-sky-400/40 bg-sky-900/95 text-sky-100' },
  warning: { Icon: TriangleAlert, color: 'border-amber-400/45 bg-amber-950/95 text-amber-100' },
  error: { Icon: CircleAlert, color: 'border-red-400/45 bg-red-950/95 text-red-100' },
  loading: { Icon: LoaderCircle, color: 'border-zinc-600 bg-zinc-900 text-zinc-100' },
};

export function Toast({ message, type = 'success', onClose }: ToastProps) {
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

    const timeout = window.setTimeout(() => dismiss(), 3500);

    return () => window.clearTimeout(timeout);
  }, [message, type]);

  if (dismissedMessage === message) {
    return null;
  }

  return (
    <div
      className={`fixed top-5 right-5 left-5 z-[100] flex max-w-sm items-start gap-3 rounded-lg border p-4 text-sm shadow-xl sm:left-auto ${color}`}
      data-toast-type={type}
      role={type === 'warning' || type === 'error' ? 'alert' : 'status'}
    >
      <Icon
        aria-hidden
        className={`mt-0.5 size-5 shrink-0 ${type === 'loading' ? 'animate-spin' : ''}`}
      />
      <span className="flex-1">{message}</span>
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
