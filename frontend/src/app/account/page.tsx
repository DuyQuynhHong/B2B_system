'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, KeyRound, Shield } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

import { ChangePasswordForm } from '@/features/auth/components/change-password-form';
import { authQueryKeys, useCurrentUserQuery } from '@/features/auth/auth.queries';
import { useAuthStore } from '@/features/auth/auth.store';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { Modal } from '@/components/ui/modal';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess, AuthUser } from '@/lib/api/types';
import { appRoutes } from '@/lib/routes';

import styles from './account.module.css';

type Profile = {
  firstName: string;
  lastName: string;
  email: string;
  gender: string;
  dob: string;
  address: string;
};

function profileFromUser(user: AuthUser): Profile {
  const parts = user.fullName.trim().split(/\s+/);

  return {
    firstName: user.firstName ?? parts.slice(0, -1).join(' '),
    lastName: user.lastName ?? parts.at(-1) ?? '',
    email: user.email ?? '',
    gender: user.gender ?? '',
    dob: user.dob?.slice(0, 10) ?? '',
    address: user.address ?? '',
  };
}

export default function AccountPage() {
  const router = useRouter();
  const currentUser = useCurrentUserQuery();
  const client = useQueryClient();
  const clearSession = useAuthStore((state) => state.clearSession);
  const [form, setForm] = useState<Profile>({
    firstName: '',
    lastName: '',
    email: '',
    gender: '',
    dob: '',
    address: '',
  });
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  useEffect(() => {
    const user = currentUser.data;

    if (user) {
      setForm(profileFromUser(user));
    }
  }, [currentUser.data]);

  const update = useMutation({
    meta: { successMessage: 'Đã cập nhật thông tin tài khoản.' },
    mutationFn: async () => {
      const response = await apiClient.patch<ApiSuccess<AuthUser>>('/auth/me', {
        ...form,
        email: form.email || null,
        gender: form.gender || null,
        dob: form.dob || null,
        address: form.address || null,
      });

      return response.data;
    },
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: authQueryKeys.me() });
    },
  });

  const deleteAccount = useMutation({
    meta: { successMessage: 'Đã xóa tài khoản.' },
    mutationFn: () =>
      apiClient.delete<ApiSuccess<{ loggedOut: boolean }>>('/auth/me', {
        body: { password: deletePassword },
      }),
    onSuccess: () => {
      client.clear();
      clearSession();
      router.replace(appRoutes.login);
    },
  });

  function field(
    label: string,
    key: keyof Profile,
    options?: { type?: string; placeholder?: string; disabled?: boolean },
  ) {
    return (
      <label className={styles.field}>
        {label}
        <input
          disabled={options?.disabled}
          onChange={(event) => {
            setForm({ ...form, [key]: event.target.value });
          }}
          placeholder={options?.placeholder}
          type={options?.type ?? 'text'}
          value={form[key]}
        />
      </label>
    );
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Cài đặt tài khoản">
      <div className={styles.page}>
        <nav className={styles.breadcrumb} aria-label="Đường dẫn">
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <ChevronRight size={14} /> Cài đặt <ChevronRight size={14} /> Tài khoản
        </nav>
        <h1>Cài đặt tài khoản</h1>
        <p>Quản lý thông tin và tùy chọn tài khoản của bạn</p>
        <section className={styles.card}>
          <h2>Thông tin cá nhân</h2>
          <p>Cập nhật thông tin cá nhân hiển thị trên hồ sơ và thanh điều hướng.</p>
          <div className={styles.avatarRow}>
            <span className={styles.avatar}>
              {(form.lastName || form.firstName || 'TK').slice(0, 2).toUpperCase()}
            </span>
            <div>
              <button disabled type="button">
                Tải ảnh mới
              </button>
              <small>Ảnh đại diện hiện chưa được hỗ trợ.</small>
            </div>
          </div>
          <form
            id="profile-form"
            onSubmit={(event) => {
              event.preventDefault();
              update.mutate();
            }}
          >
            <div className={styles.grid}>
              {field('Họ', 'firstName')}
              {field('Tên', 'lastName')}
              {field('Địa chỉ email', 'email', {
                type: 'email',
                placeholder: 'Nhập địa chỉ email',
              })}
              <label className={styles.field}>
                Số điện thoại (Tên đăng nhập)
                <input
                  disabled
                  value={currentUser.data?.phone ?? currentUser.data?.username ?? ''}
                />
              </label>
              <label className={styles.field}>
                Vai trò
                <input disabled value={currentUser.data?.role.name ?? ''} />
              </label>
              <label className={styles.field}>
                Giới tính
                <select
                  onChange={(event) => setForm({ ...form, gender: event.target.value })}
                  value={form.gender}
                >
                  <option value="">Chưa chọn</option>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                  <option value="OTHER">Khác</option>
                </select>
              </label>
              {field('Ngày sinh', 'dob', { type: 'date' })}
              <label className={styles.field}>
                Số CCCD/CMND
                <input disabled placeholder="Chưa được hỗ trợ" />
              </label>
              <label className={styles.field}>
                Mã số thuế
                <input disabled placeholder="Chưa được hỗ trợ" />
              </label>
              <label className={`${styles.field} ${styles.wide}`}>
                Địa chỉ
                <input
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  placeholder="Nhập địa chỉ của bạn"
                  value={form.address}
                />
              </label>
            </div>
          </form>
        </section>
        <section className={styles.card}>
          <h2>Đăng nhập và bảo mật</h2>
          <div className={styles.security}>
            <KeyRound size={20} />
            <div>
              <strong>Mật khẩu</strong>
              <p>
                Đổi mật khẩu để bảo vệ tài khoản. Sau khi đổi, các phiên đăng nhập sẽ hết hiệu lực.
              </p>
            </div>
            <button
              className={styles.passwordButton}
              onClick={() => setPasswordOpen(true)}
              type="button"
            >
              Đổi mật khẩu
            </button>
          </div>
          <div className={styles.security}>
            <Shield size={20} />
            <div>
              <strong>Xác thực 2 lớp cho tài khoản của bạn</strong>
              <p>Yêu cầu mã xác thực khi bạn đăng nhập trên thiết bị lạ.</p>
            </div>
            <input aria-label="Xác thực 2 lớp chưa được hỗ trợ" disabled type="checkbox" />
          </div>
        </section>
        <section className={styles.card}>
          <h2 className={styles.danger}>Vùng nguy hiểm</h2>
          <p>Các hành động không thể đảo ngược và có tính phá hủy dữ liệu.</p>
          <div className={styles.deleteRow}>
            <div>
              <strong>Xóa tài khoản</strong>
              <p>
                Đóng tài khoản và đăng xuất khỏi tất cả thiết bị. Dữ liệu giao dịch của cửa hàng
                được giữ lại.
              </p>
            </div>
            <button onClick={() => setDeleteOpen(true)} type="button">
              Xóa tài khoản
            </button>
          </div>
        </section>
        {update.isError ? (
          <p role="alert" className={styles.danger}>
            {update.error.message}
          </p>
        ) : null}
        <div className={styles.actions}>
          <button disabled={update.isPending} form="profile-form" type="submit">
            {update.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
          <button
            onClick={() => {
              update.reset();

              if (currentUser.data) {
                setForm(profileFromUser(currentUser.data));
              }

              void currentUser.refetch();
            }}
            type="button"
          >
            Hủy
          </button>
        </div>
      </div>
      <Modal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="Đổi mật khẩu"
        description="Nhập mật khẩu mới bên dưới. Sau khi đổi thành công, bạn sẽ được tự động đăng xuất để bảo mật."
        className={styles.passwordModal}
      >
        <ChangePasswordForm compact onCancel={() => setPasswordOpen(false)} />
      </Modal>
      <Modal
        closeDisabled={deleteAccount.isPending}
        open={deleteOpen}
        role="alertdialog"
        onClose={() => {
          if (deleteAccount.isPending) {
            return;
          }

          setDeleteOpen(false);
          setDeletePassword('');
          deleteAccount.reset();
        }}
        title="Xóa tài khoản"
        description="Tài khoản sẽ ngừng hoạt động và tất cả phiên đăng nhập bị thu hồi. Dữ liệu giao dịch của cửa hàng được giữ lại để bảo toàn lịch sử."
        className={styles.passwordModal}
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            deleteAccount.mutate();
          }}
        >
          <label className={styles.field} htmlFor="delete-password">
            <span>
              Nhập mật khẩu hiện tại để xác nhận
              <RequiredMark />
            </span>
            <input
              autoComplete="current-password"
              id="delete-password"
              onChange={(event) => setDeletePassword(event.target.value)}
              required
              type="password"
              value={deletePassword}
            />
          </label>
          {deleteAccount.isError ? (
            <p className={styles.danger} role="alert">
              {deleteAccount.error.message}
            </p>
          ) : null}
          <div className={styles.actions}>
            <button disabled={deleteAccount.isPending || !deletePassword} type="submit">
              {deleteAccount.isPending ? 'Đang xử lý...' : 'Xác nhận xóa tài khoản'}
            </button>
            <button
              onClick={() => {
                setDeleteOpen(false);
                setDeletePassword('');
                deleteAccount.reset();
              }}
              type="button"
            >
              Hủy
            </button>
          </div>
        </form>
      </Modal>
    </ProtectedAuthShell>
  );
}
