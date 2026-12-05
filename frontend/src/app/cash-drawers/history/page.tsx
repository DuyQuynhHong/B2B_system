'use client';

import { useQuery } from '@tanstack/react-query';
import { Search, Vault } from 'lucide-react';
import { useState } from 'react';

import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource } from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

export default function CashDrawersHistoryPage() {
  const workspace = useWorkspaceLocation();
  const columns = useTableColumns({
    code: 'Mã két',
    branch: 'Chi nhánh',
    date: 'Ngày',
    expected: 'Tiền theo hệ thống',
    actual: 'Tiền thực tế',
    difference: 'Chênh lệch',
    status: 'Trạng thái',
  });
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [selectedBranchId, setBranchId] = useState('');
  const branchId = workspace?.id ?? selectedBranchId;
  const settlements = useQuery({
    queryKey: ['cash-settlements', 'history', page, branchId],
    queryFn: () => listResource('cash-settlements', { page, limit: 20, branchId }),
  });
  const branches = useQuery({
    queryKey: ['settlement-branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const records = (settlements.data?.data ?? []).filter((settlement) =>
    String(settlement.code ?? '')
      .toLowerCase()
      .includes(keyword.toLowerCase()),
  );

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Lịch sử két tiền">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Két tiền</p>
            <h1>Lịch sử</h1>
            <p>Các kỳ kiểm đếm và chênh lệch tiền mặt.</p>
          </div>
        </div>
        <section className="card module-card">
          <TableToolbar className="module-list-header" columns={columns}>
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm mã két"
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Tìm mã két"
                value={keyword}
              />
            </label>
            <SearchFilter
              ariaLabel="Lọc chi nhánh"
              disabled={Boolean(workspace)}
              onChange={(value) => {
                setBranchId(value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'Tất cả chi nhánh' },
                ...(branches.data?.data.map((branch) => ({
                  value: branch.id,
                  label: String(branch.name ?? ''),
                })) ?? []),
              ]}
              value={branchId}
            />
          </TableToolbar>
          {settlements.isError ? (
            <p className="error-block" role="alert">
              {settlements.error.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th {...columns.cell('code')}>{columns.label('code')}</th>
                  <th {...columns.cell('branch')}>{columns.label('branch')}</th>
                  <th {...columns.cell('date')}>{columns.label('date')}</th>
                  <th {...columns.cell('expected')}>{columns.label('expected')}</th>
                  <th {...columns.cell('actual')}>{columns.label('actual')}</th>
                  <th {...columns.cell('difference')}>{columns.label('difference')}</th>
                  <th {...columns.cell('status')}>{columns.label('status')}</th>
                </tr>
              </thead>
              <tbody>
                {records.map((settlement) => (
                  <tr key={settlement.id}>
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
                    <td {...columns.cell('date')}>
                      {String(settlement.settlementDate ?? '').slice(0, 10)}
                    </td>
                    <td {...columns.cell('expected')}>
                      {Number(settlement.systemCash ?? 0).toLocaleString('vi-VN')} ₫
                    </td>
                    <td {...columns.cell('actual')}>
                      {settlement.actualCash === null
                        ? '—'
                        : `${Number(settlement.actualCash ?? 0).toLocaleString('vi-VN')} ₫`}
                    </td>
                    <td {...columns.cell('difference')}>
                      {settlement.difference === null
                        ? '—'
                        : `${Number(settlement.difference ?? 0).toLocaleString('vi-VN')} ₫`}
                    </td>
                    <td {...columns.cell('status')}>{String(settlement.status ?? '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {records.length === 0 ? <p className="empty-state">Chưa có kỳ kiểm đếm.</p> : null}
          <div className="modal-footer">
            <span>{settlements.data?.meta.total ?? 0} kỳ</span>
            <button
              className="btn"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              type="button"
            >
              Trước
            </button>
            <button
              className="btn"
              disabled={page >= (settlements.data?.meta.totalPages ?? 1)}
              onClick={() => setPage(page + 1)}
              type="button"
            >
              Tiếp
            </button>
          </div>
        </section>
      </div>
    </ProtectedAuthShell>
  );
}
