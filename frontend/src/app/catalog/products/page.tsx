'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { productSchema } from '@/features/catalog/products.schema';
import {
  useCreateWorkspaceRecordMutation,
  useWorkspaceModuleQuery,
} from '@/features/workspace/workspace.queries';

export default function ProductsPage() {
  const query = useWorkspaceModuleQuery('products');
  const mutation = useCreateWorkspaceRecordMutation('products');
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [form, setForm] = useState({ code: '', name: '', owner: '' });
  const [error, setError] = useState('');
  const records = (query.data?.records ?? []).filter((record) =>
    `${record.code} ${record.name}`.toLowerCase().includes(keyword.toLowerCase()),
  );
  const submit = () => {
    const result = productSchema.safeParse(form);

    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ.');

      return;
    }

    mutation.mutate(
      { ...result.data, status: 'Đang hoạt động' },
      { onSuccess: () => setOpen(false) },
    );
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Danh sách sản phẩm">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Hàng hóa</p>
            <h1>Danh sách sản phẩm</h1>
            <p>Quản lý sản phẩm và dịch vụ.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm sản phẩm
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm sản phẩm"
                placeholder="Tìm sản phẩm"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã sản phẩm</th>
                  <th>Tên sản phẩm</th>
                  <th>Đơn vị tính</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.id}>
                    <td>{record.code}</td>
                    <td>{record.name}</td>
                    <td>{record.owner}</td>
                    <td>{record.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {records.length === 0 ? <p className="empty-state">Chưa có sản phẩm.</p> : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm sản phẩm">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="product-code">Mã sản phẩm</label>
            <input
              className="input"
              id="product-code"
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="product-name">Tên sản phẩm</label>
            <input
              className="input"
              id="product-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="product-unit">Đơn vị tính</label>
            <input
              className="input"
              id="product-unit"
              value={form.owner}
              onChange={(event) => setForm({ ...form, owner: event.target.value })}
            />
          </div>
        </div>
        {error ? <p className="field-error">{error}</p> : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={mutation.isPending}
            onClick={submit}
            type="button"
          >
            Lưu
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
