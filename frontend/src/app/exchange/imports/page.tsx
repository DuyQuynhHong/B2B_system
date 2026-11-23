'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  Check,
  CreditCard,
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Funnel,
  ImageIcon,
  Package,
  Plus,
  Search,
  Trash2,
  UserRound,
  Warehouse,
} from 'lucide-react';
import Link from 'next/link';
import { Fragment, useEffect, useState } from 'react';

import { Toast } from '@/components/ui/toast';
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
    <>
      <ImageIcon aria-hidden="true" className={styles.productThumb} size={16} />
      <span className={styles.productPickerLabel}>
        <strong>{label(product)}</strong>
        <small>
          SKU: {String(product.sku ?? product.code ?? '—')} · Giá bán:{' '}
          {money(product.salePrice ?? product.sellingPrice)}
        </small>
      </span>
    </>
  );
}

export default function ExchangeImportsPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const permissions = user?.permissions ?? [];
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [page, setPage] = useState(1);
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
  const [ledgerSupplierId, setLedgerSupplierId] = useState('');
  const [ledgerType, setLedgerType] = useState('');
  const [payOpen, setPayOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentBranchId, setPaymentBranchId] = useState('');
  const [paymentNote, setPaymentNote] = useState('');
  const [toast, setToast] = useState('');

  const purchases = useQuery({
    queryKey: ['purchases', user?.businessId, page, keyword, status, supplierId, warehouseId],
    queryFn: () =>
      listResource('purchases', {
        page,
        limit: 10,
        keyword,
        status: status || undefined,
        supplierId: supplierId || undefined,
        warehouseId: warehouseId || undefined,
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
  const branches = useQuery({
    queryKey: ['lookup', 'branches', user?.businessId],
    queryFn: () => listResource('branches', { limit: 100 }),
    enabled: Boolean(ledgerSupplierId),
  });
  const ledger = useQuery({
    queryKey: ['supplier-ledger', ledgerSupplierId, ledgerType],
    queryFn: () =>
      getResource<{ data: RetailRecord[]; meta: { total: number }; currentDebt: string }>(
        `/suppliers/${encodeURIComponent(ledgerSupplierId)}/ledger?limit=10${ledgerType ? `&type=${ledgerType}` : ''}`,
      ),
    enabled: Boolean(ledgerSupplierId),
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
      setReceiving(false);
      setToast(
        variables.step === 'complete'
          ? 'Xác nhận nhận hàng thành công.'
          : 'Đã cập nhật phiếu nhập.',
      );
    },
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: unknown }) =>
      updateResourceAction(`/purchases/${encodeURIComponent(id)}`, body),
    onSuccess: async () => {
      await refresh();
      setDraftLines([]);
      setRemovedLineIds([]);
      setActiveDraftLineId('');
      setOpenProductLineId('');
      setEditing({});
      setItemSearch('');
      setToast('Cập nhật phiếu nhập thành công.');
    },
  });
  const pay = useMutation({
    mutationFn: () =>
      postResourceAction(`/suppliers/${encodeURIComponent(ledgerSupplierId)}/payments`, {
        branchId: paymentBranchId,
        amount: paymentAmount,
        note: paymentNote || undefined,
        idempotencyKey: crypto.randomUUID(),
      }),
    onSuccess: async () => {
      setPayOpen(false);
      setPaymentAmount('');
      await client.invalidateQueries({ queryKey: ['supplier-ledger', ledgerSupplierId] });
      setToast('Thanh toán công nợ thành công.');
    },
  });

  const rows = purchases.data?.data ?? [];
  const supplierById = new Map((suppliers.data?.data ?? []).map((item) => [item.id, item]));
  const warehouseById = new Map((warehouses.data?.data ?? []).map((item) => [item.id, item]));
  const productById = new Map((products.data ?? []).map((item) => [item.id, item]));
  const savedLines = Array.isArray(detail.data?.items) ? (detail.data.items as RetailRecord[]) : [];
  const lines = savedLines.filter((line) => !removedLineIds.includes(line.id));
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
            <div className={styles.breadcrumb}>Trang chủ　›　Giao dịch　›　Nhập hàng</div>
            <h1>Nhập hàng</h1>
            <p>Mua hàng từ nhà cung cấp và nhận hàng về kho</p>
          </div>
          {permissions.includes('purchases.write') ? (
            <Link className={styles.primary} href="/exchange/imports/new">
              <Plus size={16} /> Tạo mới
            </Link>
          ) : null}
        </div>

        <div className={styles.filters}>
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
            value={warehouseId}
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
          <button className={styles.filterButton} aria-label="Bộ lọc nâng cao" type="button">
            <Funnel size={16} />
          </button>
        </div>

        {purchases.isError ? <p className={styles.error}>{purchases.error.message}</p> : null}
        <div className={styles.tableScroll}>
          <table>
            <thead>
              <tr>
                <th className={styles.checkColumn}></th>
                <th>Mã đơn</th>
                <th>Loại</th>
                <th>Nguồn hàng</th>
                <th>Kho nhận</th>
                <th>Số mặt hàng</th>
                <th>Giá trị</th>
                <th>Người tạo</th>
                <th>SĐT người tạo</th>
                <th>Ngày tạo</th>
                <th>Trạng thái</th>
                <th className={styles.expandColumn}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((purchase) => {
                const isOpen = expanded === purchase.id;
                const isOwnPurchase = Boolean(user && purchase.createdBy === user.id);
                const creatorName = purchase.createdByName || (isOwnPurchase && user?.fullName);
                const creatorUsername =
                  purchase.createdByUsername || (isOwnPurchase && user?.username);
                const statusLabel =
                  statuses.find((item) => item.value === purchase.status)?.label ??
                  String(purchase.status);

                return (
                  <Fragment key={purchase.id}>
                    <tr
                      className={isOpen ? styles.activeRow : ''}
                      onClick={() => {
                        if (update.isPending) {
                          return;
                        }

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
                      }}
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
                      <td>{String(purchase.code ?? '—')}</td>
                      <td>
                        <span className={styles.kind}>Nhập hàng</span>
                      </td>
                      <td>{label(supplierById.get(String(purchase.supplierId)))}</td>
                      <td>{label(warehouseById.get(String(purchase.warehouseId)))}</td>
                      <td>{Number(purchase.itemCount ?? 0)} mặt hàng</td>
                      <td>{money(purchase.totalAmount)}</td>
                      <td>{String(creatorName || '—')}</td>
                      <td>{String(purchase.createdByPhone || '—')}</td>
                      <td>{new Date(String(purchase.createdAt)).toLocaleDateString('vi-VN')}</td>
                      <td>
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
                    </tr>
                    {isOpen ? (
                      <tr>
                        <td colSpan={12} className={styles.detailCell}>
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
                                  {label(warehouseById.get(String(detail.data.warehouseId)))} · Kho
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
                                      detail.data.createdByUsername || creatorUsername,
                                    ]
                                      .filter(Boolean)
                                      .join(' - ') || '—'}
                                  </strong>
                                </span>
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
                                  <div className={styles.productSearch}>
                                    <Search size={15} />
                                    <input
                                      id="purchase-product-search"
                                      aria-label="Tìm mặt hàng"
                                      disabled={!activeDraftLineId}
                                      onChange={(event) => setItemSearch(event.target.value)}
                                      placeholder={
                                        activeDraftLineId
                                          ? 'Tìm hàng theo tên, mã, SKU...'
                                          : 'Bấm Thêm mặt hàng để tạo dòng mới'
                                      }
                                      value={itemSearch}
                                    />
                                  </div>
                                  {activeDraftLineId && itemSearch.trim() ? (
                                    <div className={styles.productResults}>
                                      {availableProducts
                                        .filter((product) => {
                                          const query = itemSearch.trim().toLocaleLowerCase();

                                          return `${label(product)} ${product.sku ?? ''} ${product.code ?? ''}`
                                            .toLocaleLowerCase()
                                            .includes(query);
                                        })
                                        .slice(0, 8)
                                        .map((product) => (
                                          <button
                                            key={product.id}
                                            disabled={update.isPending}
                                            onClick={() =>
                                              selectProduct(activeDraftLineId, product)
                                            }
                                            type="button"
                                          >
                                            <Package size={16} />
                                            <span>
                                              <strong>{label(product)}</strong>
                                              <small>
                                                SKU: {String(product.sku ?? product.code ?? '—')} ·
                                                Giá bán: {money(product.salePrice)}
                                              </small>
                                            </span>
                                          </button>
                                        ))}
                                    </div>
                                  ) : null}
                                </div>
                              ) : null}
                              <div className={styles.itemsTable}>
                                <div
                                  className={`${styles.lineHeader} ${detail.data.status === 'DRAFT' ? styles.lineDraft : receiving || detail.data.status === 'COMPLETED' ? styles.lineWithReceipt : styles.lineTransit}`}
                                >
                                  <span>Hàng hóa</span>
                                  <span>SL đặt</span>
                                  {receiving || detail.data.status === 'COMPLETED' ? (
                                    <span>SL thực nhận</span>
                                  ) : null}
                                  <span>Giá nhập</span>
                                  <span>Thành tiền</span>
                                  <span>Ghi chú dòng</span>
                                </div>
                                {lines.map((line) => {
                                  const qty =
                                    received[line.id] ??
                                    String(line.receivedQuantity ?? line.quantity ?? 0);
                                  const lineEdit = {
                                    productId: String(line.productId),
                                    quantity: String(line.quantity),
                                    unitPrice: String(line.unitPrice),
                                    note: String(line.note ?? ''),
                                    ...editing[line.id],
                                  };
                                  const product = productById.get(lineEdit.productId);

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
                                        <div>
                                          <strong>{label(product)}</strong>
                                          <small>
                                            SKU: {String(product?.sku ?? product?.code ?? '—')}
                                          </small>
                                        </div>
                                      )}
                                      {detail.data.status === 'DRAFT' ? (
                                        <input
                                          aria-label="Số lượng đặt"
                                          aria-invalid={!isPositiveInteger(lineEdit.quantity)}
                                          min="1"
                                          step="1"
                                          type="number"
                                          value={lineEdit.quantity}
                                          onChange={(event) =>
                                            setEditing((current) => ({
                                              ...current,
                                              [line.id]: {
                                                ...current[line.id],
                                                quantity: event.target.value,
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
                                        <input
                                          aria-label="Số lượng thực nhận"
                                          min="0"
                                          step="0.001"
                                          type="number"
                                          value={qty}
                                          onChange={(event) =>
                                            setReceived((current) => ({
                                              ...current,
                                              [line.id]: event.target.value,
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
                                        <input
                                          aria-label="Giá nhập"
                                          min="0"
                                          type="number"
                                          value={lineEdit.unitPrice}
                                          onChange={(event) =>
                                            setEditing((current) => ({
                                              ...current,
                                              [line.id]: {
                                                ...current[line.id],
                                                quantity:
                                                  current[line.id]?.quantity ??
                                                  String(line.quantity),
                                                unitPrice: event.target.value,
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
                                      <input
                                        aria-label="Số lượng đặt"
                                        aria-invalid={!isPositiveInteger(line.quantity)}
                                        min="1"
                                        onChange={(event) =>
                                          setDraftLines((current) =>
                                            current.map((draft) =>
                                              draft.id === line.id
                                                ? { ...draft, quantity: event.target.value }
                                                : draft,
                                            ),
                                          )
                                        }
                                        step="1"
                                        type="number"
                                        value={line.quantity}
                                      />
                                      <input
                                        aria-label="Giá nhập"
                                        min="0"
                                        onChange={(event) =>
                                          setDraftLines((current) =>
                                            current.map((draft) =>
                                              draft.id === line.id
                                                ? { ...draft, unitPrice: event.target.value }
                                                : draft,
                                            ),
                                          )
                                        }
                                        type="number"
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
                                Tổng giá trị đơn <strong>{money(detail.data.totalAmount)}</strong>
                              </div>
                              <div className={styles.actions}>
                                {detail.data.status === 'COMPLETED' && detail.data.supplierId ? (
                                  <button
                                    className={styles.secondary}
                                    onClick={() =>
                                      setLedgerSupplierId(String(detail.data.supplierId))
                                    }
                                  >
                                    Sổ công nợ
                                  </button>
                                ) : null}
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
                                    onClick={() =>
                                      update.mutate({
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
                                      })
                                    }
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
                                  <button
                                    className={styles.primary}
                                    onClick={() => {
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
                                  <strong>Xác nhận nhận hàng</strong>
                                  <div>
                                    <button
                                      className={styles.primary}
                                      disabled={action.isPending}
                                      onClick={() =>
                                        action.mutate({
                                          id: expanded,
                                          step: 'complete',
                                          body: {
                                            items: lines.map((line) => ({
                                              itemId: line.id,
                                              quantity: received[line.id] ?? String(line.quantity),
                                            })),
                                          },
                                        })
                                      }
                                    >
                                      Xác nhận nhận hàng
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
        <footer className={styles.pagination}>
          <span>
            Hiển thị {rows.length ? (page - 1) * 10 + 1 : 0}–{(page - 1) * 10 + rows.length} /{' '}
            {purchases.data?.meta.total ?? 0} đơn nhập
          </span>
          <div>
            <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Trước
            </button>
            <b>
              Trang {page}/{totalPages}
            </b>
            <button disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
              Tiếp
            </button>
          </div>
        </footer>
      </main>
      {ledgerSupplierId ? (
        <div
          className={styles.overlay}
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setLedgerSupplierId('');
            }
          }}
        >
          <section className={styles.ledger} aria-label="Sổ công nợ nhà cung cấp">
            <button
              className={styles.close}
              onClick={() => setLedgerSupplierId('')}
              aria-label="Đóng"
            >
              ×
            </button>
            <h2>Sổ công nợ - {label(supplierById.get(ledgerSupplierId))}</h2>
            <p>Mỗi lần công nợ đổi là một dòng ghi thêm, không sửa được. Mới nhất ở trên.</p>
            <div className={styles.ledgerSummary}>
              <span>
                Công nợ hiện tại: <b>{money(ledger.data?.currentDebt)}</b>
              </span>
              <select value={ledgerType} onChange={(event) => setLedgerType(event.target.value)}>
                <option value="">Tất cả loại</option>
                <option value="OPENING">Số dư đầu</option>
                <option value="PURCHASE">Phát sinh nợ</option>
                <option value="PAYMENT">Thanh toán</option>
              </select>
            </div>
            <div className={styles.ledgerTable}>
              <div className={styles.ledgerRow}>
                <b>Thời gian</b>
                <b>Loại</b>
                <b>Số tiền</b>
                <b>Dư sau</b>
                <b>Chứng từ</b>
              </div>
              {(ledger.data?.data ?? []).map((entry) => (
                <div className={styles.ledgerRow} key={entry.id}>
                  <span>{new Date(String(entry.createdAt)).toLocaleString('vi-VN')}</span>
                  <span>
                    {entry.type === 'PURCHASE'
                      ? 'Phát sinh nợ'
                      : entry.type === 'PAYMENT'
                        ? 'Thanh toán'
                        : 'Số dư đầu'}
                  </span>
                  <strong
                    className={entry.type === 'PAYMENT' ? styles.paymentAmount : styles.debtAmount}
                  >
                    {money(entry.amount)}
                  </strong>
                  <span>{money(entry.balanceAfter)}</span>
                  <span>{String(entry.referenceType ?? '—')}</span>
                </div>
              ))}
            </div>
            <div className={styles.actions}>
              <button
                className={styles.primary}
                disabled={Number(ledger.data?.currentDebt ?? 0) <= 0}
                onClick={() => {
                  setPaymentAmount(String(ledger.data?.currentDebt ?? ''));
                  setPayOpen(true);
                }}
              >
                Thanh toán công nợ
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {payOpen ? (
        <div className={styles.overlay}>
          <section className={styles.payment} aria-label="Thanh toán công nợ">
            <button className={styles.close} onClick={() => setPayOpen(false)} aria-label="Đóng">
              ×
            </button>
            <h2>Thanh toán công nợ</h2>
            <p>Thanh toán công nợ bằng tiền mặt cho nhà cung cấp</p>
            <div className={styles.paymentSupplier}>
              <span>
                Nhà cung cấp<strong>{label(supplierById.get(ledgerSupplierId))}</strong>
              </span>
              <span>
                Công nợ hiện tại<strong>{money(ledger.data?.currentDebt)}</strong>
              </span>
            </div>
            <label>
              Số tiền thanh toán
              <input
                min="1"
                max={ledger.data?.currentDebt}
                type="number"
                value={paymentAmount}
                onChange={(event) => setPaymentAmount(event.target.value)}
              />
            </label>
            <div className={styles.shortcuts}>
              <button
                onClick={() => setPaymentAmount(String(Number(ledger.data?.currentDebt ?? 0) / 2))}
              >
                50%
              </button>
              <button onClick={() => setPaymentAmount(String(ledger.data?.currentDebt ?? '0'))}>
                Toàn bộ
              </button>
            </div>
            <div className={styles.paymentMethod}>
              <strong>Phương thức thanh toán</strong>
              <span>
                <CreditCard size={14} /> Tiền mặt
              </span>
            </div>
            <label>
              Trả từ két
              <select
                value={paymentBranchId}
                onChange={(event) => setPaymentBranchId(event.target.value)}
              >
                <option value="">Chọn két tiền mặt</option>
                {(branches.data?.data ?? []).map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    Két chi nhánh {label(branch)}
                  </option>
                ))}
              </select>
            </label>
            <small>Ghi nhận theo sổ quỹ chi nhánh hiện có.</small>
            <label>
              Ghi chú
              <textarea
                value={paymentNote}
                onChange={(event) => setPaymentNote(event.target.value)}
                placeholder="Ghi chú kèm theo thanh toán (tùy chọn)"
              />
            </label>
            {pay.isError ? <p className={styles.error}>{pay.error.message}</p> : null}
            <button
              className={styles.primary}
              disabled={
                !paymentBranchId ||
                Number(paymentAmount) <= 0 ||
                Number(paymentAmount) > Number(ledger.data?.currentDebt ?? 0) ||
                pay.isPending
              }
              onClick={() => pay.mutate()}
            >
              Xác nhận thanh toán
            </button>
          </section>
        </div>
      ) : null}
      {toast ? <Toast message={toast} onClose={() => setToast('')} /> : null}
    </ProtectedAuthShell>
  );
}
