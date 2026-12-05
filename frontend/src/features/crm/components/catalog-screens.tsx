'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { LoaderCircle, Pencil, Plus, Search } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/features/auth/auth.store';

import {
  useCustomerGroupMutation,
  useGroupsQuery,
  usePositionMutation,
  usePositionsQuery,
} from '../crm.queries';
import {
  customerGroupSchema,
  positionSchema,
  type CustomerGroupInput,
  type CustomerGroupPayload,
  type PositionInput,
} from '../crm.schema';
import type { CustomerGroup, Position } from '../crm.types';
import { FormField } from './form-field';
import { GroupMembers } from './group-members';
import { MutationError } from './mutation-error';

export function CustomerGroupsScreen() {
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<CustomerGroup | null | undefined>(undefined);
  const [membersOf, setMembersOf] = useState<CustomerGroup | null>(null);
  const query = useGroupsQuery({ page: 1, limit: 100, keyword: search || undefined });
  const canManage = useAuthStore((state) =>
    Boolean(state.session?.user.permissions.includes('customers.write')),
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSearch(keyword.trim());
  };

  return (
    <CatalogLayout
      emptyText="Chưa có nhóm khách hàng."
      isError={query.isError}
      isEmpty={query.data?.data.length === 0}
      isPending={query.isPending}
      searchValue={keyword}
      title="Danh sách nhóm"
      onAdd={canManage ? () => setEditing(null) : undefined}
      onRetry={() => void query.refetch()}
      onSearch={setKeyword}
      onSubmit={submit}
    >
      {query.data?.data.map((group) => (
        <CatalogRow
          description={group.description ?? 'Chưa có mô tả'}
          key={group.id}
          name={group.name}
          onEdit={canManage ? () => setEditing(group) : undefined}
          onMembers={() => setMembersOf(group)}
        />
      ))}
      <Modal
        open={editing !== undefined}
        title={editing ? 'Chỉnh sửa nhóm khách hàng' : 'Thêm nhóm khách hàng'}
        onClose={() => setEditing(undefined)}
      >
        <CustomerGroupForm group={editing ?? null} onClose={() => setEditing(undefined)} />
      </Modal>
      {membersOf && (
        <GroupMembers group={membersOf} canManage={canManage} onClose={() => setMembersOf(null)} />
      )}
    </CatalogLayout>
  );
}

export function PositionsScreen() {
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Position | null | undefined>(undefined);
  const query = usePositionsQuery({ page: 1, limit: 100, keyword: search || undefined });
  const canManage = useAuthStore((state) =>
    Boolean(state.session?.user.permissions.includes('customers.write')),
  );

  return (
    <CatalogLayout
      emptyText="Chưa có chức vụ liên hệ."
      isError={query.isError}
      isEmpty={query.data?.data.length === 0}
      isPending={query.isPending}
      searchValue={keyword}
      title="Danh sách chức vụ"
      onAdd={canManage ? () => setEditing(null) : undefined}
      onRetry={() => void query.refetch()}
      onSearch={setKeyword}
      onSubmit={(event) => {
        event.preventDefault();
        setSearch(keyword.trim());
      }}
    >
      {query.data?.data.map((position) => (
        <CatalogRow
          key={position.id}
          name={position.name}
          onEdit={canManage ? () => setEditing(position) : undefined}
        />
      ))}
      <Modal
        open={editing !== undefined}
        title={editing ? 'Chỉnh sửa chức vụ' : 'Thêm chức vụ'}
        onClose={() => setEditing(undefined)}
      >
        <PositionForm position={editing ?? null} onClose={() => setEditing(undefined)} />
      </Modal>
    </CatalogLayout>
  );
}

