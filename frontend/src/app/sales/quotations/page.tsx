'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { quotationSchema } from '@/features/sales/quotations.schema';
import {
  useCreateWorkspaceRecordMutation,
  useWorkspaceModuleQuery,
} from '@/features/workspace/workspace.queries';

export default function QuotationsPage() {
  const query = useWorkspaceModuleQuery('quotations');
  const mutation = useCreateWorkspaceRecordMutation('quotations');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ customer: '', validity: '' });
  const [error, setError] = useState('');
  const submit = () => {
    const result = quotationSchema.safeParse(form);

    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ.');

      return;
    }

    mutation.mutate(
      {
        code: `BG-${Date.now()}`,
        name: result.data.customer,
        owner: result.data.validity,
        status: 'Đang hoạt động',
      },
      { onSuccess: () => setOpen(false) },
    );
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Báo giá">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Báo giá</h1>
            <p>Tạo và theo dõi báo giá.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo báo giá
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm báo giá" placeholder="Tìm mã báo giá hoặc khách hàng" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã báo giá</th>
                  <th>Khách hàng</th>
                  <th>Hiệu lực đến</th>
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
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo báo giá">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="quotation-customer">Khách hàng</label>
            <input
              className="input"
              id="quotation-customer"
              value={form.customer}
              onChange={(event) => setForm({ ...form, customer: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="quotation-validity">Hiệu lực đến</label>
            <input
              className="input"
              id="quotation-validity"
              value={form.validity}
              onChange={(event) => setForm({ ...form, validity: event.target.value })}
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
