'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Filter,
  Layers2,
  LogOut,
  Menu,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
  UsersRound,
  X,
} from 'lucide-react';
import {
  useAuthMutation,
  defaultResource,
  useReferenceNames,
  useResourceDetail,
  useResourceList,
  useSession,
  useToolResult,
} from '@/hooks/use-api';
import { ApiError } from '@/lib/api/errors';
import { allowed, features, getFeature } from '@/lib/features';
import {
  mapDisplay,
  mapEndpoint,
  mapEntity,
  mapInitial,
  mapLabel,
  mapList,
  mapRecord,
  readPath,
} from '@/lib/mappers';
import { buildFormSchema } from '@/lib/schemas';
import type { Action, DataRow, Feature, FormValues, QueryParams, User } from '@/lib/types';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { AuthForm } from './auth-form';
import { DataTable, Facts, Summary } from './data-table';
import { RecordDetail } from './record-detail';
import { FieldEditor, ResourceForm } from './resource-form';
import { Badge, Dialog, ErrorBlock, Loading, Select } from './ui';

export function Workspace({ resource, recordId }: { resource?: string; recordId?: string }) {
  const session = useSession();
  const router = useRouter();
  const logout = useAuthMutation('auth/logout');
  const collapsed = useWorkspaceStore((state) => state.sidebarCollapsed);
  const setCollapsed = useWorkspaceStore((state) => state.setSidebarCollapsed);
  const menuOpen = useWorkspaceStore((state) => state.mobileMenuOpen);
  const setMenuOpen = useWorkspaceStore((state) => state.setMobileMenuOpen);
  const pathname = usePathname();

  useEffect(() => {
    if (session.error instanceof ApiError && session.error.status === 401) {
      router.replace('/login');
    }

    if (session.data && !resource) {
      router.replace(`/workspace/${defaultResource(session.data.role)}`);
    }
  }, [session.data, session.error, resource, router]);

  useEffect(() => {
    // Transient menu updates also trigger persist writes. Do not overwrite saved
    // preferences before the provider has restored storage on the first mount.
    if (useWorkspaceStore.persist.hasHydrated()) {
      setMenuOpen(false);
    }
  }, [pathname, setMenuOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    if (menuOpen) {
      document.addEventListener('keydown', onKeyDown);
    }

    return () => document.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, setMenuOpen]);

  if (session.isLoading || (!resource && session.data)) {
    return (
      <main className="configuration-page">
        <Loading label="Đang mở không gian làm việc…" />
      </main>
    );
  }

  if (!session.data) {
    return (
      <main className="configuration-page">
        <div className="card p-6">
          <ErrorBlock
            error={session.error ?? new Error('Không đọc được phiên đăng nhập.')}
            retry={() => {
              void session.refetch();
            }}
          />
          <Link className="btn mt-4" href="/login">
            Đăng nhập lại
          </Link>
        </div>
      </main>
    );
  }

  const user = session.data;
  const feature = getFeature(resource ?? '');
  const groups = [
    ...new Set(
      features
        .filter(
          (entry) =>
            !['contacts', 'addresses'].includes(entry.key) && allowed(entry.roles, user.role),
        )
        .map((entry) => entry.group),
    ),
  ];
  const groupPriority = [
    getFeature(defaultResource(user.role))?.group,
    'Bán hàng',
    'Đối tác',
    'Hàng hóa & giá',
    'Mua hàng',
    'Kho',
    'Giao hàng',
    'Tài chính',
    'Phê duyệt',
    'Báo cáo',
    'Quản trị',
  ];

  groups.sort((left, right) => groupPriority.indexOf(left) - groupPriority.indexOf(right));
  const iconFor = (group: string) =>
    group === 'Bán hàng' ? (
      <ShoppingBag />
    ) : group === 'Đối tác' ? (
      <UsersRound />
    ) : group === 'Giao hàng' ? (
      <Truck />
    ) : group === 'Phê duyệt' ? (
      <ClipboardCheck />
    ) : (
      <Boxes />
    );

  async function signOut() {
    try {
      await logout.mutateAsync({});
      useWorkspaceStore.getState().setMobileMenuOpen(false);
      router.replace('/login');
      router.refresh();
    } catch {
      // Display the server error beside the sign-out control.
    }
  }

  return (
    <div
      className={`workspace-shell ${collapsed ? 'sidebar-collapsed' : ''} ${menuOpen ? 'mobile-menu-open' : ''}`}
    >
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Đóng menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside className="workspace-sidebar">
        <Link href={`/workspace/${defaultResource(user.role)}`} className="brand">
          <span className="brand-mark">
            <Layers2 className="size-4" />
          </span>
          <span className="sidebar-label">B2B Workspace</span>
        </Link>
        <nav className="workspace-navigation" aria-label="Điều hướng chính">
          {groups.map((group) => (
            <section key={group} className="nav-group">
              <h2 className="nav-group-label sidebar-label">{group}</h2>
              {features
                .filter(
                  (entry) =>
                    entry.group === group &&
                    !['contacts', 'addresses'].includes(entry.key) &&
                    allowed(entry.roles, user.role),
                )
                .map((entry) => (
                  <Link
                    href={`/workspace/${entry.key}`}
                    key={entry.key}
                    className="nav-item"
                    aria-current={resource === entry.key ? 'page' : undefined}
                    title={entry.title}
                  >
                    {iconFor(entry.group)}
                    <span className="sidebar-label">{entry.title}</span>
                  </Link>
                ))}
            </section>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p className="sidebar-label">{mapLabel(user.role)} · Kho mặc định</p>
          <button
            className="icon-button sidebar-collapse-button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          >
            <PanelLeftClose className={`size-4 ${collapsed ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="workspace-header">
          <div className="flex min-w-0 items-center gap-3">
            <button
              className="icon-button mobile-menu-button"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="Mở menu"
            >
              <Menu className="size-4" />
            </button>
            <nav className="breadcrumb" aria-label="Đường dẫn">
              <Link href={`/workspace/${defaultResource(user.role)}`}>Không gian làm việc</Link>
              <ChevronRight className="size-3" />
              <span>
                {feature?.title ?? (resource === 'account' ? 'Tài khoản' : 'Trang không tồn tại')}
              </span>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <Link
              className="profile-link"
              href="/workspace/account"
              title="Tài khoản và đổi mật khẩu"
            >
              <span className="profile-name">{user.fullName}</span>
              <span className="profile-avatar">
                {user.fullName
                  .split(' ')
                  .slice(-2)
                  .map((part) => part[0])
                  .join('')}
              </span>
            </Link>
            <button
              className="icon-button"
              onClick={() => {
                void signOut();
              }}
              disabled={logout.isPending}
              aria-label="Đăng xuất"
            >
              <LogOut className="size-4" />
            </button>
          </div>
        </header>
        {logout.error && (
          <div className="px-6 pt-4">
            <ErrorBlock error={logout.error} />
          </div>
        )}
        {resource === 'account' ? (
          <main className="page">
            <h1>Tài khoản</h1>
            <section className="card p-5">
              <Facts
                row={{ ...user }}
                fields={['username', 'fullName', 'email', 'role', 'status']}
              />
            </section>
            <AuthForm mode="change" />
          </main>
        ) : !feature ? (
          <main className="page">
            <h1>Không tìm thấy trang</h1>
            <Link className="btn self-start" href="/workspace">
              Về trang chính
            </Link>
          </main>
        ) : !allowed(feature.roles, user.role) ? (
          <main className="page">
            <h1>Không có quyền truy cập</h1>
            <p className="text-muted">
              Vai trò hiện tại không được phép xem {feature.title.toLowerCase()}.
            </p>
          </main>
        ) : feature.tool ? (
          <ToolWorkspace feature={feature} user={user} />
        ) : (
          <ResourceWorkspace key={feature.key} feature={feature} user={user} recordId={recordId} />
        )}
      </div>
    </div>
  );
}

function FilterDialog({
  feature,
  user,
  values,
  onApply,
  onClose,
}: {
  feature: Feature;
  user: User;
  values: Record<string, string>;
  onApply: (values: Record<string, string>) => void;
  onClose: () => void;
}) {
  const definition = { fields: feature.filters ?? [] };
  const form = useForm<FormValues>({
    resolver: zodResolver(buildFormSchema(definition)),
    defaultValues: { values, items: [] },
  });

  return (
    <Dialog title="Bộ lọc" onClose={onClose}>
      <form
        noValidate
        onSubmit={form.handleSubmit((data) => {
          onApply(data.values);
          onClose();
        })}
      >
        <div className="modal-body form-grid">
          {definition.fields.map((field) => (
            <Controller
              name={`values.${field.key}`}
              control={form.control}
              key={field.key}
              render={({ field: controlled, fieldState }) => (
                <FieldEditor
                  field={field}
                  value={controlled.value ?? ''}
                  onChange={controlled.onChange}
                  values={values}
                  role={user.role}
                  id={`filter-${field.key}`}
                  error={fieldState.error?.message}
                />
              )}
            />
          ))}
        </div>
        <footer className="modal-footer">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onApply(
                Object.fromEntries(
                  definition.fields.map((field) => [field.key, mapInitial(field)]),
                ),
              );
              onClose();
            }}
          >
            Đặt lại
          </button>
          <button className="btn btn-primary" type="submit">
            Áp dụng
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

interface FormState {
  feature: Feature;
  title: string;
  row?: DataRow;
  definition?: Feature['form'];
  path?: string;
  method?: string;
  initialValues?: Record<string, string>;
}

function ResourceWorkspace({
  feature,
  user,
  recordId,
}: {
  feature: Feature;
  user: User;
  recordId?: string;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const [formState, setFormState] = useState<FormState>();
  const [filterOpen, setFilterOpen] = useState(false);
  const [localSelection, setLocalSelection] = useState<DataRow>();
  const pageSize = useWorkspaceStore((state) => state.pageSize);
  const setPageSize = useWorkspaceStore((state) => state.setPageSize);
  const [keyword, setKeyword] = useState(search.get('keyword') ?? '');
  const page = Math.min(1000000, Math.max(1, Number(search.get('page')) || 1));
  const context = { customerId: search.get('customerId') ?? '' };
  const endpoint = mapEndpoint(feature.endpoint, context);
  const needsCustomer = feature.endpoint.includes('{customerId}') && !context.customerId;
  const filters = Object.fromEntries(
    (feature.filters ?? []).map((field) => [field.key, search.get(field.key) ?? mapInitial(field)]),
  );
  const query: QueryParams = {
    ...filters,
    ...(feature.keyword ? { keyword: search.get('keyword') ?? undefined } : {}),
    ...(!feature.report && !feature.singleton && !feature.endpoint.includes('{')
      ? { page, limit: pageSize }
      : {}),
  };

  if (feature.key === 'deliveries' && user.role === 'DELIVERY') {
    query.assignedTo = user.id;
  }

  const requiredFiltersReady = (feature.filters ?? []).every(
    (field) => !field.required || Boolean(filters[field.key]),
  );
  const listQuery = useResourceList(endpoint, query, !needsCustomer && requiredFiltersReady);
  const detailQuery = useResourceDetail(endpoint, recordId, Boolean(feature.detail));
  const nameFor = useReferenceNames(user.role);
  const mapped = mapList(listQuery.data ?? { success: true });
  const selected = feature.singleton
    ? mapRecord(listQuery.data?.data)
    : recordId && feature.detail
      ? detailQuery.data
      : localSelection;
  const isDetail = Boolean(recordId || (selected && !feature.report));
  const fullPath = (id?: string) =>
    `/workspace/${feature.key}${id ? '/' + encodeURIComponent(id) : ''}${search.size ? '?' + search.toString() : ''}`;

  function applyFilters(values: Record<string, string>) {
    const next = new URLSearchParams(search.toString());

    for (const [key, value] of Object.entries(values)) {
      if (value) {
        next.set(key, value);
      } else {
        next.delete(key);
      }
    }

    next.delete('page');
    router.replace(`/workspace/${feature.key}?${next}`);
  }

  function select(row: DataRow) {
    const id = String(row.id ?? readPath(row, 'product.id') ?? '');

    if (feature.detail && id) {
      router.push(fullPath(id), { scroll: false });
    } else {
      setLocalSelection(row);
    }
  }

  function createRelated(key: string, initialValues: Record<string, string>) {
    const related = getFeature(key);

    if (related) {
      setFormState({ feature: related, title: `Tạo ${related.singular}`, initialValues });
    }
  }

  function openAction(action: Action) {
    if (!selected) {
      return;
    }

    const definition = action.form ?? {
      fields: (action.fields ?? []).map((field) =>
        field.key === 'status'
          ? {
              ...field,
              options: field.options?.filter(
                (option) =>
                  option !== selected.status &&
                  !(
                    ['price-lists', 'discount-policies'].includes(feature.key) &&
                    option === 'INACTIVE' &&
                    selected.status !== 'ACTIVE'
                  ) &&
                  !(feature.key === 'users' && selected.id === user.id && option !== 'ACTIVE'),
              ),
            }
          : field,
      ),
    };
    const path = (action.path ?? `${endpoint}/{id}/${action.key}`).replace('{endpoint}', endpoint);

    setFormState({
      feature,
      title: action.label,
      row: selected,
      path,
      method: action.method ?? 'POST',
      definition,
    });
  }

  return (
    <main className="page">
      <header className="page-title-row">
        <div>
          <h1>{feature.title}</h1>
          {feature.help && <p className="mt-2 max-w-4xl text-sm text-muted">{feature.help}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            className="icon-button"
            aria-label="Tải lại"
            disabled={listQuery.isFetching}
            onClick={() => {
              void listQuery.refetch();

              if (recordId) {
                void detailQuery.refetch();
              }
            }}
          >
            <RefreshCw className={`size-4 ${listQuery.isFetching ? 'animate-spin' : ''}`} />
          </button>
          {allowed(feature.createRoles, user.role) && !needsCustomer && (
            <button
              className="btn btn-primary"
              onClick={() => setFormState({ feature, title: `Tạo ${feature.singular}` })}
            >
              <Plus className="size-4" />
              Tạo {feature.singular}
            </button>
          )}
        </div>
      </header>
      {needsCustomer ? (
        <section className="card p-5">
          <FieldEditor
            field={{
              key: 'customerId',
              label: 'Chọn khách hàng để quản lý',
              lookup: 'customers',
              kind: 'uuid',
              required: true,
            }}
            value=""
            onChange={(value) => applyFilters({ customerId: value })}
            values={{}}
            role={user.role}
            id="parent-customer"
          />
        </section>
      ) : (
        <>
          <section className="list-controls">
            <form
              className="search-form"
              onSubmit={(event) => {
                event.preventDefault();
                applyFilters({ keyword });
              }}
            >
              {feature.keyword && (
                <>
                  <label htmlFor="record-search" className="sr-only">
                    Tìm {feature.singular}
                  </label>
                  <Search className="search-icon" />
                  <input
                    id="record-search"
                    className="input pl-10"
                    placeholder={
                      feature.key === 'sales-orders' ? 'Nhập mã đơn…' : `Tìm ${feature.singular}…`
                    }
                    value={keyword}
                    maxLength={200}
                    onChange={(event) => setKeyword(event.target.value)}
                  />
                  <button type="submit" className="btn">
                    Tìm
                  </button>
                </>
              )}
            </form>
            {Boolean(feature.filters?.length) && (
              <button className="btn" onClick={() => setFilterOpen(true)}>
                <Filter className="size-4" />
                Bộ lọc
                {Object.values(filters).filter(Boolean).length > 0 && (
                  <span className="filter-count">
                    {Object.values(filters).filter(Boolean).length}
                  </span>
                )}
              </button>
            )}
          </section>
          {listQuery.error && (
            <ErrorBlock
              error={listQuery.error}
              retry={() => {
                void listQuery.refetch();
              }}
            />
          )}
          {!requiredFiltersReady && (
            <p className="info-banner">Chọn các bộ lọc bắt buộc để xem báo cáo.</p>
          )}
          {listQuery.isLoading ? (
            <Loading />
          ) : feature.report ? (
            <>
              <Summary row={mapRecord(listQuery.data?.data)} />
              {feature.columns.length > 0 && (
                <section className="card">
                  <DataTable rows={mapped.rows} columns={feature.columns} resolveName={nameFor} />
                </section>
              )}
            </>
          ) : feature.singleton ? (
            selected &&
            !listQuery.error && (
              <RecordDetail
                feature={feature}
                row={selected}
                user={user}
                onAction={openAction}
                onEdit={() =>
                  setFormState({ feature, title: `Sửa ${feature.singular}`, row: selected })
                }
                onCreateRelated={createRelated}
              />
            )
          ) : (
            <>
              <div className={`resource-grid ${isDetail ? 'has-detail' : ''}`}>
                <section className={`card min-w-0 resource-list ${isDetail ? 'queue-list' : ''}`}>
                  {isDetail ? (
                    <>
                      <header className="queue-header">
                        <h2>Danh sách {feature.singular}</h2>
                        <Link
                          href={fullPath()}
                          onClick={() => setLocalSelection(undefined)}
                          className="icon-button"
                          aria-label="Về danh sách"
                        >
                          <X className="size-4" />
                        </Link>
                      </header>
                      <div className="queue-rows">
                        {mapped.rows.map((row, index) => {
                          const id = String(row.id ?? readPath(row, 'product.id') ?? index);

                          return (
                            <button
                              type="button"
                              key={id}
                              className="queue-row"
                              aria-current={
                                recordId === id || selected === row ? 'true' : undefined
                              }
                              onClick={() => select(row)}
                            >
                              <span className="font-mono text-xs text-muted break-all">
                                {mapEntity(row, row.code ? 'code' : 'id')}
                              </span>
                              <strong>
                                {nameFor(
                                  row,
                                  row.customerId
                                    ? 'customerId'
                                    : row.supplierId
                                      ? 'supplierId'
                                      : row.name
                                        ? 'name'
                                        : (feature.columns[0] ?? 'id'),
                                )}
                              </strong>
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                {row.status !== undefined && <Badge value={row.status} />}
                                {row.totalAmount !== undefined && (
                                  <span className="text-sm tabular-nums">
                                    {mapDisplay(row, 'totalAmount')}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                        {!mapped.rows.length && (
                          <p className="empty-state">Không có bản ghi trong trang này.</p>
                        )}
                      </div>
                    </>
                  ) : (
                    <DataTable
                      rows={mapped.rows}
                      columns={feature.columns}
                      resolveName={nameFor}
                      onSelect={select}
                    />
                  )}
                  {!feature.endpoint.includes('{') && (
                    <footer className="pagination">
                      <span className="text-xs text-muted">
                        {mapped.total} bản ghi · Trang {page}/{Math.max(1, mapped.totalPages)}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Trang trước"
                          disabled={page <= 1}
                          onClick={() => {
                            const next = new URLSearchParams(search.toString());

                            next.set('page', String(page - 1));
                            router.replace(`/workspace/${feature.key}?${next}`);
                          }}
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <span className="page-number">{page}</span>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Trang sau"
                          disabled={page >= mapped.totalPages}
                          onClick={() => {
                            const next = new URLSearchParams(search.toString());

                            next.set('page', String(page + 1));
                            router.replace(`/workspace/${feature.key}?${next}`);
                          }}
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                      {!isDetail && (
                        <div className="page-size">
                          <Select
                            label="Số dòng mỗi trang"
                            value={String(pageSize)}
                            onChange={(value) => {
                              if (value) {
                                setPageSize(Number(value));
                                applyFilters({});
                              }
                            }}
                            options={[10, 20, 50, 100].map((value) => ({
                              value: String(value),
                              label: `${value} dòng`,
                            }))}
                          />
                        </div>
                      )}
                    </footer>
                  )}
                </section>
                {isDetail && (
                  <section className="detail-container">
                    <Link
                      href={fullPath()}
                      onClick={() => setLocalSelection(undefined)}
                      className="text-link back-to-list"
                    >
                      <ChevronLeft className="size-4" />
                      Danh sách
                    </Link>
                    {detailQuery.isLoading ? (
                      <Loading />
                    ) : detailQuery.error ? (
                      <ErrorBlock
                        error={detailQuery.error}
                        retry={() => {
                          void detailQuery.refetch();
                        }}
                      />
                    ) : selected ? (
                      <RecordDetail
                        key={String(selected.id ?? '')}
                        feature={feature}
                        row={selected}
                        user={user}
                        onAction={openAction}
                        onEdit={() =>
                          setFormState({ feature, title: `Sửa ${feature.singular}`, row: selected })
                        }
                        onCreateRelated={createRelated}
                      />
                    ) : (
                      <p className="empty-state">Không tìm thấy bản ghi.</p>
                    )}
                  </section>
                )}
              </div>
            </>
          )}
        </>
      )}
      {filterOpen && (
        <FilterDialog
          feature={feature}
          user={user}
          values={filters}
          onApply={applyFilters}
          onClose={() => setFilterOpen(false)}
        />
      )}
      {formState && (
        <ResourceForm
          feature={formState.feature}
          endpoint={mapEndpoint(formState.feature.endpoint, context)}
          role={user.role}
          row={formState.row}
          definition={formState.definition}
          title={formState.title}
          actionPath={formState.path}
          method={formState.method}
          initialValues={formState.initialValues}
          onClose={() => setFormState(undefined)}
          onSaved={(result) => {
            if (!formState.row && formState.feature.detail) {
              const saved = mapRecord(result);

              if (typeof saved.id === 'string') {
                router.push(`/workspace/${formState.feature.key}/${saved.id}`);
              }
            }

            setLocalSelection(undefined);
          }}
        />
      )}
    </main>
  );
}

function ToolWorkspace({ feature, user }: { feature: Feature; user: User }) {
  const [open, setOpen] = useState(false);
  const result = useToolResult(feature.endpoint);
  const mapped = mapList({ success: true, data: result.data });

  return (
    <main className="page">
      <header className="page-title-row">
        <div>
          <h1>{feature.title}</h1>
          <p className="mt-2 text-sm text-muted">{feature.help}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setOpen(true)}>
          Nhập dữ liệu kiểm tra
        </button>
      </header>
      <section className="card">
        <DataTable rows={mapped.rows} columns={feature.columns} />
      </section>
      {open && (
        <ResourceForm
          feature={feature}
          endpoint={feature.endpoint}
          role={user.role}
          title={feature.title}
          onClose={() => setOpen(false)}
          onSaved={result.save}
        />
      )}
    </main>
  );
}
