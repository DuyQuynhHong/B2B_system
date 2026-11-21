'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/api-error';
import { appRoutes } from '@/lib/routes';

import { useLoginMutation } from '../auth.queries';
import { loginSchema, type LoginInput } from '../auth.schema';

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const loginMutation = useLoginMutation();
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<LoginInput>({
    defaultValues: { businessCode: '', username: '', password: '' },
    resolver: zodResolver(loginSchema),
  });
  const apiError = loginMutation.error instanceof ApiError ? loginMutation.error : null;

  const onSubmit = (input: LoginInput) => {
    loginMutation.mutate(input, {
      onSuccess: () => router.replace(appRoutes.dashboard),
    });
  };

  return (
    <form className="auth-form" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      {apiError ? (
        <div className="auth-error" role="alert">
          <p className="font-medium">Không thể đăng nhập</p>
          <p>{apiError.message}</p>
        </div>
      ) : null}

      <div className="auth-fields">
        <div className="auth-field">
          <label htmlFor="businessCode">Mã doanh nghiệp</label>
          <Input
            aria-invalid={Boolean(errors.businessCode)}
            autoComplete="organization"
            disabled={loginMutation.isPending}
            id="businessCode"
            placeholder="Ví dụ: SHOP_DEMO"
            {...register('businessCode')}
          />
          {errors.businessCode ? <p>{errors.businessCode.message}</p> : null}
        </div>

        <div className="auth-field">
          <label htmlFor="username">Tên đăng nhập</label>
          <Input
            aria-describedby={errors.username ? 'username-error' : undefined}
            aria-invalid={Boolean(errors.username)}
            autoComplete="username"
            disabled={loginMutation.isPending}
            id="username"
            placeholder="Nhập tên đăng nhập"
            type="text"
            {...register('username')}
          />
          {errors.username ? <p id="username-error">{errors.username.message}</p> : null}
        </div>

        <div className="auth-field">
          <div className="auth-label-row">
            <label htmlFor="password">Mật khẩu</label>
            <Link href={appRoutes.forgotPassword}>Quên mật khẩu?</Link>
          </div>
          <div className="relative">
            <Input
              aria-describedby={errors.password ? 'password-error' : undefined}
              aria-invalid={Boolean(errors.password)}
              autoComplete="current-password"
              className="pr-10"
              disabled={loginMutation.isPending}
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

        <Button disabled={loginMutation.isPending} type="submit">
          {loginMutation.isPending ? (
            <>
              <LoaderCircle aria-hidden="true" className="mr-2 size-4 animate-spin" />
              Đang đăng nhập...
            </>
          ) : (
            'Đăng nhập'
          )}
        </Button>

        <div className="auth-divider">
          <span>Hoặc</span>
        </div>

        <button className="auth-google-button" type="button">
          <span aria-hidden="true" className="auth-google-mark">
            G
          </span>
          Đăng nhập với Google
        </button>
      </div>

      <p className="auth-switch">
        Chưa có tài khoản? <Link href={appRoutes.register}>Đăng ký ngay</Link>
      </p>
    </form>
  );
}
