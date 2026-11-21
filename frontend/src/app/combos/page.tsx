'use client';

import { Plus, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function CombosPage() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', sellingPrice: '' });
  const [keyword, setKeyword] = useState('');
  const client = useQueryClient();
  const combos = useQuery({
    queryKey: ['combos', keyword],
    queryFn: () => listResource('combos', { keyword, page: 1, limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('combos', {
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        sellingPrice: form.sellingPrice,
      }),
    onSuccess: async () => {
      setForm({ code: '', name: '', sellingPrice: '' });
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['combos'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Combo">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Combo</h1>
            <p>Quản lý các gói sản phẩm bán kèm.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm combo
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm combo"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm combo"
                value={keyword}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã combo</th>
                  <th>Tên combo</th>
                  <th>Số sản phẩm</th>
                  <th>Giá bán</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {combos.data?.data.map((combo) => (
                  <tr key={combo.id}>
                    <td>{String(combo.code ?? '')}</td>
                    <td>{String(combo.name ?? '')}</td>
                    <td>—</td>
                    <td>{Number(combo.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>{String(combo.status ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {combos.isError ? (
              <p className="error-block" role="alert">
                {combos.error.message}
              </p>
            ) : null}
            {combos.data?.data.length === 0 ? <p className="empty-state">Chưa có combo.</p> : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm combo">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="combo-code">Mã combo</label>
            <input
              className="input"
              id="combo-code"
              onChange={(event) => setForm({ ...form, code: event.target.value })}
              value={form.code}
            />
          </div>
          <div className="field">
            <label htmlFor="combo-name">Tên combo</label>
            <input
              className="input"
              id="combo-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="combo-price">Giá bán</label>
            <input
              className="input"
              id="combo-price"
              min="0"
              onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
              type="number"
              value={form.sellingPrice}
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
            disabled={!form.name.trim() || !form.sellingPrice || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Tiếp tục
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
