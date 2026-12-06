'use client';

import { AlertCircle, ArrowLeft, LoaderCircle, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes } from '@/lib/routes';

import { formatCustomerStatus, formatDate } from '../crm.mapper';
import { useCustomerQuery, useCustomerStatusMutation } from '../crm.queries';
import { WALK_IN_CUSTOMER_CODE, type Customer } from '../crm.types';
import { CustomerInlineDetail } from './customer-inline-detail';
import { CustomerForm } from './customer-form';
import { MutationError } from './mutation-error';

export function CustomerDetailScreen({ customerId }: { customerId: string }) {
  const [isEditOpen, setIsEditOpen] = useState(false);
  const customerQuery = useCustomerQuery(customerId);
  const permissions = useAuthStore((state) => state.session?.user.permissions ?? []);
  const canEdit = permissions.includes('customers.write');
  const canChangeStatus = permissions.includes('customers.status');

  if (customerQuery.isPending) {
    return <DetailSkeleton />;
  }

  if (customerQuery.isError || !customerQuery.data) {
    return (
      <div className="rounded-2xl border border-[color:var(--error-border)] bg-[var(--error-bg)] p-6 text-center text-[color:var(--error-text)]">
        <AlertCircle aria-hidden="true" className="mx-auto size-8" />
        <p className="mt-3 font-medium">Không thể tải hồ sơ khách hàng</p>
        <button
          className="mt-3 text-sm font-semibold"
          onClick={() => void customerQuery.refetch()}
          type="button"
        >
          Thử lại
        </button>
      </div>
    );
  }

  const customer = customerQuery.data;
  const isWalkIn = customer.code === WALK_IN_CUSTOMER_CODE;

  return (
    <>
      <Link
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-foreground"
        href={appRoutes.crmCustomers}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Danh sách khách hàng
      </Link>

      <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-foreground">{customer.name}</h2>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  customer.status === 'ACTIVE'
                    ? 'bg-[var(--success-bg)] text-[color:var(--success)]'
                    : 'bg-item-hover text-muted'
                }`}
              >
                {formatCustomerStatus(customer.status)}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {customer.code} · {customer.address ?? 'Chưa có địa chỉ'}
            </p>
          </div>
          {canEdit && !isWalkIn ? (
            <Button
              className="border border-border-strong bg-surface text-foreground hover:bg-surface-hover sm:w-auto"
              onClick={() => setIsEditOpen(true)}
            >
              <Pencil aria-hidden="true" className="mr-2 size-4" />
              Chỉnh sửa
            </Button>
          ) : null}
        </div>
      </section>

      {isWalkIn ? (
        <div className="customer-profile-panel mt-6 rounded-2xl border border-border bg-surface">
          <CustomerInlineDetail customer={customer} />
        </div>
      ) : (
        <div className="mt-6">
          <OverviewTab
            canChangeStatus={canChangeStatus}
            customer={customer}
            customerId={customerId}
          />
        </div>
      )}

      <Modal open={isEditOpen} title="Chỉnh sửa khách hàng" onClose={() => setIsEditOpen(false)}>
        <CustomerForm
          customer={customer}
          onCancel={() => setIsEditOpen(false)}
          onSuccess={() => setIsEditOpen(false)}
        />
      </Modal>
    </>
  );
}

function OverviewTab({
  customer,
  customerId,
  canChangeStatus,
}: {
  customer: Customer;
  customerId: string;
  canChangeStatus: boolean;
}) {
  const statusMutation = useCustomerStatusMutation(customerId);
  const nextStatus = customer.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

  return (
    <section className="rounded-2xl border border-border bg-surface p-4 sm:p-6">
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        <Description label="Mã khách hàng" value={customer.code} />
        <Description label="Địa chỉ" value={customer.address ?? 'Chưa có'} />
        <Description label="Email" value={customer.email ?? 'Chưa có'} />
        <Description label="Số điện thoại" value={customer.phone ?? 'Chưa có'} />
        <Description label="Cập nhật lần cuối" value={formatDate(customer.updatedAt)} />
      </dl>
      {canChangeStatus ? (
        <div className="mt-6 border-t border-border pt-5">
          <MutationError error={statusMutation.error} />
          <Button
            className="mt-4 border border-border-strong bg-surface text-foreground hover:bg-surface-hover sm:w-auto"
            disabled={statusMutation.isPending}
            onClick={() => statusMutation.mutate(nextStatus)}
          >
            {statusMutation.isPending ? (
              <LoaderCircle className="mr-2 size-4 animate-spin motion-reduce:animate-none" />
            ) : null}
            {nextStatus === 'ACTIVE' ? 'Kích hoạt khách hàng' : 'Ngừng hoạt động'}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function Description({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted">{label}</dt>
      <dd className="mt-1.5 break-words text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-4" role="status">
      <div className="h-32 animate-pulse rounded-2xl bg-item-hover motion-reduce:animate-none" />
      <div className="h-72 animate-pulse rounded-2xl bg-item-hover motion-reduce:animate-none" />
    </div>
  );
}
