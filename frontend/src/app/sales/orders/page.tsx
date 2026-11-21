'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { orderSchema } from '@/features/sales/orders.schema';
import {
  useCreateWorkspaceRecordMutation,
  useWorkspaceModuleQuery,
} from '@/features/workspace/workspace.queries';

export default function SalesOrdersPage() {
  const query = useWorkspaceModuleQuery('sales-orders');
  const mutation = useCreateWorkspaceRecordMutation('sales-orders');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ customer: '', total: '' });
  const [error, setError] = useState('');
  const submit = () => {
    const result = orderSchema.safeParse(form);

    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ.');

      return;
    }

    mutation.mutate(
      {
        code: `DH-${Date.now()}`,
        name: result.data.customer,
        owner: result.data.total,
        status: 'Đang xử lý',
      },
      { onSuccess: () => setOpen(false) },
    );
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Đơn bán hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Đơn bán hàng</h1>
            <p>Quản lý đơn hàng và trạng thái xử lý.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo đơn hàng
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm đơn hàng" placeholder="Tìm mã đơn, khách hàng" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Tổng tiền</th>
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
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo đơn hàng">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="order-customer">Khách hàng</label>
            <input
              className="input"
              id="order-customer"
              value={form.customer}
              onChange={(event) => setForm({ ...form, customer: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="order-total">Tổng tiền</label>
            <input
              className="input"
              id="order-total"
              value={form.total}
              onChange={(event) => setForm({ ...form, total: event.target.value })}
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
