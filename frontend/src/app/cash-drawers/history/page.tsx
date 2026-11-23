'use client';

import { useQuery } from '@tanstack/react-query';
import { Search, Vault } from 'lucide-react';
import { useState } from 'react';

import { SearchFilter } from '@/components/ui/search-filter';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { listResource } from '@/features/workspace/retail.api';

export default function CashDrawersHistoryPage() {
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [branchId, setBranchId] = useState('');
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
          <div className="module-list-header">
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
          </div>
          {settlements.isError ? (
            <p className="error-block" role="alert">
              {settlements.error.message}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Mã két</th>
                  <th>Chi nhánh</th>
                  <th>Ngày</th>
                  <th>Tiền theo hệ thống</th>
                  <th>Tiền thực tế</th>
                  <th>Chênh lệch</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {records.map((settlement) => (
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
                    <td>{String(settlement.settlementDate ?? '').slice(0, 10)}</td>
                    <td>{Number(settlement.systemCash ?? 0).toLocaleString('vi-VN')} ₫</td>
                    <td>
                      {settlement.actualCash === null
                        ? '—'
                        : `${Number(settlement.actualCash ?? 0).toLocaleString('vi-VN')} ₫`}
                    </td>
                    <td>
                      {settlement.difference === null
                        ? '—'
                        : `${Number(settlement.difference ?? 0).toLocaleString('vi-VN')} ₫`}
                    </td>
                    <td>{String(settlement.status ?? '')}</td>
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
