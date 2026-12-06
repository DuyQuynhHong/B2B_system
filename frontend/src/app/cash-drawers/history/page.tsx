'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { useQuery } from '@tanstack/react-query';
import { Search, Vault } from 'lucide-react';
import { useState } from 'react';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { PaginationFooter } from '@/components/ui/pagination-footer';

import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';
import { CashSettlementDetail } from '../cash-settlement-detail';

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
  const [pageSize, setPageSize] = useState(20);
  const [selectedSettlement, setSelectedSettlement] = useState<RetailRecord>();
  const [keyword, setKeyword] = useState('');
  const [selectedBranchId, setBranchId] = useState('');
  const branchId = workspace?.id ?? selectedBranchId;
  const settlements = useQuery({
    queryKey: ['cash-settlements', 'history', page, pageSize, branchId, keyword],
    queryFn: () =>
      listResource('cash-settlements', {
        page,
        limit: pageSize,
        branchId,
        keyword: keyword.trim(),
      }),
  });
  const branches = useQuery({
    queryKey: ['settlement-branches'],
    queryFn: () => listResource('branches', { limit: 100 }),
  });
  const records = settlements.data?.data ?? [];

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Lịch sử két tiền">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Két tiền</p>
            <h1>
              <WorkspacePageTitle title="Lịch sử" />
            </h1>
            <p>Các kỳ kiểm đếm và chênh lệch tiền mặt.</p>
          </div>
        </div>
        <section className="card module-card">
          <TableToolbar className="module-list-header" columns={columns}>
            <label className="module-search">
              <Search className="size-4" />
              <input
                aria-label="Tìm mã két"
                onChange={(event) => {
                  setKeyword(event.target.value);
                  setPage(1);
                }}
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
                  <DetailTableRow
                    key={settlement.id}
                    onOpen={() => setSelectedSettlement(settlement)}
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
                  </DetailTableRow>
                ))}
              </tbody>
            </table>
          </div>
          {records.length === 0 ? <p className="empty-state">Chưa có kỳ kiểm đếm.</p> : null}
        </section>
        <PaginationFooter
          isLoading={settlements.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={settlements.data?.meta.total ?? 0}
          totalLabel="kỳ"
          totalPages={settlements.data?.meta.totalPages ?? 1}
        />
      </div>
      {selectedSettlement ? (
        <CashSettlementDetail
          settlement={selectedSettlement}
          locationName={String(
            branches.data?.data.find((branch) => branch.id === selectedSettlement.branchId)?.name ??
              '',
          )}
          onClose={() => setSelectedSettlement(undefined)}
        />
      ) : null}
    </ProtectedAuthShell>
  );
}
