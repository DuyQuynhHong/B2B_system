'use client';

import { MoneyInput } from '@/components/ui/money-input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Vault } from 'lucide-react';
import { useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { SearchFilter } from '@/components/ui/search-filter';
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
  const [keyword, setKeyword] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const branches = useQuery({
    queryKey: ['settlement-branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const today = useQuery({
    queryKey: ['cash-settlements', 'today'],
    queryFn: () => getResource<RetailRecord[]>('/cash-settlements/today'),
  });
  const create = useMutation({
    meta: { successMessage: 'Đã mở ca thu ngân.' },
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
    meta: { successMessage: 'Đã chốt ca thu ngân.' },
    mutationFn: (id: string) =>
      postResourceAction(`/cash-settlements/${encodeURIComponent(id)}/close`, {
        actualCash: actualCash[id],
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['cash-settlements'] });
    },
  });

  const branchNames = new Map(
    (branches.data?.data ?? []).map((branch) => [branch.id, String(branch.name ?? '')]),
  );
  const visible = (today.data ?? []).filter((settlement) => {
    const branchId = String(settlement.branchId ?? '');
    const text = `${String(settlement.code ?? '')} ${branchNames.get(branchId) ?? ''}`;

    return (
      (!branchFilter || branchFilter === branchId) &&
      text.toLocaleLowerCase('vi').includes(keyword.trim().toLocaleLowerCase('vi'))
    );
  });
  const totalPages = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const rows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Két tiền hôm nay">
      <div className="catalog-list ikiot-inner-page staffs-page">
        <CatalogListHeading
          title="Hôm nay"
          section="Két tiền"
          description="Đối chiếu tiền mặt của từng chi nhánh"
          actions={
            <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
              <Plus className="size-4" aria-hidden="true" /> Mở két
            </button>
          }
        />
        <div className="catalog-list-filters">
          <label className="ikiot-search catalog-list-search">
            <Search className="size-4" aria-hidden="true" />
            <input
              aria-label="Tìm mã két hoặc chi nhánh"
              placeholder="Tìm mã két, chi nhánh..."
              value={keyword}
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <SearchFilter
            ariaLabel="Chi nhánh"
            options={[
              { label: 'Tất cả chi nhánh', value: '' },
              ...Array.from(branchNames, ([value, label]) => ({ value, label })),
            ]}
            onChange={(value) => {
              setBranchFilter(value);
              setPage(1);
            }}
            value={branchFilter}
          />
        </div>
        <section className="catalog-list-table-wrap" aria-label="Danh sách két tiền">
          {today.isError || close.isError ? (
            <p className="error-block" role="alert">
              {today.error?.message ?? close.error?.message}
            </p>
          ) : null}
          <div>
            <table className="catalog-list-table data-table">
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
                {rows.map((settlement) => (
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
                          <MoneyInput
                            aria-label={`Tiền thực tế ${String(settlement.code ?? '')}`}
                            className="input"
                            onValueChange={(rawValue) =>
                              setActualCash({ ...actualCash, [settlement.id]: rawValue })
                            }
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
          {today.isPending ? (
            <p className="catalog-list-empty" role="status">
              Đang tải két tiền…
            </p>
          ) : null}
          {today.isSuccess && rows.length === 0 ? (
            <p className="catalog-list-empty" role="status">
              Không có két tiền phù hợp.
            </p>
          ) : null}
        </section>
        <PaginationFooter
          isLoading={today.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={currentPage}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={visible.length}
          totalLabel="két tiền"
          totalPages={totalPages}
        />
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
            <MoneyInput
              className="input"
              id="settlement-opening"
              onValueChange={(rawValue) => setForm({ ...form, openingCash: rawValue })}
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
