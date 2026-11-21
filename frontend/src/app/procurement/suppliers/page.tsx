'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { supplierSchema } from '@/features/procurement/suppliers.schema';
import {
  useCreateWorkspaceRecordMutation,
  useWorkspaceModuleQuery,
} from '@/features/workspace/workspace.queries';

export default function SuppliersPage() {
  const query = useWorkspaceModuleQuery('suppliers');
  const mutation = useCreateWorkspaceRecordMutation('suppliers');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [error, setError] = useState('');
  const submit = () => {
    const result = supplierSchema.safeParse(form);

    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ.');

      return;
    }

    mutation.mutate(
      {
        code: `NCC-${Date.now()}`,
        name: result.data.name,
        owner: result.data.phone,
        status: 'Đang hoạt động',
      },
      { onSuccess: () => setOpen(false) },
    );
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Nhà cung cấp">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Nhà cung cấp</h1>
            <p>Quản lý thông tin nhà cung cấp.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm nhà cung cấp
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm nhà cung cấp" placeholder="Tìm nhà cung cấp" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Tên nhà cung cấp</th>
                  <th>Số điện thoại</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {(query.data?.records ?? []).map((record) => (
                  <tr key={record.id}>
                    <td>{record.code}</td>
                    <td>{record.name}</td>
                    <td>{record.owner}</td>
                    <td>{record.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm nhà cung cấp">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="supplier-name">Tên nhà cung cấp</label>
            <input
              className="input"
              id="supplier-name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="supplier-phone">Số điện thoại</label>
            <input
              className="input"
              id="supplier-phone"
              value={form.phone}
              onChange={(event) => setForm({ ...form, phone: event.target.value })}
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
