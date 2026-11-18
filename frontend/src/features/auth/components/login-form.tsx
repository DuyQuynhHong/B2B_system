'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from 'lucide-react';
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
    defaultValues: { username: '', password: '' },
    resolver: zodResolver(loginSchema),
  });
  const apiError = loginMutation.error instanceof ApiError ? loginMutation.error : null;

  const onSubmit = (input: LoginInput) => {
    loginMutation.mutate(input, {
      onSuccess: () => router.replace(appRoutes.dashboard),
    });
  };

  return (
    <form className="space-y-5" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      {apiError ? (
        <div
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-5 text-red-700"
          role="alert"
        >
          <p className="font-medium">Không thể đăng nhập</p>
          <p className="mt-1 text-red-600">{apiError.message}</p>
          {apiError.details.length > 0 ? (
            <ul className="mt-2 list-disc space-y-1 pl-5">
              {apiError.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div>
        <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="username">
          Tên đăng nhập
        </label>
        <div className="relative">
          <UserRound
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          />
          <Input
            aria-describedby={errors.username ? 'username-error' : undefined}
            aria-invalid={Boolean(errors.username)}
            autoComplete="username"
            className="pl-10"
            disabled={loginMutation.isPending}
            id="username"
            placeholder="Nhập tên đăng nhập"
            {...register('username')}
          />
        </div>
        {errors.username ? (
          <p className="mt-1.5 text-sm text-red-600" id="username-error">
            {errors.username.message}
          </p>
        ) : null}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-4">
          <label className="text-sm font-medium text-slate-700" htmlFor="password">
            Mật khẩu
          </label>
          <Link
            className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline"
            href={appRoutes.forgotPassword}
          >
            Quên mật khẩu?
          </Link>
        </div>
        <div className="relative">
          <LockKeyhole
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
          />
          <Input
            aria-describedby={errors.password ? 'password-error' : undefined}
            aria-invalid={Boolean(errors.password)}
            autoComplete="current-password"
            className="px-10"
            disabled={loginMutation.isPending}
            id="password"
            placeholder="Nhập mật khẩu"
            type={showPassword ? 'text' : 'password'}
            {...register('password')}
          />
          <button
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            onClick={() => setShowPassword((current) => !current)}
            type="button"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="size-4" />
            ) : (
              <Eye aria-hidden="true" className="size-4" />
            )}
          </button>
        </div>
        {errors.password ? (
          <p className="mt-1.5 text-sm text-red-600" id="password-error">
            {errors.password.message}
          </p>
        ) : null}
      </div>

      <Button className="mt-2" disabled={loginMutation.isPending} type="submit">
        {loginMutation.isPending ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="mr-2 size-4 animate-spin motion-reduce:animate-none"
            />
            Đang đăng nhập...
          </>
        ) : (
          'Đăng nhập'
        )}
      </Button>
    </form>
  );
}
