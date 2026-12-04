'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, LoaderCircle, Mail } from 'lucide-react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/api-error';
import { appRoutes } from '@/lib/routes';

import { useForgotPasswordMutation } from '../auth.queries';
import { forgotPasswordSchema, type ForgotPasswordInput } from '../auth.schema';

export function ForgotPasswordForm() {
  const forgotPasswordMutation = useForgotPasswordMutation();
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<ForgotPasswordInput>({
    defaultValues: { email: '' },
    resolver: zodResolver(forgotPasswordSchema),
  });
  const apiError =
    forgotPasswordMutation.error instanceof ApiError ? forgotPasswordMutation.error : null;

  const onSubmit = (input: ForgotPasswordInput) => {
    forgotPasswordMutation.mutate(input);
  };

  if (forgotPasswordMutation.isSuccess) {
    return (
      <div className="space-y-6">
        <div
          className="rounded-2xl border border-success/30 bg-success-bg p-4 text-sm leading-6 text-success"
          role="status"
        >
          <p className="font-medium">Yêu cầu đã được tiếp nhận</p>
          <p className="mt-1 text-success">
            Nếu email thuộc một tài khoản đang hoạt động, hướng dẫn đặt lại mật khẩu sẽ được gửi đến
            hộp thư đó.
          </p>
        </div>
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:text-primary-hover hover:underline"
          href={appRoutes.login}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Quay lại đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form className="space-y-5" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      {apiError ? (
        <div
          className="rounded-2xl border border-error-border bg-error-bg p-4 text-sm leading-5 text-error-text"
          role="alert"
        >
          <p className="font-medium">Không thể gửi yêu cầu</p>
          <p className="mt-1 text-error-text">{apiError.message}</p>
        </div>
      ) : null}

      <div>
        <label className="mb-2 block text-sm font-medium text-foreground" htmlFor="email">
          Email công việc
          <RequiredMark />
        </label>
        <div className="relative">
          <Mail
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          />
          <Input
            aria-describedby={errors.email ? 'email-error' : 'email-hint'}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className="pl-10"
            disabled={forgotPasswordMutation.isPending}
            id="email"
            placeholder="name@company.com"
            type="email"
            {...register('email')}
          />
        </div>
        {errors.email ? (
          <p className="mt-1.5 text-sm text-error-text" id="email-error">
            {errors.email.message}
          </p>
        ) : (
          <p className="mt-1.5 text-xs leading-5 text-muted" id="email-hint">
            Nhập email đã được đăng ký với hệ thống.
          </p>
        )}
      </div>

      <Button disabled={forgotPasswordMutation.isPending} type="submit">
        {forgotPasswordMutation.isPending ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="mr-2 size-4 animate-spin motion-reduce:animate-none"
            />
            Đang gửi yêu cầu...
          </>
        ) : (
          'Gửi hướng dẫn đặt lại mật khẩu'
        )}
      </Button>

      <Link
        className="flex items-center justify-center gap-2 text-sm font-medium text-muted hover:text-foreground"
        href={appRoutes.login}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Quay lại đăng nhập
      </Link>
    </form>
  );
}
