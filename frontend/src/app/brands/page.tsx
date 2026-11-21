'use client';

import { Plus, Search, Tags } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function BrandsPage() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [keyword, setKeyword] = useState('');
  const client = useQueryClient();
  const brands = useQuery({
    queryKey: ['brands', keyword],
    queryFn: () => listResource('brands', { keyword, page: 1, limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () => createResource('brands', { name: name.trim() }),
    onSuccess: async () => {
      setName('');
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['brands'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Thương hiệu">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Thương hiệu</h1>
            <p>Quản lý thương hiệu của hàng hóa.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm thương hiệu
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm thương hiệu"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm thương hiệu"
                value={keyword}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên thương hiệu</th>
                  <th>Số hàng hóa</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {brands.data?.data.map((brand) => (
                  <tr key={brand.id}>
                    <td>{String(brand.name ?? '')}</td>
                    <td>—</td>
                    <td>{String(brand.status ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {brands.isError ? (
              <p className="error-block" role="alert">
                {brands.error.message}
              </p>
            ) : null}
            {brands.data?.data.length === 0 ? (
              <p className="empty-state">
                <Tags className="mx-auto mb-2 size-8" />
                Chưa có thương hiệu.
              </p>
            ) : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm thương hiệu">
        <div className="field">
          <label htmlFor="brand-name">Tên thương hiệu</label>
          <input
            className="input"
            id="brand-name"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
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
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu thương hiệu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
