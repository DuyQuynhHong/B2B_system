'use client';

import { Download, Plus, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function ExchangeSuppliersPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [form, setForm] = useState({ code: '', name: '', phone: '' });
  const suppliers = useQuery({
    queryKey: ['suppliers', user?.businessId, keyword],
    queryFn: () => listResource('suppliers', { page: 1, limit: 100, keyword }),
    enabled: Boolean(user?.permissions.includes('suppliers.read')),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('suppliers', {
        code: form.code || undefined,
        name: form.name,
        phone: form.phone || undefined,
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ code: '', name: '', phone: '' });
      await client.invalidateQueries({ queryKey: ['suppliers'] });
      await client.invalidateQueries({ queryKey: ['lookup', 'suppliers'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhà cung cấp">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Nhà cung cấp</h1>
            <p>Quản lý danh sách nhà cung cấp và công nợ.</p>
          </div>
          <div className="record-actions">
            <button className="btn" type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" />
              Thêm nhà cung cấp
            </button>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm nhà cung cấp"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm tên, mã nhà cung cấp"
                value={keyword}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã nhà cung cấp</th>
                  <th>Tên nhà cung cấp</th>
                  <th>Số điện thoại</th>
                  <th>Công nợ</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {suppliers.data?.data.map((supplier) => (
                  <tr key={supplier.id}>
                    <td>{String(supplier.code ?? '—')}</td>
                    <td>{String(supplier.name ?? '—')}</td>
                    <td>{String(supplier.phone ?? '—')}</td>
                    <td>—</td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
            {suppliers.isError ? (
              <p className="error-block" role="alert">
                {suppliers.error.message}
              </p>
            ) : null}
            {suppliers.data?.data.length === 0 ? (
              <p className="empty-state">Chưa có nhà cung cấp.</p>
            ) : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm nhà cung cấp">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="exchange-supplier-code">Mã nhà cung cấp</label>
            <input
              className="input"
              id="exchange-supplier-code"
              onChange={(event) => setForm({ ...form, code: event.target.value })}
              value={form.code}
            />
          </div>
          <div className="field">
            <label htmlFor="exchange-supplier-name">Tên nhà cung cấp</label>
            <input
              className="input"
              id="exchange-supplier-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="exchange-supplier-phone">Số điện thoại</label>
            <input
              className="input"
              id="exchange-supplier-phone"
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
              value={form.phone}
            />
          </div>
        </div>
        {create.isError ? (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        ) : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!form.name.trim() || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
