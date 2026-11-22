'use client';

import { CheckCircle2, X } from 'lucide-react';

interface ToastProps {
  message: string;
  onClose: () => void;
}

export function Toast({ message, onClose }: ToastProps) {
  return (
    <div
      aria-live="polite"
      className="fixed right-5 top-5 z-[100] flex min-w-72 max-w-sm items-start gap-3 rounded-lg border border-emerald-400/40 bg-emerald-900/95 p-4 text-sm text-emerald-100 shadow-xl"
      role="status"
    >
      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-500" />
      <span className="flex-1">{message}</span>
      <button
        aria-label="Đóng thông báo"
        className="text-emerald-200 hover:text-white"
        onClick={onClose}
        type="button"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
