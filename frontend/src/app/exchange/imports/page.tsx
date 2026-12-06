'use client';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { RequiredMark } from '@/components/ui/required-mark';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { PaginationFooter } from '@/components/ui/pagination-footer';
import { CatalogItemLabel } from '@/features/catalog/catalog-image';
import { MoneyInput } from '@/components/ui/money-input';
import { SearchList } from '@/components/ui/search-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Funnel,
  Package,
  Plus,
  Search,
  Trash2,
  UserRound,
  Warehouse,
} from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useState } from 'react';

import { QuantityInput } from '@/components/ui/quantity-input';
import { notify, useActionConfirmation } from '@/components/ui/action-feedback';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { useAuthStore } from '@/features/auth/auth.store';
import {
  getResource,
  listResource,
  postResourceAction,
  updateResourceAction,
  type RetailRecord,
} from '@/features/workspace/retail.api';

import styles from './imports.module.css';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { TableToolbar, useTableColumns } from '@/components/ui/table-toolbar';

interface DraftPurchaseLine {
  id: string;
  productId: string;
  quantity: string;
  unitPrice: string;
  note: string;
}

const statuses = [
  { value: '', label: 'Tất cả' },
  { value: 'DRAFT', label: 'Chờ giao hàng' },
  { value: 'IN_TRANSIT', label: 'Đang vận chuyển' },
  { value: 'COMPLETED', label: 'Đã nhận hàng' },
  { value: 'CANCELLED', label: 'Đã hủy' },
];

function label(record?: RetailRecord) {
  return record ? String(record.name ?? record.code ?? record.id) : '—';
}

function money(value: unknown) {
  return `${Number(value ?? 0).toLocaleString('vi-VN')} ₫`;
}

