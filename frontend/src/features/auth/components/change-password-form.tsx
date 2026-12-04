'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, LoaderCircle } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api/api-error';
import { appRoutes } from '@/lib/routes';

import { useChangePasswordMutation } from '../auth.queries';
import { changePasswordSchema, type ChangePasswordInput } from '../auth.schema';

type PasswordFieldName = 'currentPassword' | 'newPassword' | 'confirmPassword';

export function ChangePasswordForm({
  compact = false,
  onCancel,
}: { compact?: boolean; onCancel?: () => void } = {}) {
  const router = useRouter();
  const [visibleField, setVisibleField] = useState<PasswordFieldName | null>(null);
  const changePasswordMutation = useChangePasswordMutation();
  const {
    formState: { errors },
    handleSubmit,
    register,
  } = useForm<ChangePasswordInput>({
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
    resolver: zodResolver(changePasswordSchema),
  });
  const apiError =
    changePasswordMutation.error instanceof ApiError ? changePasswordMutation.error : null;

  const onSubmit = (input: ChangePasswordInput) => {
    changePasswordMutation.mutate(input, {
      onSuccess: () => router.replace(appRoutes.login),
    });
  };

  return (
    <section className={compact ? '' : 'rounded-2xl border border-border bg-surface p-5 sm:p-6'}>
      <form
        className="max-w-lg space-y-5"
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      >
        {apiError ? (
          <div
            className="rounded-2xl border border-error-border bg-error-bg p-4 text-sm leading-5 text-error-text"
            role="alert"
          >
            <p className="font-medium">Không thể đổi mật khẩu</p>
            <p className="mt-1 text-error-text">{apiError.message}</p>
          </div>
        ) : null}

        <SecurityPasswordField
          autoComplete="current-password"
          compact={compact}
          disabled={changePasswordMutation.isPending}
          error={errors.currentPassword?.message}
          id="currentPassword"
          label="Mật khẩu hiện tại"
          register={register('currentPassword')}
          visible={visibleField === 'currentPassword'}
          onToggle={() =>
            setVisibleField((current) => (current === 'currentPassword' ? null : 'currentPassword'))
          }
        />

        <SecurityPasswordField
          autoComplete="new-password"
          compact={compact}
          disabled={changePasswordMutation.isPending}
          error={errors.newPassword?.message}
          id="newPassword"
          label="Mật khẩu mới"
          register={register('newPassword')}
          visible={visibleField === 'newPassword'}
          onToggle={() =>
            setVisibleField((current) => (current === 'newPassword' ? null : 'newPassword'))
          }
        />

        <SecurityPasswordField
          autoComplete="new-password"
          compact={compact}
          disabled={changePasswordMutation.isPending}
          error={errors.confirmPassword?.message}
          id="confirmPassword"
          label="Xác nhận mật khẩu mới"
          register={register('confirmPassword')}
          visible={visibleField === 'confirmPassword'}
          onToggle={() =>
            setVisibleField((current) => (current === 'confirmPassword' ? null : 'confirmPassword'))
          }
        />

        {!compact ? (
          <p className="rounded-2xl border border-border bg-surface-hover p-4 text-xs leading-5 text-muted">
            Mật khẩu mới cần có 12–128 ký tự, gồm chữ hoa, chữ thường và chữ số.
          </p>
        ) : null}
        <div className={compact ? 'flex justify-end gap-2 pt-3' : ''}>
          {compact ? (
            <button
              className="rounded-xl border border-border-strong bg-surface px-4 py-2"
              onClick={onCancel}
              type="button"
            >
              Hủy
            </button>
          ) : null}
          <Button className="sm:w-auto" disabled={changePasswordMutation.isPending} type="submit">
            {changePasswordMutation.isPending ? (
              <>
                <LoaderCircle
                  aria-hidden="true"
                  className="mr-2 size-4 animate-spin motion-reduce:animate-none"
                />
                Đang cập nhật...
              </>
            ) : compact ? (
              'Cập nhật'
            ) : (
              'Đổi mật khẩu'
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}

interface SecurityPasswordFieldProps {
  compact: boolean;
  id: PasswordFieldName;
  label: string;
  autoComplete: string;
  disabled: boolean;
  error: string | undefined;
  visible: boolean;
  register: UseFormRegisterReturn<PasswordFieldName>;
  onToggle: () => void;
}

function SecurityPasswordField({
  compact,
  id,
  label,
  autoComplete,
  disabled,
  error,
  visible,
  register,
  onToggle,
}: SecurityPasswordFieldProps) {
  const errorId = `${id}-error`;

  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-foreground" htmlFor={id}>
        {label}
        <RequiredMark />
      </label>
      <div className="relative">
        <Input
          aria-describedby={error ? errorId : undefined}
          aria-invalid={Boolean(error)}
          autoComplete={autoComplete}
          className={compact ? 'pr-10 bg-surface-hover text-foreground' : 'pr-10'}
          disabled={disabled}
          id={id}
          type={visible ? 'text' : 'password'}
          {...register}
        />
        <button
          aria-label={visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
        <p className="mt-1.5 text-sm text-error-text" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
