'use client';

import {
  ChevronDown,
  Download,
  Edit3,
  Filter,
  FolderTree,
  Plus,
  Search,
  Tags,
  Trash2,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { Modal } from '@/components/ui/modal';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  createResource,
  exportResource,
  listResource,
  type RetailRecord,
  updateResource,
  updateResourceAction,
} from '@/features/workspace/retail.api';

type CatalogManagerProps = {
  resource: 'brands' | 'categories';
};

const EMPTY_FORM = { name: '', description: '' };

export function CatalogManager({ resource }: CatalogManagerProps) {
  const isBrand = resource === 'brands';
  const label = isBrand ? 'thương hiệu' : 'danh mục';
  const title = isBrand ? 'Thương hiệu' : 'Danh mục';
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selected, setSelected] = useState<RetailRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const records = useQuery({
    queryKey: [resource, keyword, page, pageSize],
    queryFn: () => listResource(resource, { keyword, page, limit: pageSize, status: 'ACTIVE' }),
  });
  const save = useMutation({
    mutationFn: () => {
      const body = { name: form.name.trim(), description: form.description.trim() };

      return selected
        ? updateResource(resource, selected.id, body)
        : createResource(resource, body);
    },
    onSuccess: async () => {
      setFormOpen(false);
      setSelected(null);
      setForm(EMPTY_FORM);
      notify(`${selected ? 'Cập nhật' : 'Thêm'} ${label} thành công.`);
      await client.invalidateQueries({ queryKey: [resource] });
    },
  });
  const confirmAction = useActionConfirmation();
  const remove = useMutation({
    mutationFn: (id: string) =>
      updateResourceAction(`/${resource}/${encodeURIComponent(id)}/status`, {
        status: 'INACTIVE',
      }),
    onSuccess: async () => {
      setSelected(null);
      notify(`Đã xóa ${label}.`);
      await client.invalidateQueries({ queryKey: [resource] });
    },
  });
  const openEditor = (record?: RetailRecord) => {
    setSelected(record ?? null);
    setForm(
      record
        ? { name: String(record.name ?? ''), description: String(record.description ?? '') }
        : EMPTY_FORM,
    );
    setFormOpen(true);
  };
  const Icon = isBrand ? Tags : FolderTree;
  const visibleRecords = records.data?.data ?? [];
  const visibleRecordIds = visibleRecords.map((record) => record.id);
  const selectedVisibleCount = visibleRecordIds.filter((id) => selectedIds.includes(id)).length;
  const allVisibleSelected =
    visibleRecordIds.length > 0 && selectedVisibleCount === visibleRecordIds.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = selectedVisibleCount > 0 && !allVisibleSelected;
    }
  }, [allVisibleSelected, selectedVisibleCount]);

  const toggleSelectAll = (checked: boolean) => {
    setSelectedIds((currentIds) => {
      if (checked) {
        return Array.from(new Set([...currentIds, ...visibleRecordIds]));
      }

      return currentIds.filter((id) => !visibleRecordIds.includes(id));
    });
  };

  const toggleSelected = (id: string, checked: boolean) => {
    setSelectedIds((currentIds) => {
      if (checked) {
        return currentIds.includes(id) ? currentIds : [...currentIds, id];
      }

      return currentIds.filter((currentId) => currentId !== id);
    });
  };

  const downloadExport = async () => {
    try {
      const blob = await exportResource(resource, { keyword, status: 'ACTIVE' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `${resource}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      notify(error instanceof Error ? error.message : `Không thể xuất ${label}.`, 'error');
    }
  };

  return (
    <ProtectedAuthShell description="" hidePageHeading title={title}>
      <div className="ikiot-inner-page staffs-page catalog-page">
        <div className="ikiot-breadcrumb">
          <a className="breadcrumb-home" href="/dashboard">
            Trang chủ
          </a>
          <span>›</span>
          Quản lý bán hàng
          <span>›</span>
          {title}
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            <p className="text-sm text-muted">
              {isBrand
                ? 'Quản lý thương hiệu và nhà sản xuất hàng hóa'
                : 'Quản lý danh mục hàng hóa trong cửa hàng'}
            </p>
          </div>
          <div className="ikiot-heading-actions record-actions">
            <button className="btn" onClick={() => void downloadExport()} type="button">
              <Download className="size-4" />
              Xuất file
            </button>
            <button className="btn btn-primary" onClick={() => openEditor()} type="button">
              <Plus className="size-4" />
              Thêm {label}
            </button>
          </div>
        </div>
        <div className="staffs-filters">
          <label className="ikiot-search staffs-search">
            <Search className="size-4" />
            <input
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
              placeholder={`Tìm theo tên ${label}...`}
              value={keyword}
            />
          </label>
          <button className="btn staffs-filter-button" type="button">
            <Filter className="size-4" />
          </button>
        </div>
        <section className="ikiot-report-card staffs-card catalog-card">
          <div className="ikiot-report-table-wrap staffs-table-wrap">
            <table className="ikiot-report-table staffs-table catalog-table">
              <thead>
                <tr>
                  <th className="w-12">
                    <input
                      ref={selectAllRef}
                      aria-label={`Chọn tất cả ${label} trên trang`}
                      checked={allVisibleSelected}
                      onChange={(event) => toggleSelectAll(event.target.checked)}
                      type="checkbox"
                    />
                  </th>
                  <th>Tên {label}</th>
                  <th>Mô tả</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {records.data?.data.map((record) => {
                  const expanded = selected?.id === record.id;

                  return (
                    <FragmentRow
                      key={record.id}
                      expanded={expanded}
                      record={record}
                      onToggle={() => setSelected(expanded ? null : record)}
                      onEdit={() => openEditor(record)}
                      onDelete={() =>
                        confirmAction({
                          title: `Xóa ${label}?`,
                          description: `“${String(record.name ?? record.code ?? record.id)}” sẽ được chuyển sang trạng thái ngừng hoạt động.`,
                          onConfirm: () => remove.mutateAsync(record.id),
                        })
                      }
                    >
                      <td>
                        <input
                          aria-label={`Chọn ${String(record.name ?? label)}`}
                          checked={selectedIds.includes(record.id)}
                          onChange={(event) => {
                            event.stopPropagation();
                            toggleSelected(record.id, event.target.checked);
                          }}
                          type="checkbox"
                        />
                      </td>
                      <td>
                        <strong>{String(record.name ?? '—')}</strong>
                      </td>
                      <td className="text-muted">{String(record.description ?? '—')}</td>
                      <td>
                        <ChevronDown className={expanded ? 'rotate-180' : ''} />
                      </td>
                    </FragmentRow>
                  );
                })}
              </tbody>
            </table>
            {records.data?.data.length === 0 ? (
              <div className="empty-state">
                <Icon className="mx-auto mb-2 size-10" />
                Không tìm thấy {label} nào
                <br />
                <small>Thử thay đổi bộ lọc hoặc thêm {label} mới</small>
              </div>
            ) : null}
          </div>
        </section>
        <PaginationFooter
          isLoading={records.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={records.data?.meta.total ?? 0}
          totalLabel={label}
          totalPages={records.data?.meta.totalPages ?? 1}
        />
      </div>
      <Modal
        onClose={() => setFormOpen(false)}
        open={formOpen}
        title={`${selected ? 'Chỉnh sửa' : 'Thêm'} ${label} ${selected ? '' : 'mới'}`}
      >
        <p className="mb-4 text-sm text-muted">Điền thông tin {label}. Nhấn Lưu khi hoàn tất.</p>
        <div className="space-y-4">
          <div className="field">
            <label htmlFor="catalog-name">
              Tên {label} <span className="text-error-text">*</span>
            </label>
            <input
              className="input"
              id="catalog-name"
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder={`Nhập tên ${label}`}
              value={form.name}
            />
          </div>
          <div className="field">
            <label htmlFor="catalog-description">Mô tả</label>
            <textarea
              className="input min-h-16 resize-none"
              id="catalog-description"
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              placeholder={`Nhập mô tả ${label}`}
              value={form.description}
            />
          </div>
        </div>
        {save.isError ? <p className="field-error">{save.error.message}</p> : null}
        <div className="modal-footer">
          <button className="btn" onClick={() => setFormOpen(false)} type="button">
            Hủy
          </button>
          <button
            className="btn btn-primary"
            disabled={!form.name.trim() || save.isPending}
            onClick={() => save.mutate()}
            type="button"
          >
            <Plus className="size-4" />
            {selected ? 'Lưu thay đổi' : `Thêm ${label}`}
          </button>
        </div>
      </Modal>
    </ProtectedAuthShell>
  );
}

function FragmentRow({
  children,
  expanded,
  onDelete,
  onEdit,
  onToggle,
  record,
}: {
  children: React.ReactNode;
  expanded: boolean;
  onDelete: () => void;
  onEdit: () => void;
  onToggle: () => void;
  record: RetailRecord;
}) {
  return (
    <>
      <tr onClick={onToggle}>{children}</tr>
      {expanded ? (
        <tr>
          <td colSpan={4}>
            <div className="flex items-end justify-between gap-4 p-4">
              <div>
                <p className="text-xs text-muted">Tên {String(record.name ?? '')}</p>
                <p>{String(record.name ?? '—')}</p>
                <p className="mt-3 text-xs text-muted">Mô tả</p>
                <p>{String(record.description ?? '—')}</p>
              </div>
              <div className="flex gap-2">
                <button
                  className="btn btn-danger"
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete();
                  }}
                  type="button"
                >
                  <Trash2 className="size-4" />
                  Xóa
                </button>
                <button
                  className="btn btn-primary"
                  onClick={(event) => {
                    event.stopPropagation();
                    onEdit();
                  }}
                  type="button"
                >
                  <Edit3 className="size-4" />
                  Chỉnh sửa
                </button>
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}