interface CatalogLayoutProps {
  title: string;
  searchValue: string;
  emptyText: string;
  isPending: boolean;
  isError: boolean;
  isEmpty: boolean;
  children: React.ReactNode;
  onAdd?: () => void;
  onRetry: () => void;
  onSearch: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

function CatalogLayout(props: CatalogLayoutProps) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <form className="relative w-full sm:max-w-sm" onSubmit={props.onSubmit}>
          <Search className="absolute inset-y-0 left-3 my-auto size-4 text-muted" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tên"
            type="search"
            value={props.searchValue}
            onChange={(event) => props.onSearch(event.target.value)}
          />
        </form>
        {props.onAdd ? (
          <Button className="sm:w-auto" onClick={props.onAdd}>
            <Plus className="mr-2 size-4" />
            Thêm mới
          </Button>
        ) : null}
      </div>
      <div className="p-4 sm:p-5">
        <h2 className="mb-4 font-semibold text-foreground">{props.title}</h2>
        {props.isPending ? (
          <div className="h-32 animate-pulse rounded-xl bg-secondary motion-reduce:animate-none" />
        ) : null}
        {props.isError ? (
          <p className="py-8 text-center text-sm text-error-text">
            Không thể tải dữ liệu.{' '}
            <button className="font-semibold" onClick={props.onRetry} type="button">
              Thử lại
            </button>
          </p>
        ) : null}
        {!props.isPending && !props.isError && props.isEmpty ? (
          <p className="py-8 text-center text-sm text-muted">{props.emptyText}</p>
        ) : null}
        <div className="divide-y divide-border">{props.children}</div>
      </div>
    </section>
  );
}

function CatalogRow({
  name,
  description,
  onEdit,
  onMembers,
}: {
  name: string;
  description?: string;
  onEdit?: () => void;
  onMembers?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="font-medium text-foreground">{name}</p>
        {description ? <p className="mt-1 text-sm text-muted">{description}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {onMembers && (
          <button
            aria-label={`Thành viên nhóm ${name}`}
            className="rounded-xl px-3 py-2 text-sm font-semibold text-primary hover:bg-secondary"
            onClick={onMembers}
            type="button"
          >
            Thành viên
          </button>
        )}
        {onEdit ? (
          <button
            aria-label={`Sửa ${name}`}
            className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:bg-secondary hover:text-foreground"
            onClick={onEdit}
            type="button"
          >
            <Pencil className="size-4" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

function CustomerGroupForm({
  group,
  onClose,
}: {
  group: CustomerGroup | null;
  onClose: () => void;
}) {
  const mutation = useCustomerGroupMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<CustomerGroupInput, unknown, CustomerGroupPayload>({
    resolver: zodResolver(customerGroupSchema),
    defaultValues: { name: group?.name ?? '', description: group?.description ?? '' },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) =>
        void handleSubmit((input) =>
          mutation.mutate({ id: group?.id, input }, { onSuccess: onClose }),
        )(event)
      }
    >
      <MutationError error={mutation.error} />
      <FormField id="group-name" label="Tên nhóm" required error={errors.name?.message}>
        <Input id="group-name" {...register('name')} />
      </FormField>
      <FormField id="group-description" label="Mô tả" error={errors.description?.message}>
        <Textarea id="group-description" {...register('description')} />
      </FormField>
      <FormActions isPending={mutation.isPending} onCancel={onClose} />
    </form>
  );
}

function PositionForm({ position, onClose }: { position: Position | null; onClose: () => void }) {
  const mutation = usePositionMutation();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<PositionInput>({
    resolver: zodResolver(positionSchema),
    defaultValues: { name: position?.name ?? '' },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(event) =>
        void handleSubmit((input) =>
          mutation.mutate({ id: position?.id, input }, { onSuccess: onClose }),
        )(event)
      }
    >
      <MutationError error={mutation.error} />
      <FormField id="position-name" label="Tên chức vụ" required error={errors.name?.message}>
        <Input id="position-name" {...register('name')} />
      </FormField>
      <FormActions isPending={mutation.isPending} onCancel={onClose} />
    </form>
  );
}

function FormActions({ isPending, onCancel }: { isPending: boolean; onCancel: () => void }) {
  return (
    <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
      <Button
        className="border border-border-strong bg-surface text-foreground hover:bg-surface-hover sm:w-auto"
        disabled={isPending}
        onClick={onCancel}
      >
        Hủy
      </Button>
      <Button className="sm:w-auto" disabled={isPending} type="submit">
        {isPending ? (
          <>
            <LoaderCircle className="mr-2 size-4 animate-spin" />
            Đang lưu...
          </>
        ) : (
          'Lưu'
        )}
      </Button>
    </div>
  );
}
