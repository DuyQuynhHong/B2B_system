'use client';

import { Plus, Search } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { requestSchema } from '@/features/sales/requests.schema';
import {
  useCreateWorkspaceRecordMutation,
  useWorkspaceModuleQuery,
} from '@/features/workspace/workspace.queries';

export default function SalesRequestsPage() {
  const query = useWorkspaceModuleQuery('sales-requests');
  const mutation = useCreateWorkspaceRecordMutation('sales-requests');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ requester: '', detail: '' });
  const [error, setError] = useState('');
  const submit = () => {
    const result = requestSchema.safeParse(form);

    if (!result.success) {
      setError(result.error.issues[0]?.message ?? 'Thông tin chưa hợp lệ.');

      return;
    }

    mutation.mutate(
      {
        code: `YCBH-${Date.now()}`,
        name: result.data.requester,
        owner: result.data.detail,
        status: 'Đang xử lý',
      },
      { onSuccess: () => setOpen(false) },
    );
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Yêu cầu bán hàng">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Đơn hàng</p>
            <h1>Yêu cầu bán hàng</h1>
            <p>Tiếp nhận và xử lý yêu cầu.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Tạo yêu cầu
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <div className="module-search">
              <Search className="size-4" />
              <input aria-label="Tìm yêu cầu" placeholder="Tìm mã yêu cầu" />
            </div>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã yêu cầu</th>
                  <th>Người yêu cầu</th>
                  <th>Nội dung</th>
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
      <Modal onClose={() => setOpen(false)} open={open} title="Tạo yêu cầu">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="request-requester">Người yêu cầu</label>
            <input
              className="input"
              id="request-requester"
              value={form.requester}
              onChange={(event) => setForm({ ...form, requester: event.target.value })}
            />
          </div>
          <div className="field">
            <label htmlFor="request-detail">Nội dung</label>
            <input
              className="input"
              id="request-detail"
              value={form.detail}
              onChange={(event) => setForm({ ...form, detail: event.target.value })}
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
