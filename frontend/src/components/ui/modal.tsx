'use client';

import { ArrowLeft, X } from 'lucide-react';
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
  placement?: 'center' | 'right';
  onBack?: () => void;
  scrollBody?: boolean;
  footer?: ReactNode;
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
  placement = 'center',
  onBack,
  scrollBody = false,
  footer,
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

  const dialogLayout =
    placement === 'right'
      ? 'flex h-dvh max-w-[460px] flex-col overflow-y-auto'
      : `max-h-[90dvh] rounded-t-2xl sm:max-w-xl sm:rounded-2xl ${scrollBody ? 'flex flex-col overflow-hidden' : 'overflow-y-auto p-5 sm:p-6'}`;

  return (
    <div
      className={`fixed inset-0 z-60 grid bg-black/40 ${placement === 'right' ? 'justify-items-end' : 'items-end sm:place-items-center sm:p-6'}`}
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
        className={`modal-dialog w-full border border-border bg-surface text-foreground shadow-modal ${dialogLayout} ${className}`}
        role={role}
        tabIndex={-1}
      >
        <div
          className={`flex shrink-0 items-start justify-between gap-4 ${placement === 'right' ? 'items-center border-b px-5 py-2' : scrollBody ? 'px-5 pb-2 pt-4 sm:px-6' : ''}`}
        >
          <div className="min-w-0">
            {onBack ? (
              <h2 id={titleId}>
                <button
                  className="flex items-center gap-2 py-2 text-sm text-muted hover:text-foreground"
                  onClick={onBack}
                  type="button"
                >
                  <ArrowLeft aria-hidden="true" className="size-4" /> {title}
                </button>
              </h2>
            ) : (
              <h2 className="text-lg font-semibold text-foreground" id={titleId}>
                {title}
              </h2>
            )}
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
        <div
          className={
            placement === 'right'
              ? 'flex min-h-0 flex-1 flex-col'
              : scrollBody
                ? 'min-h-0 min-w-0 overflow-y-auto overscroll-contain px-5 pt-2 pb-5 [scrollbar-gutter:stable] sm:px-6'
                : 'mt-6'
          }
        >
          {children}
        </div>
        {footer ? (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-border px-5 py-3 sm:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}
