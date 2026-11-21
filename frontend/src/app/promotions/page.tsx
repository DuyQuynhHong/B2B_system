'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Ticket } from 'lucide-react';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource, postResourceAction } from '@/features/workspace/retail.api';

export default function PromotionsPage() {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [form, setForm] = useState({
    code: '',
    name: '',
    discountType: 'PERCENTAGE',
    discountValue: '',
    minOrderAmount: '',
    startAt: '',
    endAt: '',
  });
  const promotions = useQuery({
    queryKey: ['promotions', keyword],
    queryFn: () => listResource('promotions', { keyword, limit: 100 }),
  });
  const create = useMutation({
    mutationFn: () =>
      createResource('promotions', {
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        discountType: form.discountType,
        discountValue: form.discountValue,
        minOrderAmount: form.minOrderAmount || undefined,
        startAt: new Date(form.startAt).toISOString(),
        endAt: new Date(form.endAt).toISOString(),
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({
        code: '',
        name: '',
        discountType: 'PERCENTAGE',
        discountValue: '',
        minOrderAmount: '',
        startAt: '',
        endAt: '',
      });
      await client.invalidateQueries({ queryKey: ['promotions'] });
    },
  });
  const action = useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) =>
      postResourceAction(`/promotions/${encodeURIComponent(id)}/${name}`),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['promotions'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Khuyến mãi">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">CRM</p>
            <h1>Khuyến mãi</h1>
            <p>Quản lý chương trình giảm giá độc lập.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm khuyến mãi
          </button>
        </div>
        <section className="card module-card">
          <div className="module-list-header">
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm khuyến mãi"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã hoặc tên"
                value={keyword}
              />
            </label>
          </div>
          {promotions.isError || action.isError ? (
            <p className="error-block" role="alert">
              {promotions.error?.message ?? action.error?.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Chương trình</th>
                  <th>Giảm giá</th>
                  <th>Hiệu lực</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {promotions.data?.data.map((promotion) => (
                  <tr key={promotion.id}>
                    <td>
                      <Ticket className="mr-2 inline size-4" />
                      {String(promotion.code ?? '')}
                    </td>
                    <td>{String(promotion.name ?? '')}</td>
                    <td>
                      {String(promotion.discountValue ?? '')}
                      {promotion.discountType === 'PERCENTAGE' ? '%' : ' ₫'}
                    </td>
                    <td>
                      {String(promotion.startAt ?? '').slice(0, 10)} –{' '}
                      {String(promotion.endAt ?? '').slice(0, 10)}
                    </td>
                    <td>{String(promotion.status ?? '')}</td>
                    <td>
                      <button
                        className="btn"
                        disabled={action.isPending}
                        onClick={() =>
                          action.mutate({
                            id: promotion.id,
                            name: promotion.status === 'ACTIVE' ? 'deactivate' : 'activate',
                          })
                        }
                        type="button"
                      >
                        {promotion.status === 'ACTIVE' ? 'Tắt' : 'Kích hoạt'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {promotions.data?.data.length === 0 ? (
            <p className="empty-state">Chưa có chương trình khuyến mãi.</p>
          ) : null}
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm khuyến mãi">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="promotion-code">Mã</label>
            <input
              className="input"
              id="promotion-code"
              onChange={(event) => setForm({ ...form, code: event.target.value })}
              value={form.code}
            />
          </div>
          <div className="field">
            <label htmlFor="promotion-name">Tên chương trình</label>
            <input
              className="input"
              id="promotion-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="promotion-type">Loại giảm giá</label>
            <select
              className="input"
              id="promotion-type"
              onChange={(event) => setForm({ ...form, discountType: event.target.value })}
              value={form.discountType}
            >
              <option value="PERCENTAGE">Phần trăm</option>
              <option value="FIXED_AMOUNT">Số tiền</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="promotion-value">Giá trị giảm</label>
            <input
              className="input"
              id="promotion-value"
              min="0.01"
              onChange={(event) => setForm({ ...form, discountValue: event.target.value })}
              type="number"
              value={form.discountValue}
            />
          </div>
          <div className="field">
            <label htmlFor="promotion-minimum">Đơn tối thiểu</label>
            <input
              className="input"
              id="promotion-minimum"
              min="0"
              onChange={(event) => setForm({ ...form, minOrderAmount: event.target.value })}
              type="number"
              value={form.minOrderAmount}
            />
          </div>
          <div className="field">
            <label htmlFor="promotion-start">Bắt đầu</label>
            <input
              className="input"
              id="promotion-start"
              onChange={(event) => setForm({ ...form, startAt: event.target.value })}
              type="datetime-local"
              value={form.startAt}
            />
          </div>
          <div className="field">
            <label htmlFor="promotion-end">Kết thúc</label>
            <input
              className="input"
              id="promotion-end"
              onChange={(event) => setForm({ ...form, endAt: event.target.value })}
              type="datetime-local"
              value={form.endAt}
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
            disabled={
              !form.name.trim() ||
              Number(form.discountValue) <= 0 ||
              !form.startAt ||
              !form.endAt ||
              form.endAt <= form.startAt ||
              create.isPending
            }
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu khuyến mãi
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