function isPositiveInteger(value: string) {
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function positionProductMenu(trigger: HTMLElement, menu: HTMLElement) {
  const bounds = trigger.getBoundingClientRect();
  const spaceBelow = window.innerHeight - bounds.bottom - 10;
  const spaceAbove = bounds.top - 10;
  const showAbove = spaceBelow < 180 && spaceAbove > spaceBelow;

  menu.style.left = `${bounds.left}px`;
  menu.style.width = `${bounds.width}px`;
  menu.style.top = showAbove ? 'auto' : `${bounds.bottom + 4}px`;
  menu.style.bottom = showAbove ? `${window.innerHeight - bounds.top + 4}px` : 'auto';
  menu.style.maxHeight = `${Math.min(224, Math.max(60, showAbove ? spaceAbove : spaceBelow))}px`;
}

function ProductPickerLabel({ product }: { product: RetailRecord }) {
  return (
    <CatalogItemLabel
      imageUrl={product.imageUrl}
      name={label(product)}
      detail={
        <>
          SKU: {String(product.sku ?? product.code ?? '—')} · Giá bán:{' '}
          {money(product.salePrice ?? product.sellingPrice)}
        </>
      }
    />
  );
}

export default function ExchangeImportsPage() {
  const location = useWorkspaceLocation();

  return <ExchangeImportsScreen key={location?.id ?? 'all'} />;
}

function ExchangeImportsScreen() {
  const columns = useTableColumns({
    code: 'Mã đơn',
    type: 'Loại',
    source: 'Nguồn hàng',
    destination: 'Kho nhận',
    products: 'Số mặt hàng',
    value: 'Giá trị',
    creator: 'Người tạo',
    phone: 'SĐT người tạo',
    createdAt: 'Ngày tạo',
    status: 'Trạng thái',
  });
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocation();
  const permissions = user?.permissions ?? [];
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const branchScope = location?.kind === 'branches' ? location.id : undefined;
  const warehouseScope = location?.kind === 'warehouses' ? location.id : undefined;
  const activeWarehouseId = warehouseScope ?? warehouseId;
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expanded, setExpanded] = useState('');
  const [selectedPurchases, setSelectedPurchases] = useState<string[]>([]);
  const [receiving, setReceiving] = useState(false);
  const [received, setReceived] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Record<string, Partial<Omit<DraftPurchaseLine, 'id'>>>>(
    {},
  );
  const [draftLines, setDraftLines] = useState<DraftPurchaseLine[]>([]);
  const [removedLineIds, setRemovedLineIds] = useState<string[]>([]);
  const [activeDraftLineId, setActiveDraftLineId] = useState('');
  const [openProductLineId, setOpenProductLineId] = useState('');

  useEffect(() => {
    if (!openProductLineId) {
      return;
    }

    const trigger = document.getElementById(`purchase-product-trigger-${openProductLineId}`);
    const menu = document.getElementById(`purchase-product-menu-${openProductLineId}`);

    if (!trigger || !menu) {
      return;
    }

    const reposition = () => positionProductMenu(trigger, menu);

    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);

    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [openProductLineId]);
  const [itemSearch, setItemSearch] = useState('');

  const purchases = useQuery({
    queryKey: [
      'purchases',
      user?.businessId,
      page,
      pageSize,
      keyword,
      status,
      supplierId,
      activeWarehouseId,
      branchScope,
    ],
    queryFn: () =>
      listResource('purchases', {
        page,
        limit: pageSize,
        keyword,
        status: status || undefined,
        supplierId: supplierId || undefined,
        warehouseId: activeWarehouseId || undefined,
        branchId: branchScope,
      }),
    enabled: permissions.includes('purchases.read'),
  });
  const suppliers = useQuery({
    queryKey: ['lookup', 'suppliers', user?.businessId],
    queryFn: () => listResource('suppliers', { limit: 100 }),
    enabled: permissions.includes('suppliers.read'),
  });
  const warehouses = useQuery({
    queryKey: ['lookup', 'warehouses', user?.businessId],
    queryFn: () => listResource('warehouses', { limit: 100 }),
    enabled: permissions.includes('warehouses.read'),
  });
  const products = useQuery({
    queryKey: ['imports', 'product-catalog', user?.businessId],
    queryFn: async () => {
      const firstPage = await listResource('products', { page: 1, limit: 100 });
      const catalog = [...firstPage.data];

      for (let page = 2; page <= firstPage.meta.totalPages; page += 1) {
        const nextPage = await listResource('products', { page, limit: 100 });

        catalog.push(...nextPage.data);
      }

      return catalog;
    },
    enabled: permissions.includes('products.read'),
  });
  const detail = useQuery({
    queryKey: ['purchase', expanded],
    queryFn: () => getResource<RetailRecord>(`/purchases/${encodeURIComponent(expanded)}`),
    enabled: Boolean(expanded),
  });
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['purchases'] });
    await client.invalidateQueries({ queryKey: ['purchase', expanded] });
    await client.invalidateQueries({ queryKey: ['inventory'] });
  };
  const action = useMutation({
    mutationFn: ({ id, step, body }: { id: string; step: string; body?: unknown }) =>
      postResourceAction(`/purchases/${encodeURIComponent(id)}/${step}`, body),
    onSuccess: async (_data, variables) => {
      await refresh();

      if (variables.step === 'complete') {
        await Promise.all([
          client.invalidateQueries({ queryKey: ['products'] }),
          client.invalidateQueries({ queryKey: ['combos'] }),
          client.invalidateQueries({ queryKey: ['suppliers'] }),
          client.invalidateQueries({ queryKey: ['supplier-ledger'] }),
        ]);
      }

      setReceiving(false);
      notify(
        variables.step === 'complete'
          ? 'Đã nhận hàng và chốt phiếu nhập.'
          : 'Đã cập nhật phiếu nhập.',
      );
    },
  });
  const confirmAction = useActionConfirmation();
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown; removedCount: number }) =>
      updateResourceAction(`/purchases/${encodeURIComponent(id)}`, body),
    onSuccess: async (_, { removedCount }) => {
      await refresh();
      setDraftLines([]);
      setRemovedLineIds([]);
      setActiveDraftLineId('');
      setOpenProductLineId('');
      setEditing({});
      setItemSearch('');
      notify(removedCount ? 'Đã cập nhật phiếu nhập và xóa dòng hàng.' : 'Đã cập nhật phiếu nhập.');
    },
  });
  const rows = purchases.data?.data ?? [];
  const supplierById = new Map((suppliers.data?.data ?? []).map((item) => [item.id, item]));
  const warehouseById = new Map((warehouses.data?.data ?? []).map((item) => [item.id, item]));
  const productById = new Map((products.data ?? []).map((item) => [item.id, item]));
  const savedLines = Array.isArray(detail.data?.items) ? (detail.data.items as RetailRecord[]) : [];
  const lines = savedLines.filter((line) => !removedLineIds.includes(line.id));
  const receiptItems = lines.map((line) => ({
    itemId: line.id,
    quantity: received[line.id] ?? String(line.quantity),
  }));
  const canConfirmReceipt =
    receiptItems.length > 0 &&
    receiptItems.every(
      (item, index) =>
        isPositiveInteger(item.quantity) && Number(item.quantity) <= Number(lines[index]?.quantity),
    );
  const hasShortReceipt =
    canConfirmReceipt &&
    receiptItems.some((item, index) => Number(item.quantity) < Number(lines[index]?.quantity));
  const itemCount = lines.length + draftLines.filter((line) => line.productId).length;
  const hasPendingEdits =
    draftLines.length > 0 || removedLineIds.length > 0 || Object.keys(editing).length > 0;
  const usedProductIds = new Set([
    ...lines.map((line) => editing[line.id]?.productId ?? String(line.productId)),
    ...draftLines.map((line) => line.productId),
  ]);
  const availableProducts = (products.data ?? []).filter(
    (product) => !usedProductIds.has(product.id),
  );
  const selectProduct = (lineId: string, product: RetailRecord) => {
    const changes = { productId: product.id, unitPrice: String(product.purchasePrice ?? 0) };

    if (lines.some((line) => line.id === lineId)) {
      setEditing((current) => ({ ...current, [lineId]: { ...current[lineId], ...changes } }));
    } else {
      setDraftLines((current) =>
        current.map((line) => (line.id === lineId ? { ...line, ...changes } : line)),
      );
    }

    const nextDraft = draftLines.find((line) => line.id !== lineId && !line.productId);

    setActiveDraftLineId(nextDraft?.id ?? '');
    document.getElementById(`purchase-product-menu-${lineId}`)?.hidePopover();
    setOpenProductLineId('');
    setItemSearch('');
  };
  const renderProductPicker = (lineId: string, product?: RetailRecord, fallback?: string) => (
    <div className={styles.lineProductPicker}>
      <button
        aria-expanded={openProductLineId === lineId}
        className={styles.productRowButton}
        id={`purchase-product-trigger-${lineId}`}
        onClick={(event) => {
          const menu = document.getElementById(`purchase-product-menu-${lineId}`);

          if (menu) {
            positionProductMenu(event.currentTarget, menu);
          }

          setActiveDraftLineId(lineId);
          setItemSearch('');
        }}
        popoverTarget={`purchase-product-menu-${lineId}`}
        type="button"
      >
        {product ? <ProductPickerLabel product={product} /> : (fallback ?? 'Chọn mặt hàng')}
        <ChevronDown aria-hidden="true" className={styles.productPickerTrailing} size={14} />
      </button>
      <div
        className={styles.lineProductOptions}
        id={`purchase-product-menu-${lineId}`}
        onToggle={(event) => {
          const isOpen = event.currentTarget.matches(':popover-open');

          setOpenProductLineId((current) => (isOpen ? lineId : current === lineId ? '' : current));
        }}
        popover="auto"
      >
        {openProductLineId === lineId ? (
          <>
            {products.isError ? (
              <small>Không tải được danh sách mặt hàng.</small>
            ) : products.isFetching && !products.data ? (
              <small>Đang tải mặt hàng…</small>
            ) : !product && availableProducts.length === 0 ? (
              <small>Không còn mặt hàng để chọn.</small>
            ) : null}
            {product ? (
              <button
                aria-pressed="true"
                onClick={(event) =>
                  event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()
                }
                type="button"
              >
                <ProductPickerLabel product={product} />
                <Check aria-hidden="true" className={styles.productPickerTrailing} size={14} />
              </button>
            ) : null}
            {availableProducts.map((option) => (
              <button key={option.id} onClick={() => selectProduct(lineId, option)} type="button">
                <ProductPickerLabel product={option} />
              </button>
            ))}
          </>
        ) : null}
      </div>
    </div>
  );
  const totalPages = purchases.data?.meta.totalPages ?? 1;

  return (
    <ProtectedAuthShell
      description="Mua hàng từ nhà cung cấp và nhận hàng về kho"
      hidePageHeading
      title="Nhập hàng"
    >
      <main className={styles.page}>
        <div className={styles.heading}>
          <div>
            <nav className={styles.breadcrumb} aria-label="Đường dẫn">
              <Link href="/dashboard">Trang chủ</Link>
              <span aria-hidden="true">　›　</span>
              <span>Giao dịch</span>
              <span aria-hidden="true">　›　</span>
              <span aria-current="page">Nhập hàng</span>
            </nav>
            <h1>
              <WorkspacePageTitle title="Nhập hàng" />
            </h1>
            <p>Mua hàng từ nhà cung cấp và nhận hàng về kho</p>
          </div>
          {permissions.includes('purchases.write') ? (
            <Link className={styles.primary} href="/exchange/imports/new">
              <Plus size={16} /> Tạo mới
            </Link>
          ) : null}
        </div>

        <TableToolbar columns={columns} filtersClassName={styles.filters}>
          <form
            className={styles.search}
            onSubmit={(event) => {
              event.preventDefault();
              setPage(1);
              setKeyword(keywordInput.trim());
            }}
          >
            <Search size={16} />
            <input
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="Tìm nguồn hàng, mã đơn..."
            />
          </form>
          <select
            value={status}
            onChange={(event) => {
              setPage(1);
              setStatus(event.target.value);
            }}
          >
            {statuses.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <select
            value={supplierId}
            onChange={(event) => {
              setPage(1);
              setSupplierId(event.target.value);
            }}
          >
            <option value="">Tất cả nơi gửi</option>
            {(suppliers.data?.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {label(item)}
              </option>
            ))}
          </select>
          <select
            disabled={Boolean(warehouseScope)}
            value={activeWarehouseId}
            onChange={(event) => {
              setPage(1);
              setWarehouseId(event.target.value);
            }}
          >
            <option value="">Tất cả nơi nhận</option>
            {(warehouses.data?.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {label(item)}
              </option>
            ))}
          </select>
        </TableToolbar>

        {purchases.isError ? <p className={styles.error}>{purchases.error.message}</p> : null}
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th className={styles.checkColumn}></th>
                <th {...columns.cell('code')}>{columns.label('code')}</th>
                <th {...columns.cell('type')}>{columns.label('type')}</th>
                <th {...columns.cell('source')}>{columns.label('source')}</th>
                <th {...columns.cell('destination')}>{columns.label('destination')}</th>
                <th {...columns.cell('products')}>{columns.label('products')}</th>
                <th {...columns.cell('value')}>{columns.label('value')}</th>
                <th {...columns.cell('creator')}>{columns.label('creator')}</th>
                <th {...columns.cell('phone')}>{columns.label('phone')}</th>
                <th {...columns.cell('createdAt')}>{columns.label('createdAt')}</th>
                <th {...columns.cell('status')}>{columns.label('status')}</th>
                <th className={styles.expandColumn}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((purchase) => {
                const isOpen = expanded === purchase.id;
                const isOwnPurchase = Boolean(user && purchase.createdBy === user.id);
                const creatorName = purchase.createdByName || (isOwnPurchase && user?.fullName);
                const statusLabel =
                  statuses.find((item) => item.value === purchase.status)?.label ??
                  String(purchase.status);

                return (
                  <Fragment key={purchase.id}>
                    <DetailTableRow
                      aria-expanded={isOpen}
                      className={isOpen ? styles.activeRow : ''}
                      onOpen={
                        update.isPending
                          ? undefined
                          : () => {
                              if (!isOpen && expanded !== purchase.id) {
                                setDraftLines([]);
                                setRemovedLineIds([]);
                                update.reset();
                                setActiveDraftLineId('');
                                setOpenProductLineId('');
                                setEditing({});
                                setItemSearch('');
                              }

                              setExpanded(isOpen ? '' : purchase.id);
                              setReceiving(false);
                            }
                      }
                      tabIndex={0}
                    >
                      <td className={styles.checkColumn}>
                        <input
                          aria-label={`Chọn phiếu ${String(purchase.code ?? '')}`}
                          checked={selectedPurchases.includes(String(purchase.id))}
                          onChange={(event) => {
                            setSelectedPurchases((current) =>
                              event.target.checked
                                ? [...current, String(purchase.id)]
                                : current.filter((id) => id !== String(purchase.id)),
                            );
                          }}
                          onClick={(event) => event.stopPropagation()}
                          type="checkbox"
                        />
                      </td>
                      <td {...columns.cell('code')}>{String(purchase.code ?? '—')}</td>
                      <td {...columns.cell('type')}>
                        <span className={styles.kind}>Nhập hàng</span>
                      </td>
                      <td {...columns.cell('source')}>
                        {label(supplierById.get(String(purchase.supplierId)))}
                      </td>
                      <td {...columns.cell('destination')}>
                        {label(warehouseById.get(String(purchase.warehouseId)))}
                      </td>
                      <td {...columns.cell('products')}>
                        {Number(purchase.itemCount ?? 0)} mặt hàng
                      </td>
                      <td {...columns.cell('value')}>{money(purchase.totalAmount)}</td>
                      <td {...columns.cell('creator')}>{String(creatorName || '—')}</td>
                      <td {...columns.cell('phone')}>
                        {String(purchase.createdByPhone || (isOwnPurchase && user?.phone) || '—')}
                      </td>
                      <td {...columns.cell('createdAt')}>
                        {new Date(String(purchase.createdAt)).toLocaleDateString('vi-VN')}
                      </td>
                      <td {...columns.cell('status')}>
                        <div className={styles.statusCell}>
                          <span
                            className={`${styles.status} ${styles[`status_${String(purchase.status)}`]}`}
                          >
                            {statusLabel}
                          </span>
                          {purchase.note ? (
                            <span className={styles.noteBadge}>▤ Ghi chú</span>
                          ) : null}
                        </div>
                      </td>
                      <td className={styles.expandColumn}>
                        {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </td>
                    </DetailTableRow>
                    {isOpen ? (
                      <tr>
                        <td colSpan={columns.span(2)} className={styles.detailCell}>
                          {detail.isPending ? <p>Đang tải chi tiết...</p> : null}
                          {detail.isError ? (
                            <p className={styles.error}>{detail.error.message}</p>
                          ) : null}
                          {update.isError ? (
                            <p className={styles.error}>{update.error.message}</p>
                          ) : null}
                          {detail.data ? (
                            <section className={styles.detail} inert={update.isPending}>
                              <div className={styles.viewing}>
                                <span>Đang xem</span>
                                <strong>#{String(detail.data.code ?? '').slice(-6)}</strong>
                                <span
                                  className={`${styles.status} ${styles[`status_${String(detail.data.status)}`]}`}
                                >
                                  {statusLabel}
                                </span>
                              </div>
                              <div className={styles.detailHeading}>
                                <h2>
                                  Nhập từ {label(supplierById.get(String(detail.data.supplierId)))}
                                </h2>
                                <p>
                                  Nơi nhận:{' '}
                                  {label(warehouseById.get(String(detail.data.warehouseId)))}
                                  {warehouseById.get(String(detail.data.warehouseId))?.branchId
                                    ? ' · Chi nhánh'
                                    : ' · Kho'}
                                </p>
                              </div>
                              <div className={styles.meta}>
                                <span>
                                  <Building2 size={14} /> Nhà cung cấp
                                  <strong>
                                    {label(supplierById.get(String(detail.data.supplierId)))}
                                  </strong>
                                </span>
                                <span>
                                  <Warehouse size={14} /> Nơi nhận
                                  <strong>
                                    {label(warehouseById.get(String(detail.data.warehouseId)))}
                                  </strong>
                                </span>
                                <span>
                                  <UserRound size={14} /> Người tạo
                                  <strong>
                                    {[
                                      detail.data.createdByName || creatorName,
                                      detail.data.createdByPhone ||
                                        purchase.createdByPhone ||
                                        (isOwnPurchase && user?.phone),
                                    ]
                                      .filter(Boolean)
                                      .join(' · ') || '—'}
                                  </strong>
                                </span>
                                {detail.data.confirmedAt ? (
                                  <span>
                                    Xác nhận giao hàng
                                    <strong>{String(detail.data.confirmedByName ?? '—')}</strong>
                                    {new Date(String(detail.data.confirmedAt)).toLocaleString(
                                      'vi-VN',
                                    )}
                                  </span>
                                ) : null}
                                {detail.data.receivedAt ? (
                                  <span>
                                    Nhận hàng
                                    <strong>{String(detail.data.receivedByName ?? '—')}</strong>
                                    {new Date(String(detail.data.receivedAt)).toLocaleString(
                                      'vi-VN',
                                    )}
                                  </span>
                                ) : null}
                                <span>
                                  <CalendarDays size={14} /> Ngày tạo
                                  <strong>
                                    {new Date(String(detail.data.createdAt)).toLocaleString(
                                      'vi-VN',
                                    )}
                                  </strong>
                                </span>
                              </div>
                              <div className={styles.note}>
                                <span>Ghi chú đơn</span>
                                {String(detail.data.note || 'Không có ghi chú đơn')}
                              </div>
                              {detail.data.status === 'DRAFT' ? (
                                <div className={styles.productPicker}>
                                  <button
                                    className={styles.addEmpty}
                                    onClick={() => {
                                      const id = crypto.randomUUID();

                                      setDraftLines((current) => [
                                        ...current,
                                        {
                                          id,
                                          productId: '',
                                          quantity: '1',
                                          unitPrice: '',
                                          note: '',
                                        },
                                      ]);
                                      setActiveDraftLineId(id);
                                      setOpenProductLineId('');
                                      setItemSearch('');
                                      window.requestAnimationFrame(() =>
                                        document.getElementById('purchase-product-search')?.focus(),
                                      );
                                    }}
                                    type="button"
                                  >
                                    <Plus size={14} /> Thêm mặt hàng
                                  </button>
                                  <SearchList
                                    ariaLabel="Tìm mặt hàng"
                                    disabled={!activeDraftLineId || update.isPending}
                                    emptyMessage="Không tìm thấy hàng hóa phù hợp."
                                    inputId="purchase-product-search"
                                    items={availableProducts
                                      .filter((product) =>
                                        `${label(product)} ${product.sku ?? ''} ${product.code ?? ''}`
                                          .toLocaleLowerCase()
                                          .includes(itemSearch.trim().toLocaleLowerCase()),
                                      )
                                      .slice(0, 8)}
                                    onChange={setItemSearch}
                                    onSelect={(product) =>
                                      selectProduct(activeDraftLineId, product)
                                    }
                                    placeholder={
                                      activeDraftLineId
                                        ? 'Tìm hàng theo tên, mã, SKU...'
                                        : 'Bấm Thêm mặt hàng để tạo dòng mới'
                                    }
                                    renderItem={(product) => (
                                      <>
                                        <Package
                                          aria-hidden="true"
                                          size={16}
                                          className="shrink-0"
                                        />
                                        <span className="grid min-w-0 gap-0.5">
                                          <strong>{label(product)}</strong>
                                          <small className="text-muted">
                                            SKU: {String(product.sku ?? product.code ?? '—')} · Giá
                                            bán: {money(product.salePrice)}
                                          </small>
                                        </span>
                                      </>
                                    )}
                                    showResults={Boolean(activeDraftLineId && itemSearch.trim())}
                                    value={itemSearch}
                                  />
                                </div>
                              ) : null}
                              <div className={styles.itemsTable}>
                                <div
                                  className={`${styles.lineHeader} ${detail.data.status === 'DRAFT' ? styles.lineDraft : receiving || detail.data.status === 'COMPLETED' ? styles.lineWithReceipt : styles.lineTransit}`}
                                >
                                  <span>
                                    Hàng hóa
                                    {detail.data.status === 'DRAFT' ? <RequiredMark /> : null}
                                  </span>
                                  <span>
                                    SL đặt
                                    {detail.data.status === 'DRAFT' ? <RequiredMark /> : null}
                                  </span>
                                  {receiving || detail.data.status === 'COMPLETED' ? (
                                    <span>SL thực nhận{receiving ? <RequiredMark /> : null}</span>
                                  ) : null}
                                  <span>
                                    Giá nhập
                                    {detail.data.status === 'DRAFT' ? <RequiredMark /> : null}
                                  </span>
                                  <span>Thành tiền</span>
                                  <span>Ghi chú dòng</span>
                                </div>
                                {lines.map((line) => {
                                  const qty =
                                    received[line.id] ??
                                    String(line.receivedQuantity ?? line.quantity ?? 0);
                                  const receiptLimit = Math.min(
                                    Number.MAX_SAFE_INTEGER,
                                    Math.floor(Number(line.quantity)),
                                  );
                                  const lineEdit = {
                                    productId: String(line.productId),
                                    quantity: String(line.quantity),
                                    unitPrice: String(line.unitPrice),
                                    note: String(line.note ?? ''),
                                    ...editing[line.id],
                                  };
                                  const savedProduct = line.product as
                                    RetailRecord | null | undefined;
                                  const product =
                                    productById.get(lineEdit.productId) ??
                                    (lineEdit.productId === savedProduct?.id
                                      ? (savedProduct ?? undefined)
                                      : undefined);

                                  return (
                                    <div
                                      className={`${styles.line} ${detail.data.status === 'DRAFT' ? styles.lineDraft : receiving || detail.data.status === 'COMPLETED' ? styles.lineWithReceipt : styles.lineTransit}`}
                                      key={line.id}
                                    >
                                      {detail.data.status === 'DRAFT' ? (
                                        renderProductPicker(
                                          line.id,
                                          product,
                                          String(line.code ?? lineEdit.productId),
                                        )
                                      ) : (
                                        <div className="flex min-w-0 items-center gap-2">
                                          {product ? (
                                            <ProductPickerLabel product={product} />
                                          ) : (
                                            <CatalogItemLabel
                                              name={String(line.code ?? 'Hàng hóa')}
                                            />
                                          )}
                                        </div>
                                      )}
                                      {detail.data.status === 'DRAFT' ? (
                                        <QuantityInput
                                          aria-label="Số lượng đặt"
                                          aria-invalid={!isPositiveInteger(lineEdit.quantity)}
                                          min="1"
                                          step="1"

                                          value={lineEdit.quantity}
                                          onValueChange={(value) =>
                                            setEditing((current) => ({
                                              ...current,
                                              [line.id]: {
                                                ...current[line.id],
                                                quantity: value,
                                                unitPrice:
                                                  current[line.id]?.unitPrice ??
                                                  String(line.unitPrice),
                                                note:
                                                  current[line.id]?.note ?? String(line.note ?? ''),
                                              },
                                            }))
                                          }
                                        />
                                      ) : (
                                        <span>{String(line.quantity)}</span>
                                      )}
                                      {receiving ? (
                                        <QuantityInput
                                          aria-invalid={
                                            !isPositiveInteger(qty) || Number(qty) > receiptLimit
                                          }
                                          aria-label="Số lượng thực nhận"
                                          digitsOnly
                                          disabled={action.isPending}
                                          max={receiptLimit}
                                          min="1"
                                          value={qty}
                                          onValueChange={(value) =>
                                            setReceived((current) => ({
                                              ...current,
                                              [line.id]: value,
                                            }))
                                          }
                                        />
                                      ) : null}
                                      {!receiving && detail.data.status === 'COMPLETED' ? (
                                        <span>
                                          {String(line.receivedQuantity ?? line.quantity)}
                                        </span>
                                      ) : null}
                                      {detail.data.status === 'DRAFT' ? (
                                        <MoneyInput
                                          aria-label="Giá nhập"
                                          value={lineEdit.unitPrice}
                                          onValueChange={(rawValue) =>
                                            setEditing((current) => ({
                                              ...current,
                                              [line.id]: {
                                                ...current[line.id],
                                                quantity:
                                                  current[line.id]?.quantity ??
                                                  String(line.quantity),
                                                unitPrice: rawValue,
                                                note:
                                                  current[line.id]?.note ?? String(line.note ?? ''),
                                              },
                                            }))
                                          }
                                        />
                                      ) : (
                                        <span>{money(line.unitPrice)}</span>
                                      )}
                                      <strong>
                                        {money(
                                          lineEdit.productId !== line.productId
                                            ? Number(lineEdit.quantity) *
                                                Number(lineEdit.unitPrice) *
                                                (1 + Number(product?.taxRate ?? 0) / 100)
                                            : line.lineTotal,
                                        )}
                                      </strong>
                                      {detail.data.status === 'DRAFT' ? (
                                        <input
                                          aria-label="Ghi chú dòng"
                                          onChange={(event) =>
                                            setEditing((current) => ({
                                              ...current,
                                              [line.id]: {
                                                ...current[line.id],
                                                quantity:
                                                  current[line.id]?.quantity ??
                                                  String(line.quantity),
                                                unitPrice:
                                                  current[line.id]?.unitPrice ??
                                                  String(line.unitPrice),
                                                note: event.target.value,
                                              },
                                            }))
                                          }
                                          placeholder="Tùy chọn"
                                          value={lineEdit.note}
                                        />
                                      ) : (
                                        <span className={styles.lineNote}>
                                          {String(line.note || 'Không có')}
                                        </span>
                                      )}
                                      {detail.data.status === 'DRAFT' ? (
                                        <span className={styles.lineActions}>
                                          <button
                                            className={styles.iconButton}
                                            aria-label="Xóa dòng"
                                            disabled={itemCount <= 1}
                                            title={
                                              itemCount <= 1
                                                ? 'Phiếu nhập phải có ít nhất một mặt hàng'
                                                : 'Xóa mặt hàng'
                                            }
                                            onClick={() => {
                                              setRemovedLineIds((current) => [...current, line.id]);
                                              setActiveDraftLineId((current) =>
                                                current === line.id ? '' : current,
                                              );
                                              setOpenProductLineId((current) =>
                                                current === line.id ? '' : current,
                                              );
                                            }}
                                            type="button"
                                          >
                                            <Trash2 size={16} />
                                          </button>
                                        </span>
                                      ) : null}
                                    </div>
                                  );
                                })}
                                {draftLines.map((line) => {
                                  const product = productById.get(line.productId);

                                  return (
                                    <div
                                      className={`${styles.line} ${styles.lineDraft} ${styles.newLine}`}
                                      key={line.id}
                                    >
                                      {renderProductPicker(line.id, product)}
                                      <QuantityInput
                                        aria-label="Số lượng đặt"
                                        aria-invalid={!isPositiveInteger(line.quantity)}
                                        min="1"
                                        onValueChange={(value) =>
                                          setDraftLines((current) =>
                                            current.map((draft) =>
                                              draft.id === line.id
                                                ? { ...draft, quantity: value }
                                                : draft,
                                            ),
                                          )
                                        }
                                        step="1"

                                        value={line.quantity}
                                      />
                                      <MoneyInput
                                        aria-label="Giá nhập"
                                        onValueChange={(rawValue) =>
                                          setDraftLines((current) =>
                                            current.map((draft) =>
                                              draft.id === line.id
                                                ? { ...draft, unitPrice: rawValue }
                                                : draft,
                                            ),
                                          )
                                        }
                                        value={line.unitPrice}
                                      />
                                      <strong>
                                        {money(Number(line.quantity) * Number(line.unitPrice))}
                                      </strong>
                                      <input
                                        aria-label="Ghi chú dòng"
                                        onChange={(event) =>
                                          setDraftLines((current) =>
                                            current.map((draft) =>
                                              draft.id === line.id
                                                ? { ...draft, note: event.target.value }
                                                : draft,
                                            ),
                                          )
                                        }
                                        placeholder="Tùy chọn"
                                        value={line.note}
                                      />
                                      <span className={styles.lineActions}>
                                        <button
                                          aria-label="Xóa dòng mới"
                                          className={styles.iconButton}
                                          disabled={Boolean(line.productId) && itemCount <= 1}
                                          onClick={() => {
                                            setDraftLines((current) =>
                                              current.filter((draft) => draft.id !== line.id),
                                            );
                                            setActiveDraftLineId((current) =>
                                              current === line.id ? '' : current,
                                            );
                                            setOpenProductLineId((current) =>
                                              current === line.id ? '' : current,
                                            );
                                          }}
                                          type="button"
                                        >
                                          <Trash2 size={16} />
                                        </button>
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              <div className={styles.total}>
                                Giá trị đặt hàng <strong>{money(detail.data.totalAmount)}</strong>
                              </div>
                              {detail.data.status === 'COMPLETED' ? (
                                <div className={styles.total}>
                                  Giá trị thực nhận{' '}
                                  <strong>
                                    {detail.data.receivedAmount == null
                                      ? '—'
                                      : money(detail.data.receivedAmount)}
                                  </strong>
                                </div>
                              ) : null}
                              <div className={styles.actions}>
                                {detail.data.status === 'DRAFT' ? (
                                  <button
                                    className={`${styles.primary} ${styles.updateAction}`}
                                    disabled={
                                      update.isPending ||
                                      lines.length + draftLines.length === 0 ||
                                      lines.some(
                                        (line) =>
                                          !isPositiveInteger(
                                            editing[line.id]?.quantity ?? String(line.quantity),
                                          ),
                                      ) ||
                                      draftLines.some(
                                        (line) =>
                                          !line.productId ||
                                          !isPositiveInteger(line.quantity) ||
                                          Number(line.unitPrice) <= 0,
                                      )
                                    }
                                    onClick={() => {
                                      const input = {
                                        removedCount: removedLineIds.length,
                                        id: expanded,
                                        body: {
                                          items: [
                                            ...lines.map((line) => {
                                              const productId =
                                                editing[line.id]?.productId ?? line.productId;
                                              const productChanged = productId !== line.productId;

                                              return {
                                                productId,
                                                quantity:
                                                  editing[line.id]?.quantity ??
                                                  String(line.quantity),
                                                unitPrice:
                                                  editing[line.id]?.unitPrice ??
                                                  String(line.unitPrice),
                                                discountAmount: productChanged
                                                  ? undefined
                                                  : line.discountAmount,
                                                taxRate: productChanged ? undefined : line.taxRate,
                                                note: editing[line.id]?.note ?? line.note ?? null,
                                              };
                                            }),
                                            ...draftLines.map((line) => ({
                                              productId: line.productId,
                                              quantity: line.quantity,
                                              unitPrice: line.unitPrice,
                                              note: line.note || null,
                                            })),
                                          ],
                                        },
                                      };

                                      if (input.removedCount) {
                                        confirmAction({
                                          title: 'Xóa dòng hàng khỏi phiếu nhập?',
                                          description: `Khi lưu, ${input.removedCount} dòng hàng sẽ bị xóa khỏi phiếu nhập.`,
                                          confirmLabel: 'Lưu và xóa dòng',
                                          onConfirm: () => update.mutateAsync(input),
                                        });

                                        return;
                                      }

                                      update.mutate(input);
                                    }}
                                    type="button"
                                  >
                                    Cập nhật phiếu
                                  </button>
                                ) : null}
                              </div>
                              {detail.data.status === 'DRAFT' &&
                              permissions.includes('purchases.confirm') ? (
                                <div className={styles.stateActions}>
                                  <button
                                    className={styles.primary}
                                    disabled={
                                      action.isPending ||
                                      update.isPending ||
                                      lines.length === 0 ||
                                      hasPendingEdits
                                    }
                                    title={
                                      hasPendingEdits
                                        ? 'Bấm Cập nhật phiếu trước khi giao hàng'
                                        : undefined
                                    }
                                    onClick={() => action.mutate({ id: expanded, step: 'confirm' })}
                                  >
                                    <CircleCheck size={15} /> Giao hàng
                                  </button>
                                  {permissions.includes('purchases.cancel') ? (
                                    <button
                                      className={styles.secondary}
                                      disabled={action.isPending}
                                      onClick={() =>
                                        action.mutate({ id: expanded, step: 'cancel' })
                                      }
                                    >
                                      Hủy đơn
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                              {detail.data.status === 'IN_TRANSIT' && !receiving ? (
                                <div className={styles.stateActions}>
                                  {permissions.includes('purchases.complete') ? (
                                    <button
                                      className={styles.primary}
                                      onClick={() => {
                                        action.reset();
                                        setReceiving(true);
                                        setReceived(
                                          Object.fromEntries(
                                            lines.map((line) => [line.id, String(line.quantity)]),
                                          ),
                                        );
                                      }}
                                    >
                                      <Package size={15} /> Nhận hàng
                                    </button>
                                  ) : null}
                                  {permissions.includes('purchases.cancel') ? (
                                    <button
                                      className={styles.secondary}
                                      disabled={action.isPending}
                                      onClick={() =>
                                        action.mutate({ id: expanded, step: 'cancel' })
                                      }
                                    >
                                      Hủy đơn
                                    </button>
                                  ) : null}
                                </div>
                              ) : null}
                              {receiving ? (
                                <div className={styles.confirmReceipt}>
                                  <strong>Chốt số lượng thực nhận</strong>
                                  <span>
                                    {hasShortReceipt
                                      ? 'Phiếu sẽ đóng theo số lượng thực nhận. Số lượng còn thiếu sẽ không được nhập kho hoặc tính vào công nợ.'
                                      : 'Phiếu sẽ đóng sau khi nhận hàng.'}
                                  </span>
                                  {!canConfirmReceipt ? (
                                    <span className={styles.error}>
                                      Số lượng thực nhận phải là số nguyên từ 1 đến số lượng đặt.
                                    </span>
                                  ) : null}
                                  {action.isError ? (
                                    <span className={styles.error} role="alert">
                                      {action.error.message}
                                    </span>
                                  ) : null}
                                  <div>
                                    <button
                                      className={styles.primary}
                                      disabled={action.isPending || !canConfirmReceipt}
                                      onClick={() => {
                                        const receipt = {
                                          id: expanded,
                                          step: 'complete' as const,
                                          body: { items: receiptItems },
                                        };

                                        if (hasShortReceipt) {
                                          confirmAction({
                                            title: 'Chốt phiếu nhập thiếu hàng?',
                                            description:
                                              'Tồn kho và công nợ sẽ cập nhật theo số lượng thực nhận. Phiếu sẽ được đóng ngay sau khi xác nhận.',
                                            confirmLabel: 'Nhận hàng và chốt phiếu',
                                            onConfirm: () => action.mutateAsync(receipt),
                                          });

                                          return;
                                        }

                                        action.mutate(receipt);
                                      }}
                                    >
                                      Nhận hàng và chốt phiếu
                                    </button>
                                    <button
                                      className={styles.secondary}
                                      onClick={() => setReceiving(false)}
                                    >
                                      Đóng
                                    </button>
                                  </div>
                                </div>
                              ) : null}
                            </section>
                          ) : null}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
          {!rows.length && !purchases.isPending ? (
            <p className={styles.empty}>Chưa có đơn nhập hàng.</p>
          ) : null}
        </div>
        <PaginationFooter
          isLoading={purchases.isFetching}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          page={page}
          pageSize={pageSize}
          setPage={setPage}
          showRange
          total={purchases.data?.meta.total ?? 0}
          totalLabel="đơn nhập"
          totalPages={totalPages}
        />
      </main>
    </ProtectedAuthShell>
  );
}
