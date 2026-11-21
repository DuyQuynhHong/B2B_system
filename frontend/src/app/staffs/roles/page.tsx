'use client';

import { Plus, ShieldCheck } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { createResource, listResource } from '@/features/workspace/retail.api';

export default function StaffRolesPage() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const client = useQueryClient();
  const roles = useQuery({ queryKey: ['roles'], queryFn: () => listResource('roles') });
  const create = useMutation({
    mutationFn: () => createResource('roles', { name: name.trim() }),
    onSuccess: async () => {
      setName('');
      setOpen(false);
      await client.invalidateQueries({ queryKey: ['roles'] });
    },
  });

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Phân quyền">
      <div className="page">
        <div className="page-title-row">
          <div>
            <p className="module-eyebrow">Nhân viên</p>
            <h1>Phân quyền</h1>
            <p>Thiết lập vai trò và quyền truy cập hệ thống.</p>
          </div>
          <button className="btn btn-primary" onClick={() => setOpen(true)} type="button">
            <Plus className="size-4" />
            Thêm vai trò
          </button>
        </div>
        <section className="card module-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vai trò</th>
                  <th>Số nhân viên</th>
                  <th>Quyền truy cập</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {roles.data?.data.map((role) => (
                  <tr key={role.id}>
                    <td>{String(role.name ?? '')}</td>
                    <td>—</td>
                    <td>{String(role.code ?? '—')}</td>
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
            {roles.isError ? (
              <p className="error-block" role="alert">
                {roles.error.message}
              </p>
            ) : null}
            {roles.data?.data.length === 0 ? (
              <p className="empty-state">
                <ShieldCheck className="mx-auto mb-2 size-8" />
                Chưa có vai trò.
              </p>
            ) : null}
          </div>
        </section>
      </div>
      <Modal onClose={() => setOpen(false)} open={open} title="Thêm vai trò">
        <div className="field">
          <label htmlFor="role-name">Tên vai trò</label>
          <input
            className="input"
            id="role-name"
            onChange={(event) => setName(event.target.value)}
            value={name}
          />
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
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate()}
            type="button"
          >
            Lưu vai trò
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}
