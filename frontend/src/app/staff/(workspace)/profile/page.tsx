'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, UserCircle } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { authQueryKeys, useCurrentUserQuery } from '@/features/auth/auth.queries';
import { useAuthStore } from '@/features/auth/auth.store';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess, AuthUser } from '@/lib/api/types';

import { StaffCard, fieldClass } from '../../staff-ui';

export default function StaffProfilePage() {
  const sessionUser = useAuthStore((state) => state.session?.user);
  const currentUser = useCurrentUserQuery();
  const user = currentUser.data ?? sessionUser;

  return user ? <ProfileForm key={user.id} user={user} /> : null;
}

function ProfileForm({ user }: { user: AuthUser }) {
  const queryClient = useQueryClient();
  const parts = user.fullName.trim().split(/\s+/);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const form = {
    firstName: user.firstName ?? parts.slice(0, -1).join(' '),
    lastName: user.lastName ?? parts.at(-1) ?? '',
    email: user.email ?? '',
    gender: user.gender ?? '',
    dob: user.dob?.slice(0, 10) ?? '',
    address: user.address ?? '',
    ...changes,
  };

  const update = useMutation({
    meta: { successMessage: 'Đã cập nhật hồ sơ cá nhân.' },
    mutationFn: async () => {
      const response = await apiClient.patch<ApiSuccess<AuthUser>>('/auth/me', {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim() || null,
        gender: form.gender || null,
        dob: form.dob || null,
        address: form.address.trim() || null,
      });

      return response.data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(authQueryKeys.me(), updated);
      useAuthStore.setState(({ session }) =>
        session?.user.id === updated.id ? { session: { ...session, user: updated } } : {},
      );
      setChanges({});
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    update.mutate();
  }

  function field(label: string, name: keyof typeof form, type = 'text', required = false) {
    return (
      <label className="grid min-w-0 gap-1.5 text-sm font-medium">
        <span>
          {label}
          {required ? <RequiredMark /> : null}
        </span>
        <input
          className={fieldClass}
          onChange={(event) => setChanges({ ...changes, [name]: event.target.value })}
          required={required}
          type={type}
          value={form[name]}
        />
      </label>
    );
  }

  return (
    <div className="grid max-w-5xl items-start gap-4 lg:grid-cols-[minmax(14rem,1fr)_2fr]">
      <StaffCard title="Tài khoản nhân viên">
        <div className="flex items-center gap-3">
          <UserCircle
            className="size-12 shrink-0 rounded-xl bg-primary/10 p-2 text-primary"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="break-words text-lg font-semibold">{user.fullName}</p>
            <p className="text-sm text-muted">{user.role.name}</p>
          </div>
        </div>
        <dl className="mt-5 space-y-3 border-t border-border pt-4 text-sm">
          <div>
            <dt className="text-muted">Doanh nghiệp</dt>
            <dd className="break-words font-medium">{user.business.name}</dd>
          </div>
          <div>
            <dt className="text-muted">Tên đăng nhập</dt>
            <dd className="break-words font-medium">{user.username}</dd>
          </div>
          <div>
            <dt className="text-muted">Số điện thoại</dt>
            <dd className="font-medium">{user.phone ?? '—'}</dd>
          </div>
        </dl>
      </StaffCard>
      <StaffCard title="Thông tin cá nhân">
        <form className="space-y-4" onSubmit={submit}>
          <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2" disabled={update.isPending}>
            {field('Họ và tên đệm', 'firstName', 'text', true)}
            {field('Tên', 'lastName', 'text', true)}
            {field('Email', 'email', 'email')}
            {field('Ngày sinh', 'dob', 'date')}
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">
              Giới tính
              <select
                className={fieldClass}
                onChange={(event) => setChanges({ ...changes, gender: event.target.value })}
                value={form.gender}
              >
                <option value="">Chọn giới tính</option>
                <option value="MALE">Nam</option>
                <option value="FEMALE">Nữ</option>
                <option value="OTHER">Khác</option>
              </select>
            </label>
            {field('Địa chỉ', 'address')}
          </fieldset>
          {update.isError ? (
            <p className="error-block" role="alert">
              {update.error.message}
            </p>
          ) : null}
          <div className="flex justify-end border-t border-border pt-4">
            <Button
              className="gap-2 sm:w-auto"
              disabled={update.isPending || !Object.keys(changes).length}
              type="submit"
            >
              <Save className="size-4" aria-hidden="true" />
              {update.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </div>
        </form>
      </StaffCard>
    </div>
  );
}
