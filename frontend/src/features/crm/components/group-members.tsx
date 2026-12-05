'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { Select } from '@/components/ui/select';
import { useAuthStore } from '@/features/auth/auth.store';
import { crmApi } from '../crm.api';
import type { CustomerGroup } from '../crm.types';

export function GroupMembers({
  group,
  canManage,
  onClose,
}: {
  group: CustomerGroup;
  canManage: boolean;
  onClose: () => void;
}) {
  const userId = useAuthStore((state) => state.session?.user.id);
  const cache = useQueryClient();
  const root = ['crm', 'groupMembers', userId, group.id];
  const [page, setPage] = useState(1);
  const [candidateSearch, setCandidateSearch] = useState('');
  const [customerId, setCustomerId] = useState('');
  const members = useQuery({
    queryKey: [...root, page],
    queryFn: () => crmApi.groupMembers(group.id, { page, limit: 20 }),
  });
  const candidates = useQuery({
    queryKey: ['crm', 'groupCandidates', userId, candidateSearch.trim()],
    enabled: canManage && candidateSearch.trim().length >= 2,
    queryFn: () =>
      crmApi.customers({
        page: 1,
        limit: 20,
        keyword: candidateSearch.trim(),
        excludeWalkIn: 'true',
      }),
  });
  const change = useMutation({
    mutationFn: ({ id, assigned }: { id: string; assigned: boolean }) =>
      crmApi.setGroupMember(group.id, id, assigned),
    onSuccess: async (_, { assigned }) => {
      if (assigned) {
        setCustomerId('');
      } else if (page > 1 && members.data?.data.length === 1) {
        setPage(page - 1);
      }

      await cache.invalidateQueries({ queryKey: root });
    },
  });

  return (
    <Modal
      open
      title={`Thành viên nhóm ${group.name}`}
      onClose={onClose}
      closeDisabled={change.isPending}
    >
      <div className="grid gap-4 text-sm">
        {canManage && (
          <form
            className="grid gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              change.mutate({ id: customerId, assigned: true });
            }}
          >
            <label className="grid gap-1">
              Tìm khách theo tên hoặc mã
              <Input
                value={candidateSearch}
                maxLength={200}
                onChange={(event) => {
                  setCandidateSearch(event.target.value);
                  setCustomerId('');
                }}
              />
            </label>
            <label className="grid gap-1">
              Khách cần gán
              <Select
                required
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
              >
                <option value="">Chọn khách hàng</option>
                {candidateSearch.trim().length >= 2 &&
                  candidates.data?.data.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.code} · {customer.name}
                    </option>
                  ))}
              </Select>
            </label>
            {candidates.isFetching && <p role="status">Đang tìm khách…</p>}
            {candidates.isError && <p role="alert">{candidates.error.message}</p>}
            {candidateSearch.trim().length >= 2 && candidates.data?.data.length === 0 && (
              <p>Không tìm thấy khách phù hợp.</p>
            )}
            <Button
              className="!w-auto justify-self-start"
              type="submit"
              disabled={!customerId || change.isPending}
            >
              Gán vào nhóm
            </Button>
          </form>
        )}
        {change.isError && <p role="alert">{change.error.message}</p>}
        {members.isPending && <p role="status">Đang tải thành viên…</p>}
        {members.isError && <p role="alert">{members.error.message}</p>}
        {members.data && (
          <>
            {!members.data.meta.total && <p>Nhóm chưa có khách hàng.</p>}
            <ul className="divide-y divide-border">
              {members.data.data.map((customer) => (
                <li key={customer.id} className="flex items-center justify-between gap-3 py-2">
                  <span>
                    {customer.name} <span className="text-muted">({customer.code})</span>
                  </span>
                  {canManage && (
                    <button
                      type="button"
                      className="shrink-0 underline disabled:opacity-60"
                      aria-label={`Bỏ gán ${customer.name}`}
                      disabled={change.isPending}
                      onClick={() => change.mutate({ id: customer.id, assigned: false })}
                    >
                      Bỏ gán
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <PaginationFooter
              page={page}
              setPage={setPage}
              total={members.data.meta.total}
              totalPages={members.data.meta.totalPages}
              totalLabel="khách hàng"
            />
          </>
        )}
      </div>
    </Modal>
  );
}
