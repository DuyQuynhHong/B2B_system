'use client';

import { Download, FileUp, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function ProductsPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const [keyword, setKeyword] = useState('');
  const [form, setForm] = useState({ code: '', name: '', unit: '', sellingPrice: '' });
  const [open, setOpen] = useState(false);
  const products = useQuery({
    queryKey: ['products', user?.businessId, keyword],
    queryFn: () => listResource('products', { page: 1, limit: 100, keyword }),
    enabled: Boolean(user?.permissions.includes('products.read')),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('products', {
        code: form.code || undefined,
        name: form.name,
        unit: form.unit,
        sellingPrice: form.sellingPrice || undefined,
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ code: '', name: '', unit: '', sellingPrice: '' });
      await client.invalidateQueries({ queryKey: ['products'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Hàng hóa">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Hàng hóa</h1>
            <p>Quản lý danh sách sản phẩm, giá bán và tồn kho.</p>
          </div>
          <div className="record-actions">
            <button className="btn" type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn" type="button">
              <FileUp className="size-4" />
              Nhập file
            </button>
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" />
              Thêm hàng hóa
            </button>
          </div>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm hàng hóa"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm tên, mã hàng hóa"
                value={keyword}
              />
            </div>
            <button className="btn" type="button">
              <SlidersHorizontal className="size-4" />
              Bộ lọc
            </button>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã hàng hóa</th>
                  <th>Tên hàng hóa</th>
                  <th>Nhóm hàng</th>
                  <th>Giá bán</th>
                  <th>Tồn kho</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {products.data?.data.map((product) => (
                  <tr key={product.id}>
                    <td>{String(product.code ?? '—')}</td>
                    <td>{String(product.name ?? '—')}</td>
                    <td>—</td>
                    <td>{Number(product.sellingPrice ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>—</td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
            {products.isError ? (
              <p className="error-block" role="alert">
                {products.error.message}
              </p>
            ) : null}
            {products.data?.data.length === 0 ? (
              <p className="empty-state">Chưa có hàng hóa.</p>
            ) : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm hàng hóa">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="item-code">Mã hàng hóa</label>
            <input
              className="input"
              id="item-code"
              onChange={(event) => setForm({ ...form, code: event.target.value })}
              value={form.code}
            />
          </div>
          <div className="field">
            <label htmlFor="item-name">Tên hàng hóa</label>
            <input
              className="input"
              id="item-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="item-price">Giá bán</label>
            <input
              className="input"
              id="item-price"
              onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })}
              type="number"
              value={form.sellingPrice}
            />
          </div>
          <div className="field">
            <label htmlFor="item-category">Đơn vị</label>
            <input
              className="input"
              id="item-category"
              onChange={(event) => setForm({ ...form, unit: event.target.value })}
              placeholder="Ví dụ: cái"
              value={form.unit}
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
            disabled={!form.name.trim() || !form.unit.trim() || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu hàng hóa
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
