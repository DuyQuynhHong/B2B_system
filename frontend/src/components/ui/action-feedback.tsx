'use client';

import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { create } from 'zustand';
import { Modal } from './modal';
import { Toast, type ToastType } from './toast';

interface Notice {
  id: number;
  message: string;
  type: ToastType;
  durationMs?: number;
}

const useNotices = create<{
  sequence: number;
  notices: Notice[];
  dismiss: (id: number) => void;
}>((set) => ({
  sequence: 0,
  notices: [],
  dismiss: (id) => set(({ notices }) => ({ notices: notices.filter((item) => item.id !== id) })),
}));

export function notify(message: string, type: ToastType = 'success', durationMs?: number) {
  useNotices.setState(({ sequence, notices }) => {
    const id = sequence + 1;

    return { sequence: id, notices: [...notices.slice(-3), { id, message, type, durationMs }] };
  });
}

function ToastViewport() {
  const notices = useNotices((state) => state.notices);
  const dismiss = useNotices((state) => state.dismiss);

  return (
    <div className="pointer-events-none fixed top-5 right-5 left-5 z-[100] grid max-w-sm gap-2 sm:left-auto sm:w-sm">
      {notices.map(({ id, message, type, durationMs }) => (
        <Toast
          durationMs={durationMs}
          inStack
          key={id}
          message={message}
          type={type}
          onClose={() => dismiss(id)}
        />
      ))}
    </div>
  );
}

interface Confirmation {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => Promise<unknown>;
}

const ConfirmationContext = createContext<((request: Confirmation) => void) | null>(null);

export function useActionConfirmation() {
  const confirm = useContext(ConfirmationContext);

  if (!confirm) {
    throw new Error('ActionFeedbackProvider is required');
  }

  return confirm;
}

export function ActionFeedbackProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Confirmation | null>(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const submitting = useRef(false);

  function open(next: Confirmation) {
    setError('');
    setRequest((current) => current ?? next);
  }

  function cancel() {
    if (!submitting.current) {
      setRequest(null);
    }
  }

  async function confirm() {
    if (!request || submitting.current) {
      return;
    }

    submitting.current = true;
    setPending(true);
    setError('');

    try {
      await request.onConfirm();
      setRequest(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể thực hiện. Vui lòng thử lại.');
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  return (
    <ConfirmationContext.Provider value={open}>
      {children}
      <ToastViewport />
      {request ? (
        <Modal
          className="sm:max-w-md"
          closeDisabled={pending}
          description={request.description}
          onClose={cancel}
          open
          role="alertdialog"
          title={request.title}
        >
          {error ? (
            <p className="field-error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="modal-footer" aria-busy={pending}>
            <button
              className="btn"
              data-modal-autofocus
              disabled={pending}
              onClick={cancel}
              type="button"
            >
              Quay lại
            </button>
            <button
              className={`btn btn-${request.tone ?? 'danger'}`}
              disabled={pending}
              onClick={() => void confirm()}
              type="button"
            >
              {pending ? 'Đang xử lý…' : (request.confirmLabel ?? 'Xác nhận xóa')}
            </button>
          </div>
        </Modal>
      ) : null}
    </ConfirmationContext.Provider>
  );
}
