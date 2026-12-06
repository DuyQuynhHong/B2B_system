'use client';

import { RequiredMark } from '@/components/ui/required-mark';
import { MoneyInput } from '@/components/ui/money-input';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Vault } from 'lucide-react';
import { useState } from 'react';

import { CatalogListHeading } from '@/components/ui/catalog-list-heading';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { CashSettlementDetail } from '../cash-settlement-detail';
import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  createResource,
  getResource,
  listResource,
  postResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';

export default function CashDrawersTodayPage() {
  const workspace = useWorkspaceLocation();
  const workspaceBranchId = workspace?.kind === 'branches' ? workspace.id : '';
  const columns = useTableColumns({
    code: 'Mã két',
    branch: 'Chi nhánh',
    opening: 'Tiền đầu kỳ',
    expected: 'Tiền theo hệ thống',
    status: 'Trạng thái',
    actions: 'Kiểm đếm',
  });
  const permissions = useAuthStore((state) => state.session?.user.permissions);
  const canOpen =
    permissions?.includes('cash-settlements.write') && permissions.includes('branches.read');
  const canClose = permissions?.includes('cash-settlements.close');
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ branchId: workspaceBranchId, openingCash: '0' });
  const [actualCash, setActualCash] = useState<Record<string, string>>({});
  const [selectedSettlementId, setSelectedSettlementId] = useState<string>();
  const [keyword, setKeyword] = useState('');
  const [selectedBranchId, setBranchFilter] = useState('');
  const branchFilter = workspaceBranchId || selectedBranchId;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const branches = useQuery({
    queryKey: ['settlement-branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
    enabled: permissions?.includes('branches.read') ?? false,
  });
  const today = useQuery({
    queryKey: ['cash-settlements', 'today', workspaceBranchId],
    queryFn: () =>
      getResource<RetailRecord[]>(
        '/cash-settlements/today' +
          (workspaceBranchId ? `?${new URLSearchParams({ branchId: workspaceBranchId })}` : ''),
      ),
  });
  const create = useMutation({
    meta: { successMessage: 'Đã mở ca thu ngân.' },
    mutationFn: () =>
      createResource('cash-settlements', {
        branchId: workspaceBranchId || form.branchId,
        openingCash: form.openingCash,
      }),
    onSuccess: async () => {
      setOpen(false);
      setForm({ branchId: workspaceBranchId, openingCash: '0' });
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
  const selectedSettlement = today.data?.find((row) => row.id === selectedSettlementId);

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Két tiền hôm nay">
      <div className="catalog-list ikiot-inner-page staffs-page">
        <CatalogListHeading
          scoped
          title="Hôm nay"
          section="Két tiền"
          description="Đối chiếu tiền mặt của từng chi nhánh"
          actions={
            <button
              className="btn btn-primary"
              disabled={!canOpen}
              onClick={() => setOpen(true)}
              type="button"
            >
              <Plus className="size-4" aria-hidden="true" /> Mở két
            </button>
          }
        />
        <TableToolbar columns={columns} filtersClassName="catalog-list-filters">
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
            disabled={Boolean(workspaceBranchId)}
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
        </TableToolbar>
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
                  <th {...columns.cell('code')}>{columns.label('code')}</th>
                  <th {...columns.cell('branch')}>{columns.label('branch')}</th>
                  <th {...columns.cell('opening')}>{columns.label('opening')}</th>
                  <th {...columns.cell('expected')}>{columns.label('expected')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                  <th {...columns.cell('actions')}>{columns.label('actions')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((settlement) => (
                  <DetailTableRow
                    key={settlement.id}
                    onOpen={() => setSelectedSettlementId(settlement.id)}
                  >
                    <td {...columns.cell('code')}>
                      <Vault className="mr-2 inline size-4" />
                      {String(settlement.code ?? '')}
                    </td>
                    <td {...columns.cell('branch')}>
                      {String(
                        branches.data?.data.find((branch) => branch.id === settlement.branchId)
                          ?.name ?? '—',
                      )}
                    </td>
                    <td {...columns.cell('opening')}>
                      {Number(settlement.openingCash ?? 0).toLocaleString('vi-VN')} ₫
                    </td>
                    <td {...columns.cell('expected')}>
                      {Number(settlement.systemCash ?? 0).toLocaleString('vi-VN')} ₫
                    </td>
                    <td {...columns.cell('status')}>{String(settlement.status ?? '')}</td>
                    <td {...columns.cell('actions')}>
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
                            disabled={!canClose || !actualCash[settlement.id] || close.isPending}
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
                  </DetailTableRow>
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
      {selectedSettlement ? (
        <CashSettlementDetail
          settlement={selectedSettlement}
          locationName={branchNames.get(String(selectedSettlement.branchId ?? ''))}
          onClose={() => setSelectedSettlementId(undefined)}
        />
      ) : null}
      <Modal onClose={() => setOpen(false)} open={open} title="Mở két tiền">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="settlement-branch">
              Chi nhánh
              <RequiredMark />
            </label>
            <select
              className="input"
              disabled={Boolean(workspaceBranchId)}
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
            <label htmlFor="settlement-opening">
              Tiền đầu kỳ
              <RequiredMark />
            </label>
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
