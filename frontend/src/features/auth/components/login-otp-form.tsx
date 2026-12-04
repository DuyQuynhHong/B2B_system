'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import type { AuthSession } from '@/lib/api/types';
import { authQueryKeys } from '../auth.queries';
import { useAuthStore } from '../auth.store';

interface LoginOtpFormProps {
  challengeId: string;
  onVerify: (code: string) => Promise<AuthSession>;
  onResend: () => Promise<unknown>;
  purpose: 'login' | 'registration';
  onBack: () => void;
  onSuccess: (session: AuthSession) => void;
}

export function LoginOtpForm({
  challengeId,
  onBack,
  onSuccess,
  onVerify,
  onResend,
  purpose,
}: LoginOtpFormProps) {
  const [code, setCode] = useState('');
  const [resent, setResent] = useState(false);
  const [wait, setWait] = useState(60);

  useEffect(() => {
    if (wait <= 0) {
      return;
    }

    const timer = window.setTimeout(() => setWait(wait - 1), 1000);

    return () => window.clearTimeout(timer);
  }, [wait, challengeId]);
  const queryClient = useQueryClient();
  const setSession = useAuthStore((state) => state.setSession);
  const verify = useMutation({
    mutationFn: () => onVerify(code),
    onSuccess: (session) => {
      queryClient.clear();
      setSession(session);
      queryClient.setQueryData(authQueryKeys.me(), session.user);
      onSuccess(session);
    },
  });
  const resend = useMutation({
    mutationFn: onResend,
    onSuccess: () => {
      setResent(true);
      setWait(60);
      setCode('');
    },
  });
  const pending = verify.isPending || resend.isPending;
  const error = verify.error ?? resend.error;

  return (
    <form
      className="auth-form"
      onSubmit={(event) => {
        event.preventDefault();

        if (!pending && /^[0-9]{6}$/.test(code)) {
          resend.reset();
          verify.mutate();
        }
      }}
    >
      <p role="status">
        {resent
          ? 'Đã gửi mã mới. Hãy sử dụng mã trong email mới nhất.'
          : 'Nhập mã 6 số đã gửi đến email của tài khoản.'}
      </p>
      {error ? (
        <p className="auth-error" role="alert">
          {error.message}
        </p>
      ) : null}
      <div className="auth-fields">
        <div className="auth-field">
          <label htmlFor="login-otp">
            Mã OTP
            <RequiredMark />
          </label>
          <Input
            autoComplete="one-time-code"
            disabled={pending}
            id="login-otp"
            inputMode="numeric"
            maxLength={6}
            onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ''))}
            required
            value={code}
          />
        </div>
        <Button disabled={pending || code.length !== 6} type="submit">
          {verify.isPending
            ? 'Đang xác minh...'
            : purpose === 'registration'
              ? 'Xác minh và tạo tài khoản'
              : 'Xác minh và đăng nhập'}
        </Button>
        <Button
          disabled={pending || wait > 0}
          onClick={() => {
            verify.reset();
            setResent(false);
            resend.mutate();
          }}
        >
          {resend.isPending ? 'Đang gửi...' : wait > 0 ? `Gửi lại mã sau ${wait}s` : 'Gửi lại mã'}
        </Button>
        <Button disabled={pending} onClick={onBack}>
          {purpose === 'registration' ? 'Quay lại đăng ký' : 'Quay lại đăng nhập'}
        </Button>
      </div>
    </form>
  );
}
