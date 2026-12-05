'use client';

import Script from 'next/script';
import { useRef, useState } from 'react';

interface GoogleWindow extends Window {
  google?: {
    accounts: {
      id: {
        initialize: (config: {
          client_id: string;
          callback: (value: { credential: string }) => void;
        }) => void;
        renderButton: (
          target: HTMLElement,
          options: { theme: string; size: string; locale: string; width: number },
        ) => void;
      };
    };
  };
}

export function GoogleSignInButton({
  disabled,
  onCredential,
}: {
  disabled: boolean;
  onCredential: (credential: string) => void;
}) {
  const target = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

  if (!clientId) {
    return (
      <>
        <button
          aria-describedby="google-sign-in-status"
          className="auth-google-button"
          disabled
          type="button"
        >
          Đăng nhập với Google
        </button>
        <p className="text-center text-sm text-muted" id="google-sign-in-status">
          Đăng nhập Google hiện chưa được thiết lập.
        </p>
      </>
    );
  }

  return (
    <>
      <Script
        onError={() => setFailed(true)}
        onReady={() => {
          const google = (window as GoogleWindow).google?.accounts.id;

          if (!google || !target.current) {
            setFailed(true);

            return;
          }

          google.initialize({
            client_id: clientId,
            callback: ({ credential }) => onCredential(credential),
          });
          google.renderButton(target.current, {
            theme: 'outline',
            size: 'large',
            locale: 'vi',
            width: Math.min(target.current.clientWidth || 400, 400),
          });
        }}
        src="https://accounts.google.com/gsi/client"
      />
      <div className="flex justify-center">
        <div className="w-full max-w-[400px]" inert={disabled} ref={target} />
      </div>
      {!failed ? (
        <p className="text-center text-sm text-muted">Dùng Gmail đã đăng ký với iKiot.</p>
      ) : null}
      {failed ? <p role="alert">Không tải được nút đăng nhập Google. Hãy tải lại trang.</p> : null}
    </>
  );
}
