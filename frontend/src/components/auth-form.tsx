'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Layers2, LoaderCircle } from 'lucide-react';
import { z } from 'zod';
import { useAuthMutation } from '@/hooks/use-api';
import { changePasswordSchema, forgotSchema, loginSchema, resetSchema } from '@/lib/schemas';
import { ErrorBlock } from './ui';

type AuthValues = {
  username?: string;
  password?: string;
  email?: string;
  token?: string;
  newPassword?: string;
  currentPassword?: string;
};
type Mode = 'login' | 'forgot' | 'reset' | 'change';

const forms: Record<
  Mode,
  {
    title: string;
    subtitle: string;
    path: string;
    schema: z.ZodType<AuthValues, AuthValues>;
    fields: { name: keyof AuthValues; label: string; type: string; autoComplete: string }[];
  }
> = {
  login: {
    title: 'Đăng nhập',
    subtitle: 'Không gian vận hành dành cho đội ngũ của bạn.',
    path: 'auth/login',
    schema: loginSchema,
    fields: [
      { name: 'username', label: 'Tên đăng nhập', type: 'text', autoComplete: 'username' },
      { name: 'password', label: 'Mật khẩu', type: 'password', autoComplete: 'current-password' },
    ],
  },
  forgot: {
    title: 'Quên mật khẩu',
    subtitle: 'Nhập email tài khoản để nhận hướng dẫn đặt lại.',
    path: 'auth/forgot-password',
    schema: forgotSchema,
    fields: [{ name: 'email', label: 'Email', type: 'email', autoComplete: 'email' }],
  },
  reset: {
    title: 'Đặt lại mật khẩu',
    subtitle: 'Mật khẩu mới cần ít nhất 12 ký tự, chữ hoa, chữ thường và số.',
    path: 'auth/reset-password',
    schema: resetSchema,
    fields: [
      {
        name: 'newPassword',
        label: 'Mật khẩu mới',
        type: 'password',
        autoComplete: 'new-password',
      },
    ],
  },
  change: {
    title: 'Đổi mật khẩu',
    subtitle: 'Sau khi đổi mật khẩu, bạn sẽ đăng nhập lại.',
    path: 'auth/change-password',
    schema: changePasswordSchema,
    fields: [
      {
        name: 'currentPassword',
        label: 'Mật khẩu hiện tại',
        type: 'password',
        autoComplete: 'current-password',
      },
      {
        name: 'newPassword',
        label: 'Mật khẩu mới',
        type: 'password',
        autoComplete: 'new-password',
      },
    ],
  },
};

export function AuthForm({ mode, token = '' }: { mode: Mode; token?: string }) {
  const definition = forms[mode];
  const router = useRouter();
  const [success, setSuccess] = useState(false);
  const mutation = useAuthMutation(
    mode === 'reset' ? `${definition.path}/${encodeURIComponent(token)}` : definition.path,
  );
  const form = useForm<AuthValues>({
    resolver: zodResolver(definition.schema),
    defaultValues: {
      token,
      ...Object.fromEntries(definition.fields.map((field) => [field.name, ''])),
    },
  });

  async function submit(values: AuthValues) {
    try {
      await mutation.mutateAsync(
        Object.fromEntries(
          Object.entries(values).filter(
            ([key, value]) => value !== undefined && (mode === 'reset' || key !== 'token'),
          ),
        ),
      );

      if (mode === 'login' || mode === 'change') {
        router.replace(mode === 'login' ? '/workspace' : '/login');
        router.refresh();
      } else {
        setSuccess(true);
      }
    } catch {
      // Keep the form and server error visible; credentials are never persisted.
    }
  }

  return (
    <div className={mode === 'change' ? 'account-form' : 'auth-page'}>
      <div className="auth-card">
        <Link href="/login" className="brand mb-10">
          <span className="brand-mark">
            <Layers2 className="size-5" />
          </span>
          B2B Workspace
        </Link>
        <h1>{definition.title}</h1>
        <p className="mt-2 mb-7 text-sm text-muted">{definition.subtitle}</p>
        {success ? (
          <div className="space-y-5">
            <p role="status" className="info-banner">
              {mode === 'forgot'
                ? 'Nếu email đã đăng ký, hướng dẫn đặt lại sẽ được gửi đến bạn.'
                : 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.'}
            </p>
            <Link className="btn btn-primary w-full" href="/login">
              Về đăng nhập
            </Link>
          </div>
        ) : (
          <form noValidate onSubmit={form.handleSubmit(submit)} className="space-y-4">
            {definition.fields.map((field) => (
              <div className="field" key={field.name}>
                <label htmlFor={`auth-${field.name}`}>
                  {field.label}
                  <span className="text-danger"> *</span>
                </label>
                <input
                  className={`input ${form.formState.errors[field.name] ? 'input-error' : ''}`}
                  id={`auth-${field.name}`}
                  type={field.type}
                  autoComplete={field.autoComplete}
                  aria-invalid={Boolean(form.formState.errors[field.name])}
                  aria-describedby={`auth-error-${field.name}`}
                  {...form.register(field.name)}
                />
                <p className="field-error" id={`auth-error-${field.name}`} role="alert">
                  {form.formState.errors[field.name]?.message}
                </p>
              </div>
            ))}
            {form.formState.errors.token && (
              <p role="alert" className="field-error">
                {form.formState.errors.token.message}
              </p>
            )}
            {mutation.error && <ErrorBlock error={mutation.error} />}
            <button
              type="submit"
              className="btn btn-primary w-full"
              aria-busy={mutation.isPending}
              aria-disabled={mutation.isPending}
              onClick={(event) => {
                if (mutation.isPending) {
                  event.preventDefault();
                }
              }}
            >
              {mutation.isPending && <LoaderCircle className="size-4 animate-spin" />}
              {mode === 'login'
                ? 'Đăng nhập'
                : mode === 'forgot'
                  ? 'Gửi hướng dẫn'
                  : 'Lưu mật khẩu mới'}
            </button>
            {mode === 'login' ? (
              <Link href="/forgot-password" className="text-link block text-center text-sm">
                Quên mật khẩu?
              </Link>
            ) : (
              <Link
                href={mode === 'change' ? '/workspace' : '/login'}
                className="text-link block text-center text-sm"
              >
                Quay lại
              </Link>
            )}
          </form>
        )}
      </div>
      <p className="auth-caption">Khách hàng · Đơn hàng · Kho · Giao hàng · Công nợ</p>
    </div>
  );
}
