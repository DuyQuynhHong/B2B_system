'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/api-error';
import { appRoutes, staffRoutes } from '@/lib/routes';
import { signInDestination } from '@/features/workspace/managed-workspace';

import { useLoginMutation } from '../auth.queries';
import { loginSchema, type LoginInput } from '../auth.schema';
import { requestGoogleOtp, resendLoginOtp, verifyLoginOtp } from '../auth.api';
import { GoogleSignInButton } from './google-sign-in-button';
import { LoginOtpForm } from './login-otp-form';

export function LoginForm({ staff = false }: { staff?: boolean }) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const loginMutation = useLoginMutation();
  const otp = useMutation({ mutationFn: requestGoogleOtp });
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<LoginInput>({
    defaultValues: { username: '', password: '' },
    resolver: zodResolver(loginSchema),
  });
  const error = otp.error ?? loginMutation.error;
  const apiError = error instanceof ApiError ? error : null;
  const pending = otp.isPending || loginMutation.isPending;
  const onSubmit = (input: LoginInput) => {
    otp.reset();
    loginMutation.mutate(input, {
      onSuccess: ({ user }) => router.replace(signInDestination(user, staff)),
    });
  };

  const challenge = otp.data;

  if (challenge) {
    return (
      <LoginOtpForm
        challengeId={challenge.challengeId}
        onBack={() => otp.reset()}
        onVerify={(code) => verifyLoginOtp(challenge.challengeId, code)}
        onResend={() => resendLoginOtp(challenge.challengeId)}
        purpose="login"
        onSuccess={({ user }) => router.replace(signInDestination(user, staff))}
      />
    );
  }

  return (
    <form
      className="auth-form"
      method="post"
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
    >
      {apiError ? (
        <div className="auth-error" role="alert">
          <p className="font-medium">Không thể đăng nhập</p>
          <p>{apiError.message}</p>
        </div>
      ) : null}

      <div className="auth-fields">
        <div className="auth-field">
          <label htmlFor="username">
            Tên đăng nhập hoặc số điện thoại
            <RequiredMark />
          </label>
          <Input
            aria-describedby={errors.username ? 'username-error' : undefined}
            aria-invalid={Boolean(errors.username)}
            autoComplete="username"
            disabled={pending}
            id="username"
            placeholder="Nhập tên đăng nhập hoặc số điện thoại"
            type="text"
            {...register('username')}
          />
          {errors.username ? <p id="username-error">{errors.username.message}</p> : null}
        </div>

        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="password">
              Mật khẩu
              <RequiredMark />
            </label>
            <Link href={appRoutes.forgotPassword}>Quên mật khẩu?</Link>
          </div>
          <div className="relative">
            <Input
              aria-describedby={errors.password ? 'password-error' : undefined}
              aria-invalid={Boolean(errors.password)}
              autoComplete="current-password"
              className="pr-10"
              disabled={pending}
              id="password"
              placeholder="Nhập mật khẩu"
              type={showPassword ? 'text' : 'password'}
              {...register('password')}
            />
            <button
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              className="auth-password-toggle"
              onClick={() => setShowPassword((current) => !current)}
              type="button"
            >
              {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          </div>
          {errors.password ? <p id="password-error">{errors.password.message}</p> : null}
        </div>

        <Button disabled={pending} type="submit">
          {pending ? (
            <>
              <LoaderCircle aria-hidden="true" className="mr-2 size-4 animate-spin" />
              Đang đăng nhập...
            </>
          ) : (
            'Đăng nhập'
          )}
        </Button>

        {staff ? null : (
          <>
            <div className="auth-divider">
              <span>Hoặc</span>
            </div>
            <GoogleSignInButton
              disabled={pending}
              onCredential={(credential) => {
                loginMutation.reset();
                otp.mutate(credential);
              }}
            />
            {otp.isPending ? <p role="status">Đang gửi mã đến Gmail...</p> : null}
          </>
        )}
      </div>

      {staff ? null : (
        <p className="auth-switch">
          Chưa có tài khoản? <Link href={appRoutes.register}>Đăng ký ngay</Link>
        </p>
      )}
    </form>
  );
}
