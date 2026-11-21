'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Vault } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

export default function CashDrawersTodayPage() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ branchId: '', openingCash: '0' });
  const [actualCash, setActualCash] = useState<Record<string, string>>({});
  const branches = useQuery({
    queryKey: ['settlement-branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const today = useQuery({
    queryKey: ['cash-settlements', 'today'],
    queryFn: () => getResource<RetailRecord[]>('/cash-settlements/today'),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('cash-settlements', {
        branchId: form.branchId,
        openingCash: form.openingCash,
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ branchId: '', openingCash: '0' });
      await client.invalidateQueries({ queryKey: ['cash-settlements'] });
    },
  });
  const close = useMutation({
    mutationFn: (id: string) =>
      postResourceAction(`/cash-settlements/${encodeURIComponent(id)}/close`, {
        actualCash: actualCash[id],
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['cash-settlements'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Két tiền hôm nay">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Két tiền</p>
            <h1>Hôm nay</h1>
            <p>Đối chiếu tiền mặt của từng chi nhánh.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Mở két
          </button>
        </div>
        <section className="card module-card">
          {today.isError || close.isError ? (
            <p className="error-block" role="alert">
              {today.error?.message ?? close.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã két</th>
                  <th>Chi nhánh</th>
                  <th>Tiền đầu kỳ</th>
                  <th>Tiền theo hệ thống</th>
                  <th>Trạng thái</th>
                  <th>Kiểm đếm</th>
                </tr>
              </thead>
              <tbody>
                {today.data?.map((settlement) => (
                  <tr key={settlement.id}>
                    <td>
                      <Vault className="mr-2 inline size-4" />
                      {String(settlement.code ?? '')}
                    </td>
                    <td>
                      {String(
                        branches.data?.data.find((branch) => branch.id === settlement.branchId)
                          ?.name ?? '—',
                      )}
                    </td>
                    <td>{Number(settlement.openingCash ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>{Number(settlement.systemCash ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>{String(settlement.status ?? '')}</td>
                    <td>
                      {settlement.status === 'OPEN' ? (
                        <div className="record-actions">
                          <input
                            aria-label={`Tiền thực tế ${String(settlement.code ?? '')}`}
                            className="input"
                            min="0"
                            onChange={(event) =>
                              setActualCash({ ...actualCash, [settlement.id]: event.target.value })
                            }
                            type="number"
                            value={actualCash[settlement.id] ?? ''}
                          />
                          <button
                            className="btn"
                            disabled={!actualCash[settlement.id] || close.isPending}
                            onClick={() => close.mutate(settlement.id)}
                            type="button"
                          >
                            Chốt két
                          </button>
                        </div>
                      ) : (
                        Number(settlement.actualCash ?? 0).toLocaleString('vi-VN') + ' ₫'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {today.data?.length === 0 ? (
            <p className="empty-state">Chưa có két tiền hôm nay.</p>
          ) : null}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Mở két tiền">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="settlement-branch">Chi nhánh</label>
            <select
              className="input"
              id="settlement-branch"
              onChange={(event) => setForm({ ...form, branchId: event.target.value })}
              value={form.branchId}
            >
              <option value="">Chọn chi nhánh</option>
              {branches.data?.data.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {String(branch.name ?? '')}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="settlement-opening">Tiền đầu kỳ</label>
            <input
              className="input"
              id="settlement-opening"
              min="0"
              onChange={(event) => setForm({ ...form, openingCash: event.target.value })}
              type="number"
              value={form.openingCash}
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
            disabled={!form.branchId || Number(form.openingCash) < 0 || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Mở két
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
