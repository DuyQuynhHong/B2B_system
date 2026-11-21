'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { purchaseSchema } from '@/features/procurement/purchase-orders.schema';
import {
  useCreateWorkspaceRecordMutation,
  useWorkspaceModuleQuery,
} from '@/features/workspace/workspace.queries';

export default function PurchaseOrdersPage() {
  const query = useWorkspaceModuleQuery('purchase-orders');
  const mutation = useCreateWorkspaceRecordMutation('purchase-orders');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ supplier: '', note: '' });
  const [error, setError] = useState('');
  const submit = () => {
    const result = purchaseSchema.safeParse(form);

    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ.');

      return;
    }

    mutation.mutate(
      {
        code: `PN-${Date.now()}`,
        name: result.data.supplier,
        owner: result.data.note,
        status: 'Đang xử lý',
      },
      { onSuccess: () => setOpen(false) },
    );
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Danh sách đơn nhập">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Giao dịch</p>
            <h1>Danh sách đơn nhập</h1>
            <p>Theo dõi đơn nhập hàng.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo đơn nhập
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm đơn nhập" placeholder="Tìm mã đơn nhập" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Nhà cung cấp</th>
                  <th>Ghi chú</th>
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
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo đơn nhập">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="purchase-supplier">Nhà cung cấp</label>
            <input
              className="input"
              id="purchase-supplier"
              value={form.supplier}
              onChange={(event) => setForm({ ...form, supplier: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="purchase-note">Ghi chú</label>
            <input
              className="input"
              id="purchase-note"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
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
