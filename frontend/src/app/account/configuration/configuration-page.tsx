'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  GitBranch,
  LayoutPanelTop,
  Palette,
  Save,
  Store,
  Upload,
  Warehouse,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { canAccessWorkspacePage } from '@/features/workspace/workspace-access';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';

import styles from './configuration.module.css';
import { LocationSettings } from './location-settings';

type BusinessProfile = {
  name: string;
  contactPhone: string | null;
  email: string | null;
  taxCode: string | null;
  address: string | null;
  logoDataUrl: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
};

type FormValues = Record<keyof BusinessProfile, string>;

const emptyForm: FormValues = {
  name: '',
  contactPhone: '',
  email: '',
  taxCode: '',
  address: '',
  logoDataUrl: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountHolder: '',
};

const banks = [
  'Vietcombank',
  'BIDV',
  'VietinBank',
  'Agribank',
  'Techcombank',
  'MB Bank',
  'ACB',
  'VPBank',
  'Sacombank',
  'TPBank',
  'Khác',
];

export function ConfigurationPage({ section }: { section: 'profile' | 'branches' | 'warehouses' }) {
  const user = useAuthStore((state) => state.session?.user);
  const canSave = user?.permissions.includes('business.update');
  const queryClient = useQueryClient();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormValues>(emptyForm);
  const [logoError, setLogoError] = useState('');
  const business = useQuery({
    enabled: section === 'profile',
    queryKey: ['business', 'profile'],
    queryFn: async () => (await apiClient.get<ApiSuccess<BusinessProfile>>('/business')).data,
  });

  useEffect(() => {
    if (business.data) {
      setForm(
        Object.fromEntries(
          Object.keys(emptyForm).map((key) => [
            key,
            business.data[key as keyof BusinessProfile] ?? '',
          ]),
        ) as FormValues,
      );
    }
  }, [business.data]);

  const save = useMutation({
    meta: { successMessage: 'Đã lưu cấu hình doanh nghiệp.' },
    mutationFn: async () => {
      const payload = Object.fromEntries(
        Object.entries(form).map(([key, value]) => [
          key,
          key === 'name' ? value.trim() : value.trim() || null,
        ]),
      );

      return (await apiClient.patch<ApiSuccess<BusinessProfile>>('/business', payload)).data;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['business', 'profile'], updated);
    },
  });

  function setField(key: keyof FormValues, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function input(label: string, key: keyof FormValues, required = false, type = 'text') {
    return (
      <label className={styles.field}>
        <span>
          {label} {required ? <RequiredMark /> : null}
        </span>
        <input
          required={required}
          type={type}
          value={form[key]}
          onChange={(event) => setField(key, event.target.value)}
        />
      </label>
    );
  }

  function selectLogo(file?: File) {
    if (!file) {
      return;
    }

    if (!['image/jpeg', 'image/png', 'image/gif'].includes(file.type) || file.size > 5_000_000) {
      setLogoError('Chọn ảnh JPG, PNG hoặc GIF có dung lượng tối đa 5MB.');

      return;
    }

    setLogoError('');
    const reader = new FileReader();

    reader.onload = () => setField('logoDataUrl', String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <ProtectedAuthShell
      title="Cấu hình cửa hàng và hệ thống"
      description="Quản lý các thiết lập và tùy chỉnh hệ thống."
      hidePageHeading
    >
      <div className={styles.page}>
        <nav className={styles.breadcrumb} aria-label="Đường dẫn">
          <Link href="/">Trang chủ</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Cấu hình cửa hàng và hệ thống</span>
        </nav>
        <h1>Cấu hình cửa hàng và hệ thống</h1>
        <p className={styles.subtitle}>Quản lý các thiết lập và tùy chỉnh hệ thống.</p>
        <div className={styles.layout}>
          <nav aria-label="Các mục cấu hình" className={styles.menu}>
            <small>CỬA HÀNG</small>
            <Link
              aria-current={section === 'profile' ? 'page' : undefined}
              hidden={!user || !canAccessWorkspacePage(user, '/account/configuration')}
              className={styles.menuItem}
              href="/account/configuration"
            >
              <Store size={18} />
              Thông tin cửa hàng
            </Link>
            <Link
              aria-current={section === 'branches' ? 'page' : undefined}
              hidden={!user || !canAccessWorkspacePage(user, '/account/configuration/branches')}
              className={styles.menuItem}
              href="/account/configuration/branches"
            >
              <GitBranch size={18} />
              Quản lý chi nhánh
            </Link>
            <Link
              aria-current={section === 'warehouses' ? 'page' : undefined}
              hidden={!user || !canAccessWorkspacePage(user, '/account/configuration/warehouses')}
              className={styles.menuItem}
              href="/account/configuration/warehouses"
            >
              <Warehouse size={18} />
              Quản lý kho hàng
            </Link>
            <button className={styles.menuItem} type="button">
              <Bell size={18} />
              Thông báo
            </button>
            <small>GIAO DIỆN</small>
            <button className={styles.menuItem} type="button">
              <Palette size={18} />
              Chủ đề
            </button>
            <button className={styles.menuItem} type="button">
              <LayoutPanelTop size={18} />
              Bố cục
            </button>
          </nav>
          {section !== 'profile' ? <LocationSettings key={section} kind={section} /> : null}
          <section className={styles.card} hidden={section !== 'profile'}>
            <header>
              <h2>Thông tin cửa hàng</h2>
              <p>Quản lý thông tin định danh và liên hệ chính của cửa hàng.</p>
            </header>
            {business.isLoading ? (
              <p className={styles.message}>Đang tải thông tin cửa hàng...</p>
            ) : null}
            {business.isError ? (
              <p className={styles.error}>
                Không tải được thông tin cửa hàng: {business.error.message}
              </p>
            ) : null}
            <form
              onSubmit={(event) => {
                event.preventDefault();

                if (canSave) {
                  save.mutate();
                }
              }}
            >
              <div className={styles.formLayout}>
                <div className={styles.logoColumn}>
                  <span>Logo Cửa hàng</span>
                  <input
                    accept="image/jpeg,image/png,image/gif"
                    className={styles.fileInput}
                    ref={uploadRef}
                    type="file"
                    onChange={(event) => selectLogo(event.target.files?.[0])}
                  />
                  <button
                    aria-label="Tải ảnh lên"
                    className={styles.logoButton}
                    disabled={!canSave}
                    onClick={() => uploadRef.current?.click()}
                    type="button"
                  >
                    {form.logoDataUrl ? (
                      <img alt="Logo cửa hàng" src={form.logoDataUrl} />
                    ) : (
                      <>
                        <Store size={36} />
                        <span>
                          Chưa có
                          <br />
                          logo
                        </span>
                      </>
                    )}
                    <span className={styles.logoOverlay}>
                      <Upload size={18} />
                      Tải ảnh lên
                    </span>
                  </button>
                  <small>Khuyên dùng ảnh vuông, tối đa 5MB.</small>
                  {logoError ? <small className={styles.error}>{logoError}</small> : null}
                </div>
                <div className={styles.formMain}>
                  <div className={styles.fields}>
                    {input('Tên cửa hàng', 'name', true)}
                    {input('Số điện thoại liên hệ', 'contactPhone', true, 'tel')}
                    {input('Email', 'email', true, 'email')}
                    {input('Mã số thuế', 'taxCode')}
                    <div className={styles.wide}>{input('Địa chỉ chính', 'address')}</div>
                  </div>
                  <div className={styles.bank}>
                    <div className={styles.bankTitle}>
                      <strong>Cấu hình thanh toán ngân hàng (Để nhận thanh toán đơn hàng)</strong>
                      <span>◷ Chờ quản trị viên liên kết</span>
                    </div>
                    <p>
                      Sau khi lưu thông tin ngân hàng, quản trị viên sẽ thêm tài khoản vào SePay
                      (chủ tài khoản xác nhận với ngân hàng). Hệ thống tự nhận ra và gửi thông báo
                      cho bạn khi liên kết xong.
                    </p>
                    <div className={styles.fields}>
                      <label className={styles.field}>
                        <span>Tên ngân hàng</span>
                        <select
                          value={form.bankName}
                          onChange={(event) => setField('bankName', event.target.value)}
                        >
                          <option value="">Chọn ngân hàng</option>
                          {banks.map((bank) => (
                            <option key={bank} value={bank}>
                              {bank}
                            </option>
                          ))}
                        </select>
                      </label>
                      {input('Số tài khoản ngân hàng', 'bankAccountNumber')}
                      <div className={styles.wide}>
                        {input('Tên chủ tài khoản (Viết hoa không dấu)', 'bankAccountHolder')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className={styles.history}>
                <strong>◷ Lịch sử thay đổi tài khoản nhận tiền</strong>
                <p>Chưa có thay đổi nào.</p>
              </div>
              <footer>
                {save.isError ? <span className={styles.error}>{save.error.message}</span> : null}
                <button disabled={!canSave || save.isPending || business.isLoading} type="submit">
                  <Save size={16} />
                  {save.isPending ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      </div>
    </ProtectedAuthShell>
  );
}
