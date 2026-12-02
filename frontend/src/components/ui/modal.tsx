'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

const dialogStack: HTMLDivElement[] = [];
let previousBodyOverflow = '';

interface ModalProps {
  open: boolean;
  title: string;
  description?: string;
  className?: string;
  closeDisabled?: boolean;
  role?: 'dialog' | 'alertdialog';
  children: ReactNode;
  onClose: () => void;
}

export function Modal({
  open,
  title,
  description,
  className = '',
  closeDisabled = false,
  role = 'dialog',
  children,
  onClose,
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef({ onClose, closeDisabled });
  const pressedBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    closeRef.current = { onClose, closeDisabled };
  }, [onClose, closeDisabled]);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!open || !dialog) {
      return;
    }

    pressedBackdrop.current = false;
    const previousFocus = document.activeElement as HTMLElement | null;

    if (dialogStack.length === 0) {
      previousBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }

    dialogStack.push(dialog);
    const focusable = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ),
      );
    const initialFocus =
      dialog.querySelector<HTMLElement>('[data-modal-autofocus]') ??
      dialog.querySelector<HTMLElement>('[autofocus], input:not(:disabled)') ??
      focusable()[0] ??
      dialog;

    initialFocus.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (dialogStack.at(-1) !== dialog) {
        return;
      }

      if (event.key === 'Escape' && !event.defaultPrevented && !closeRef.current.closeDisabled) {
        closeRef.current.onClose();
      }

      if (event.key === 'Tab') {
        const elements = focusable();
        const first = elements[0];
        const last = elements[elements.length - 1];

        if (!first || !dialog.contains(document.activeElement)) {
          event.preventDefault();
          ((event.shiftKey ? last : first) ?? dialog).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const wasTop = dialogStack.at(-1) === dialog;

      dialogStack.splice(dialogStack.indexOf(dialog), 1);

      if (dialogStack.length === 0) {
        document.body.style.overflow = previousBodyOverflow;
      }

      if (wasTop) {
        (previousFocus?.isConnected ? previousFocus : dialogStack.at(-1))?.focus();
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-60 grid items-end bg-black/40 p-0 sm:place-items-center sm:p-6"
      onClick={(event) => {
        const backdropClick = pressedBackdrop.current && event.target === event.currentTarget;

        pressedBackdrop.current = false;

        if (backdropClick && !closeDisabled && dialogStack.at(-1) === dialogRef.current) {
          onClose();
        }
      }}
      onPointerCancel={() => {
        pressedBackdrop.current = false;
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.button === 0 && event.target === event.currentTarget;
      }}
    >
      {/* Modal là lớp nổi có tên, được phép dùng bóng để tách khỏi lớp phủ. */}
      <div
        ref={dialogRef}
        aria-describedby={description ? `${titleId}-description` : undefined}
        aria-labelledby={titleId}
        aria-modal="true"
        className={`modal-dialog max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border border-border bg-surface p-5 text-foreground shadow-modal sm:max-w-xl sm:rounded-2xl sm:p-6 ${className}`}
        role={role}
        tabIndex={-1}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-foreground" id={titleId}>
              {title}
            </h2>
            {description ? (
              <p className="mt-1 text-sm text-muted" id={`${titleId}-description`}>
                {description}
              </p>
            ) : null}
          </div>
          <button
            aria-label="Đóng"
            className="grid size-9 shrink-0 place-items-center rounded-lg text-muted hover:bg-item-hover hover:text-foreground"
            disabled={closeDisabled}
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  );
}
