'use client';

import { FolderTree, Plus, Search } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function CategoriesPage() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [keyword, setKeyword] = useState('');
  const client = useQueryClient();
  const categories = useQuery({
    queryKey: ['categories', keyword],
    queryFn: () => listResource('categories', { keyword, page: 1, limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () => createResource('categories', { name: name.trim() }),
    onSuccess: async () => {
      setName('');
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['categories'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Danh mục">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Danh mục</h1>
            <p>Phân loại hàng hóa theo nhóm.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm danh mục
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm danh mục"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm danh mục"
                value={keyword}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tên danh mục</th>
                  <th>Danh mục cha</th>
                  <th>Số hàng hóa</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {categories.data?.data.map((category) => (
                  <tr key={category.id}>
                    <td>{String(category.name ?? '')}</td>
                    <td>—</td>
                    <td>—</td>
                    <td>{String(category.status ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {categories.isError ? (
              <p className="error-block" role="alert">
                {categories.error.message}
              </p>
            ) : null}
            {categories.data?.data.length === 0 ? (
              <p className="empty-state">
                <FolderTree className="mx-auto mb-2 size-8" />
                Chưa có danh mục.
              </p>
            ) : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm danh mục">
        <div className="field">
          <label htmlFor="category-name">Tên danh mục</label>
          <input
            className="input"
            id="category-name"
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
            Lưu danh mục
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
