'use client';

import { AlertCircle, ArrowLeft, LoaderCircle, Pencil, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/auth.store';
import { appRoutes } from '@/lib/routes';

import { formatCurrency, formatCustomerStatus, formatDate } from '../crm.mapper';
import {
  useAddressesQuery,
  useContactsQuery,
  useCustomerQuery,
  useCustomerStatusMutation,
  useReceivablesQuery,
} from '../crm.queries';
import type { Customer, CustomerDetail } from '../crm.types';
import type { CustomerAddress, CustomerContact } from '../crm.types';
import { AddressForm, ContactForm } from './customer-child-forms';
import { CustomerForm } from './customer-form';
import { MutationError } from './mutation-error';

type DetailTab = 'overview' | 'contacts' | 'addresses' | 'receivables';

const tabs: readonly { id: DetailTab; label: string }[] = [
  { id: 'overview', label: 'Tổng quan' },
  { id: 'contacts', label: 'Người liên hệ' },
  { id: 'addresses', label: 'Địa chỉ' },
  { id: 'receivables', label: 'Công nợ' },
];

export function CustomerDetailScreen({ customerId }: { customerId: string }) {
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [isEditOpen, setIsEditOpen] = useState(false);
  const customerQuery = useCustomerQuery(customerId);
  const role = useAuthStore((state) => state.session?.user.role);
  const canEdit = role === 'ADMIN' || role === 'MANAGER' || role === 'SALES';
  const canChangeStatus = role === 'ADMIN' || role === 'MANAGER';

  if (customerQuery.isPending) {
    return <DetailSkeleton />;
  }

  if (customerQuery.isError || !customerQuery.data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-red-700">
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

  return (
    <>
      <Link
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-950"
        href={appRoutes.crmCustomers}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Danh sách khách hàng
      </Link>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-slate-950">{customer.name}</h2>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                  customer.status === 'ACTIVE'
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {formatCustomerStatus(customer.status)}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {customer.code} · {customer.customerGroup?.name ?? 'Chưa phân nhóm'}
            </p>
          </div>
          {canEdit ? (
            <Button
              className="border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 sm:w-auto"
              onClick={() => setIsEditOpen(true)}
            >
              <Pencil aria-hidden="true" className="mr-2 size-4" />
              Chỉnh sửa
            </Button>
          ) : null}
        </div>
      </section>

      <div className="mt-6 overflow-x-auto">
        <div className="flex min-w-max gap-2 border-b border-slate-200 px-1">
          {tabs.map((tab) => (
            <button
              aria-selected={activeTab === tab.id}
              className={`relative h-11 px-3 text-sm font-medium after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full ${
                activeTab === tab.id
                  ? 'text-slate-950 after:bg-slate-950'
                  : 'text-slate-500 after:bg-transparent hover:text-slate-950'
              }`}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              role="tab"
              type="button"
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        {activeTab === 'overview' ? (
          <OverviewTab
            canChangeStatus={canChangeStatus}
            customer={customer}
            customerId={customerId}
          />
        ) : null}
        {activeTab === 'contacts' ? (
          <ContactsTab canEdit={canEdit} customer={customer} customerId={customerId} />
        ) : null}
        {activeTab === 'addresses' ? (
          <AddressesTab canEdit={canEdit} customer={customer} customerId={customerId} />
        ) : null}
        {activeTab === 'receivables' ? <ReceivablesTab customerId={customerId} /> : null}
      </div>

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
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        <Description label="Mã khách hàng" value={customer.code} />
        <Description label="Mã số thuế" value={customer.taxCode ?? 'Chưa có'} />
        <Description
          label="Nhóm khách hàng"
          value={customer.customerGroup?.name ?? 'Chưa phân nhóm'}
        />
        <Description label="Email" value={customer.email ?? 'Chưa có'} />
        <Description label="Số điện thoại" value={customer.phone ?? 'Chưa có'} />
        <Description label="Cập nhật lần cuối" value={formatDate(customer.updatedAt)} />
      </dl>
      {canChangeStatus ? (
        <div className="mt-6 border-t border-slate-200 pt-5">
          <MutationError error={statusMutation.error} />
          <Button
            className="mt-4 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 sm:w-auto"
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

function ContactsTab({
  customerId,
  customer,
  canEdit,
}: {
  customerId: string;
  customer: CustomerDetail;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<CustomerContact | null | undefined>(undefined);
  const query = useContactsQuery(customerId, canEdit);
  const contacts = canEdit ? (query.data ?? []) : customer.contacts;

  return (
    <CollectionPanel
      title="Người liên hệ"
      actionLabel="Thêm người liên hệ"
      onAction={canEdit ? () => setEditing(null) : undefined}
    >
      {canEdit && query.isPending ? <RowsSkeleton /> : null}
      {canEdit && query.isError ? <InlineLoadError onRetry={() => void query.refetch()} /> : null}
      {(!canEdit || (!query.isPending && !query.isError)) && contacts.length === 0 ? (
        <EmptyCopy text="Chưa có người liên hệ." />
      ) : null}
      {contacts.length > 0 ? (
        <div className="divide-y divide-slate-100">
          {contacts.map((contact) => (
            <button
              className="flex w-full flex-col gap-2 py-4 text-left first:pt-0 last:pb-0 hover:text-blue-700 sm:flex-row sm:items-center sm:justify-between"
              key={contact.id}
              disabled={!canEdit}
              onClick={() => setEditing(contact)}
              type="button"
            >
              <div className="min-w-0">
                <p className="font-medium text-slate-950">
                  {contact.name}
                  {contact.isPrimary ? (
                    <span className="ml-2 text-xs text-blue-700">Liên hệ chính</span>
                  ) : null}
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {contact.position?.name ?? 'Chưa có chức vụ'} ·{' '}
                  {contact.phone ?? contact.email ?? 'Chưa có thông tin liên hệ'}
                </p>
              </div>
            </button>
          ))}
        </div>
      ) : null}
      <Modal
        open={editing !== undefined}
        title={editing ? 'Chỉnh sửa người liên hệ' : 'Thêm người liên hệ'}
        onClose={() => setEditing(undefined)}
      >
        <ContactForm
          customerId={customerId}
          contact={editing}
          onClose={() => setEditing(undefined)}
        />
      </Modal>
    </CollectionPanel>
  );
}

function AddressesTab({
  customerId,
  customer,
  canEdit,
}: {
  customerId: string;
  customer: CustomerDetail;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<CustomerAddress | null | undefined>(undefined);
  const query = useAddressesQuery(customerId, canEdit);
  const addresses = canEdit ? (query.data ?? []) : customer.addresses;

  return (
    <CollectionPanel
      title="Địa chỉ"
      actionLabel="Thêm địa chỉ"
      onAction={canEdit ? () => setEditing(null) : undefined}
    >
      {canEdit && query.isPending ? <RowsSkeleton /> : null}
      {canEdit && query.isError ? <InlineLoadError onRetry={() => void query.refetch()} /> : null}
      {(!canEdit || (!query.isPending && !query.isError)) && addresses.length === 0 ? (
        <EmptyCopy text="Chưa có địa chỉ." />
      ) : null}
      {addresses.length > 0 ? (
        <div className="divide-y divide-slate-100">
          {addresses.map((address) => (
            <button
              className="block w-full py-4 text-left first:pt-0 last:pb-0 hover:text-blue-700"
              key={address.id}
              disabled={!canEdit}
              onClick={() => setEditing(address)}
              type="button"
            >
              <p className="font-medium text-slate-950">
                {address.address}
                {address.isDefault ? (
                  <span className="ml-2 text-xs text-blue-700">Mặc định</span>
                ) : null}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {[address.ward, address.district, address.province].filter(Boolean).join(', ') ||
                  'Chưa có khu vực'}
              </p>
            </button>
          ))}
        </div>
      ) : null}
      <Modal
        open={editing !== undefined}
        title={editing ? 'Chỉnh sửa địa chỉ' : 'Thêm địa chỉ'}
        onClose={() => setEditing(undefined)}
      >
        <AddressForm
          customerId={customerId}
          address={editing}
          onClose={() => setEditing(undefined)}
        />
      </Modal>
    </CollectionPanel>
  );
}

function ReceivablesTab({ customerId }: { customerId: string }) {
  const query = useReceivablesQuery(customerId, true);

  if (query.isPending) {
    return <RowsSkeleton />;
  }

  if (query.isError) {
    return <InlineLoadError onRetry={() => void query.refetch()} />;
  }

  if (!query.data) {
    return null;
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric label="Giá trị hóa đơn" value={formatCurrency(Number(query.data.issuedAmount))} />
      <Metric label="Đã thanh toán" value={formatCurrency(Number(query.data.paidAmount))} />
      <Metric label="Còn phải thu" value={formatCurrency(Number(query.data.outstandingAmount))} />
      <Metric label="Quá hạn" value={formatCurrency(Number(query.data.overdueAmount))} />
    </div>
  );
}

function CollectionPanel({
  title,
  actionLabel,
  children,
  onAction,
}: {
  title: string;
  actionLabel: string;
  children: React.ReactNode;
  onAction?: () => void;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h3 className="font-semibold text-slate-950">{title}</h3>
        {onAction ? (
          <button
            className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-semibold text-blue-700 hover:bg-blue-50"
            onClick={onAction}
            type="button"
          >
            <Plus aria-hidden="true" className="mr-2 size-4" />
            {actionLabel}
          </button>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Description({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</dt>
      <dd className="mt-1.5 break-words text-sm font-medium text-slate-900">{value}</dd>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-2 break-words text-xl font-semibold tabular-nums text-slate-950">{value}</p>
    </div>
  );
}

function InlineLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
      Không thể tải dữ liệu.{' '}
      <button className="font-semibold" onClick={onRetry} type="button">
        Thử lại
      </button>
    </div>
  );
}

function EmptyCopy({ text }: { text: string }) {
  return <p className="py-8 text-center text-sm text-slate-500">{text}</p>;
}

function RowsSkeleton() {
  return (
    <div className="space-y-3" role="status">
      {Array.from({ length: 3 }, (_, index) => (
        <div
          className="h-14 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none"
          key={index}
        />
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-4" role="status">
      <div className="h-32 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />
      <div className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />
    </div>
  );
}
