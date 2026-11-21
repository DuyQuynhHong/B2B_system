'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, Check, Eye, EyeOff, LoaderCircle, LockKeyhole } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/api-error';
import { appRoutes } from '@/lib/routes';

import { useResetPasswordMutation } from '../auth.queries';
import { resetPasswordSchema, type ResetPasswordInput } from '../auth.schema';

interface ResetPasswordFormProps {
  token: string;
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
  const [visibleField, setVisibleField] = useState<'newPassword' | 'confirmPassword' | null>(null);
  const resetPasswordMutation = useResetPasswordMutation();
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<ResetPasswordInput>({
    defaultValues: { newPassword: '', confirmPassword: '' },
    resolver: zodResolver(resetPasswordSchema),
  });
  const apiError =
    resetPasswordMutation.error instanceof ApiError ? resetPasswordMutation.error : null;

  const onSubmit = (input: ResetPasswordInput) => {
    resetPasswordMutation.mutate({ token, input });
  };

  if (!token.trim()) {
    return (
      <div className="space-y-6">
        <div
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
          role="alert"
        >
          <p className="font-medium">Liên kết không hợp lệ</p>
          <p className="mt-1 text-red-600">
            Liên kết đặt lại mật khẩu thiếu mã xác thực. Vui lòng yêu cầu một liên kết mới.
          </p>
        </div>
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline"
          href={appRoutes.forgotPassword}
        >
          Yêu cầu liên kết mới
        </Link>
      </div>
    );
  }

  if (resetPasswordMutation.isSuccess) {
    return (
      <div className="space-y-6">
        <div
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm leading-6 text-emerald-700"
          role="status"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-emerald-100">
              <Check aria-hidden="true" className="size-4" />
            </span>
            <div>
              <p className="font-medium">Mật khẩu đã được cập nhật</p>
              <p className="mt-1 text-emerald-600">
                Tất cả phiên đăng nhập cũ đã được đăng xuất. Bạn có thể đăng nhập bằng mật khẩu mới.
              </p>
            </div>
          </div>
        </div>
        <Link
          className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline"
          href={appRoutes.login}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Đi đến trang đăng nhập
        </Link>
      </div>
    );
  }

  return (
    <form className="space-y-5" noValidate onSubmit={(event) => void handleSubmit(onSubmit)(event)}>
      {apiError ? (
        <div
          className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm leading-5 text-red-700"
          role="alert"
        >
          <p className="font-medium">Không thể đặt lại mật khẩu</p>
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

      <PasswordField
        autoComplete="new-password"
        disabled={resetPasswordMutation.isPending}
        error={errors.newPassword?.message}
        id="newPassword"
        label="Mật khẩu mới"
        register={register('newPassword')}
        visible={visibleField === 'newPassword'}
        onToggle={() =>
          setVisibleField((current) => (current === 'newPassword' ? null : 'newPassword'))
        }
      />

      <PasswordField
        autoComplete="new-password"
        disabled={resetPasswordMutation.isPending}
        error={errors.confirmPassword?.message}
        id="confirmPassword"
        label="Xác nhận mật khẩu mới"
        register={register('confirmPassword')}
        visible={visibleField === 'confirmPassword'}
        onToggle={() =>
          setVisibleField((current) => (current === 'confirmPassword' ? null : 'confirmPassword'))
        }
      />

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
        Mật khẩu cần có 12–128 ký tự, gồm ít nhất một chữ hoa, một chữ thường và một chữ số.
      </div>

      <Button disabled={resetPasswordMutation.isPending} type="submit">
        {resetPasswordMutation.isPending ? (
          <>
            <LoaderCircle
              aria-hidden="true"
              className="mr-2 size-4 animate-spin motion-reduce:animate-none"
            />
            Đang cập nhật...
          </>
        ) : (
          'Cập nhật mật khẩu'
        )}
      </Button>

      <Link
        className="flex items-center justify-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950"
        href={appRoutes.login}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Quay lại đăng nhập
      </Link>
    </form>
  );
}

interface PasswordFieldProps {
  id: 'newPassword' | 'confirmPassword';
  label: string;
  autoComplete: string;
  disabled: boolean;
  error: string | undefined;
  visible: boolean;
  register: ReturnType<ReturnType<typeof useForm<ResetPasswordInput>>['register']>;
  onToggle: () => void;
}

function PasswordField({
  id,
  label,
  autoComplete,
  disabled,
  error,
  visible,
  register,
  onToggle,
}: PasswordFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor={id}>
        {label}
      </label>
      <div className="relative">
        <LockKeyhole
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
        />
        <Input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          autoComplete={autoComplete}
          className="px-10"
          disabled={disabled}
          id={id}
          placeholder="Nhập mật khẩu"
          type={visible ? 'text' : 'password'}
          {...register}
        />
        <button
          aria-label={visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded text-slate-400 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          onClick={onToggle}
          type="button"
        >
          {visible ? (
            <EyeOff aria-hidden="true" className="size-4" />
          ) : (
            <Eye aria-hidden="true" className="size-4" />
          )}
        </button>
      </div>
      {error ? (
        <p className="mt-1.5 text-sm text-red-600" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
