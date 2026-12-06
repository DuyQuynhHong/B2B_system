'use client';

import { MoneyInput } from '@/components/ui/money-input';
import { SearchList } from '@/components/ui/search-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  ChevronRight,
  ClipboardList,
  PackageSearch,
  Plus,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';

import { QuantityInput } from '@/components/ui/quantity-input';
import { RequiredMark } from '@/components/ui/required-mark';
import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { Modal } from '@/components/ui/modal';
import { useAuthStore } from '@/features/auth/auth.store';
import { branchShippersQuery } from '@/features/workspace/delivery-shippers';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import {
  createResource,
  getResource,
  listResource,
  type RetailRecord,
} from '@/features/workspace/retail.api';
import { appRoutes } from '@/lib/routes';

type OrderLine = {
  product: RetailRecord;
  quantity: number;
};

type OrderDraft = {
  id: string;
  customerMode: 'NEW' | 'EXISTING';
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerGender: string;
  customerAddress: string;
  recipientIsCustomer: boolean;
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  branchId: string;
  warehouseId: string;
  locationManuallySet: boolean;
  assignedTo: string;
  responsibleId: string;
  sellerId: string;
  fulfillmentType: 'DELIVERY' | 'PICKUP';
  scheduledAt: string;
  shippingFee: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: string;
  depositMode: 'NONE' | 'PERCENTAGE' | 'AMOUNT';
  depositValue: string;
  depositMethod: string;
  note: string;
  items: OrderLine[];
};

const numberFormat = new Intl.NumberFormat('vi-VN');

function emptyDraft(id = 'draft-initial'): OrderDraft {
  return {
    id,
    customerMode: 'NEW',
    customerId: '',
    customerName: '',
    customerPhone: '',
    customerGender: 'MALE',
    customerAddress: '',
    recipientIsCustomer: true,
    recipientName: '',
    recipientPhone: '',
    deliveryAddress: '',
    branchId: '',
    warehouseId: '',
    locationManuallySet: false,
    assignedTo: '',
    responsibleId: '',
    sellerId: '',
    fulfillmentType: 'DELIVERY',
    scheduledAt: '',
    shippingFee: '0',
    discountType: 'FIXED_AMOUNT',
    discountValue: '0',
    depositMode: 'NONE',
    depositValue: '',
    depositMethod: 'CASH',
    note: '',
    items: [],
  };
}

function recordLabel(record: RetailRecord): string {
  return String(
    record.fullName ?? record.name ?? record.username ?? record.code ?? record.id ?? '—',
  );
}

function productCode(product: RetailRecord): string {
  return String(product.code ?? product.sku ?? product.barcode ?? '');
}

function money(value: number): string {
  return `${numberFormat.format(Math.max(0, Math.round(value)))} đ`;
}

function productPrice(product: RetailRecord): number {
  return Number(product.sellingPrice ?? 0);
}

function roundMoney(value: number): number {
  return Number(value.toFixed(4));
}

function inventoryQuantity(record: RetailRecord | undefined): number {
  return Number(record?.quantity ?? 0) - Number(record?.reservedQuantity ?? 0);
}

async function inventoryRows(scope: { branchId: string } | { warehouseId: string }) {
  const first = await listResource('inventory', { ...scope, limit: 100, page: 1 });
  const rows = [...first.data];

  for (let page = 2; page <= first.meta.totalPages; page += 1) {
    const next = await listResource('inventory', { ...scope, limit: 100, page });

    rows.push(...next.data);
  }

  return rows;
}

function validateOrderDraft(draft: OrderDraft): { field: string; message: string }[] {
  const isNewCustomer = draft.customerMode === 'NEW';
  const validationMessages: { field: string; message: string }[] = [];

  if (!draft.items.length) {
    validationMessages.push({ field: 'items', message: 'Thêm ít nhất một mặt hàng vào đơn.' });
  } else if (draft.items.some(({ quantity }) => !Number.isSafeInteger(quantity) || quantity < 1)) {
    validationMessages.push({ field: 'items', message: 'Số lượng phải là số nguyên dương.' });
  }

  if (isNewCustomer && draft.customerName.trim().length < 2) {
    validationMessages.push({
      field: 'customerName',
      message: 'Tên khách hàng phải có ít nhất 2 ký tự.',
    });
  }

  if (isNewCustomer && !/^\d{9,15}$/.test(draft.customerPhone.replace(/\D/g, ''))) {
    validationMessages.push({
      field: 'customerPhone',
      message: 'Số điện thoại hợp lệ phải từ 9 đến 15 chữ số.',
    });
  }

  if (!isNewCustomer && !draft.customerId) {
    validationMessages.push({ field: 'customer', message: 'Chọn khách hàng.' });
  }

  if (!draft.branchId) {
    validationMessages.push({ field: 'branchId', message: 'Chọn nơi bán (chi nhánh).' });
  }

  if (!draft.warehouseId) {
    validationMessages.push({ field: 'warehouseId', message: 'Chọn nguồn hàng (kho).' });
  }

  if (draft.fulfillmentType === 'DELIVERY') {
    if (!draft.deliveryAddress.trim()) {
      validationMessages.push({ field: 'deliveryAddress', message: 'Nhập địa chỉ giao hàng.' });
    }

    if (!draft.recipientIsCustomer) {
      if (draft.recipientName.trim().length < 2) {
        validationMessages.push({
          field: 'recipientName',
          message: 'Tên người nhận phải có ít nhất 2 ký tự.',
        });
      }

      if (!/^\d{9,15}$/.test(draft.recipientPhone.replace(/\D/g, ''))) {
        validationMessages.push({
          field: 'recipientPhone',
          message: 'Số điện thoại người nhận phải từ 9 đến 15 chữ số.',
        });
      }
    }
  }

  return validationMessages;
}

function FieldValidationMessage({ message }: { message?: string }) {
  if (!message) {
    return null;
  }

  return (
    <span className="order-field-error" role="alert">
      {message}
    </span>
  );
}

export default function CreateSalesOrderPage() {
  const client = useQueryClient();
  const user = useAuthStore((state) => state.session?.user);
  const location = useWorkspaceLocation();
  const permissions = user?.permissions ?? [];
  const [drafts, setDrafts] = useState<OrderDraft[]>(() => [emptyDraft()]);
  const [activeDraftId, setActiveDraftId] = useState(drafts[0]!.id);
  const [productSearch, setProductSearch] = useState('');
  const [submittedDraftId, setSubmittedDraftId] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<RetailRecord | null>(null);
  const [createdCustomer, setCreatedCustomer] = useState<{
    name: string;
    phone: string;
    code: string;
  } | null>(null);
  const activeDraft = drafts.find((draft) => draft.id === activeDraftId) ?? drafts[0]!;
  const isNewCustomer = activeDraft.customerMode === 'NEW';
  const orderValidationMessages =
    submittedDraftId === activeDraft.id ? validateOrderDraft(activeDraft) : [];

  const branches = useQuery({
    queryKey: ['order-create-branches', user?.businessId],
    queryFn: () => listResource('branches', { page: 1, limit: 100, status: 'ACTIVE' }),
    enabled: permissions.includes('branches.read'),
  });
  const warehouses = useQuery({
    queryKey: ['order-create-warehouses', user?.businessId],
    queryFn: () => listResource('warehouses', { page: 1, limit: 100, status: 'ACTIVE' }),
    enabled: permissions.includes('warehouses.read'),
  });
  const products = useQuery({
    queryKey: ['order-create-products', user?.businessId, productSearch],
    queryFn: () =>
      listResource('products', {
        page: 1,
        limit: 100,
        keyword: productSearch.trim() || undefined,
      }),
    enabled: permissions.includes('products.read'),
  });
  const customers = useQuery({
    queryKey: ['order-create-customers', user?.businessId],
    queryFn: () => listResource('customers', { page: 1, limit: 100 }),
    enabled: permissions.includes('customers.read'),
  });
  const canAssign = permissions.includes('deliveries.assign');
  const staff = useQuery({
    queryKey: ['order-create-staff', user?.id, activeDraft.branchId],
    queryFn: () =>
      getResource<{ id: string; fullName: string }[]>(
        `/orders/staff/${encodeURIComponent(activeDraft.branchId)}`,
      ),
    enabled: Boolean(activeDraft.branchId && permissions.includes('orders.write')),
  });
  const shippers = useQuery({
    ...branchShippersQuery(activeDraft.branchId, user?.id),
    enabled:
      canAssign && Boolean(activeDraft.branchId) && activeDraft.fulfillmentType === 'DELIVERY',
  });
  const selectedShipper = shippers.data?.find((shipper) => shipper.id === activeDraft.assignedTo);
  const inventory = useQuery({
    queryKey: ['order-create-inventory', user?.businessId, activeDraft.warehouseId],
    queryFn: () => inventoryRows({ warehouseId: activeDraft.warehouseId }),
    enabled: Boolean(activeDraft.warehouseId && permissions.includes('inventory.read')),
  });
  const branchInventory = useQuery({
    queryKey: ['order-create-inventory', user?.businessId, 'branch', activeDraft.branchId],
    queryFn: () => inventoryRows({ branchId: activeDraft.branchId }),
    enabled: Boolean(activeDraft.branchId && permissions.includes('inventory.read')),
  });

  const sourceOptions = (warehouses.data?.data ?? []).filter(
    (warehouse) =>
      warehouse.status === 'ACTIVE' && warehouse.isDamagedWarehouse !== true && !warehouse.branchId,
  );
  const selectedWorkspaceWarehouse = sourceOptions.find(
    ({ id }) => location?.kind === 'warehouses' && id === location.id,
  );
  const allowedBranches = branches.data?.data;
  const defaultBranch =
    allowedBranches?.find(
      ({ id }) => id === (location?.kind === 'branches' ? location.id : user?.branchId),
    )?.id ?? (location && allowedBranches?.length === 1 ? allowedBranches[0]?.id : undefined);
  const defaultWarehouse =
    location?.kind === 'warehouses' ? selectedWorkspaceWarehouse?.id : defaultBranch;
  const locationsLoaded =
    branches.isSuccess && (location?.kind !== 'warehouses' || warehouses.isSuccess);

  useEffect(() => {
    if (!locationsLoaded) {
      return;
    }

    setDrafts((current) =>
      current.map((draft) =>
        draft.locationManuallySet || draft.items.length
          ? draft
          : {
              ...draft,
              branchId: defaultBranch ?? '',
              warehouseId: defaultWarehouse ?? '',
              ...(draft.branchId !== (defaultBranch ?? '')
                ? { assignedTo: '', responsibleId: '', sellerId: '' }
                : {}),
            },
      ),
    );
  }, [activeDraft.id, defaultBranch, defaultWarehouse, locationsLoaded]);

  const visibleProducts = useMemo(() => products.data?.data ?? [], [products.data]);
  const inventoryByProduct = useMemo(
    () => new Map((inventory.data ?? []).map((row) => [String(row.productId), row])),
    [inventory.data],
  );
  const branchStock = new Map<string, number>();

  for (const row of branchInventory.data ?? []) {
    if (row.warehouseId === activeDraft.branchId) {
      const productId = String(row.productId);

      branchStock.set(productId, (branchStock.get(productId) ?? 0) + inventoryQuantity(row));
    }
  }

  const subtotal = activeDraft.items.reduce(
    (sum, line) => sum + productPrice(line.product) * line.quantity,
    0,
  );
  const subtotalTax = activeDraft.items.reduce(
    (sum, line) =>
      sum +
      roundMoney(
        (productPrice(line.product) * line.quantity * Number(line.product.taxRate ?? 0)) / 100,
      ),
    0,
  );
  const rawDiscount = Number(activeDraft.discountValue || 0);
  const discountAmount = Math.min(
    subtotal,
    activeDraft.discountType === 'PERCENTAGE'
      ? roundMoney((subtotal * rawDiscount) / 100)
      : rawDiscount,
  );
  const shippingFee = Number(activeDraft.shippingFee || 0);
  const taxableRatio = subtotal > 0 ? (subtotal - discountAmount) / subtotal : 0;
  const taxAmount = roundMoney(subtotalTax * taxableRatio);
  const total = Math.max(0, roundMoney(subtotal - discountAmount + taxAmount + shippingFee));
  const requestedDeposit =
    activeDraft.depositMode === 'PERCENTAGE'
      ? (total * Number(activeDraft.depositValue || 0)) / 100
      : activeDraft.depositMode === 'AMOUNT'
        ? Number(activeDraft.depositValue || 0)
        : 0;
  const depositAmount = Math.min(total, roundMoney(requestedDeposit));
  const itemCount = activeDraft.items.reduce((sum, line) => sum + line.quantity, 0);

  const createOrder = useMutation({
    meta: { successMessage: 'Đã tạo đơn hàng.' },
    mutationFn: (payload: Record<string, unknown>) => createResource('orders', payload),
    onSuccess: async (order) => {
      let customerCode = String(order.customerCode ?? '');

      if (isNewCustomer && !customerCode) {
        try {
          const customerPage = await listResource('customers', {
            page: 1,
            limit: 100,
            keyword: activeDraft.customerPhone,
          });
          const createdCustomerRecord = customerPage.data.find(
            (customer) => String(customer.phone ?? '') === activeDraft.customerPhone,
          );

          customerCode = String(createdCustomerRecord?.code ?? '');
        } catch {
          customerCode = '';
        }
      }

      setCreatedOrder(order);
      setCreatedCustomer(
        isNewCustomer
          ? {
              name: activeDraft.customerName,
              phone: activeDraft.customerPhone,
              code: customerCode,
            }
          : null,
      );
      const nextDraft = emptyDraft(crypto.randomUUID());

      setDrafts((current) =>
        current.map((draft) => (draft.id === activeDraftId ? nextDraft : draft)),
      );
      setActiveDraftId(nextDraft.id);
      setProductSearch('');
      await client.invalidateQueries({ queryKey: ['orders'] });
      await client.invalidateQueries({ queryKey: ['order-create-customers'] });
      await client.invalidateQueries({ queryKey: ['order-create-inventory'] });
      await client.invalidateQueries({ queryKey: ['dashboard'] });
      await client.invalidateQueries({ queryKey: ['cashbook'] });
    },
  });

  function updateDraft(patch: Partial<OrderDraft>) {
    setDrafts((current) =>
      current.map((draft) => (draft.id === activeDraftId ? { ...draft, ...patch } : draft)),
    );
  }

  function addProduct(product: RetailRecord) {
    const currentLine = activeDraft.items.find((line) => line.product.id === product.id);
    const items = currentLine
      ? activeDraft.items.map((line) =>
          line.product.id === product.id ? { ...line, quantity: line.quantity + 1 } : line,
        )
      : [...activeDraft.items, { product, quantity: 1 }];

    updateDraft({ items });
    setProductSearch('');
  }

  function updateQuantity(productId: string, quantity: number) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      return;
    }

    updateDraft({
      items: activeDraft.items.map((line) =>
        line.product.id === productId ? { ...line, quantity } : line,
      ),
    });
  }

  function selectCustomer(customerId: string) {
    const customer = customers.data?.data.find((item) => item.id === customerId);

    if (!customer) {
      updateDraft({ customerMode: 'EXISTING', customerId });

      return;
    }

    const customerName = String(customer.name ?? '');
    const customerPhone = String(customer.phone ?? '');

    updateDraft({
      customerMode: 'EXISTING',
      customerId,
      customerName,
      customerPhone,
      customerAddress: String(customer.address ?? ''),
      recipientName: activeDraft.recipientIsCustomer ? customerName : activeDraft.recipientName,
      recipientPhone: activeDraft.recipientIsCustomer ? customerPhone : activeDraft.recipientPhone,
      deliveryAddress: activeDraft.recipientIsCustomer
        ? String(customer.address ?? '')
        : activeDraft.deliveryAddress,
    });
  }

  function submitOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSubmittedDraftId(activeDraft.id);

    if (validateOrderDraft(activeDraft).length) {
      return;
    }

    const items = activeDraft.items.map((line) => ({
      productId: line.product.id,
      quantity: String(line.quantity),
    }));
    const payload: Record<string, unknown> = {
      branchId: activeDraft.branchId,
      warehouseId: activeDraft.warehouseId,
      responsibleId: activeDraft.responsibleId || undefined,
      sellerId: activeDraft.sellerId || null,
      channel: 'DELIVERY',
      fulfillmentType: activeDraft.fulfillmentType,
      shippingFee: String(shippingFee),
      discountType: activeDraft.discountType,
      discountValue: String(rawDiscount),
      scheduledAt: activeDraft.scheduledAt
        ? new Date(`${activeDraft.scheduledAt}:00+07:00`).toISOString()
        : undefined,
      note: activeDraft.note || undefined,
      items,
    };

    if (isNewCustomer) {
      payload.newCustomer = {
        name: activeDraft.customerName,
        phone: activeDraft.customerPhone,
        gender: activeDraft.customerGender,
        address: activeDraft.customerAddress || undefined,
      };
    } else {
      payload.customerId = activeDraft.customerId;
    }

    if (activeDraft.fulfillmentType === 'DELIVERY') {
      payload.deliveryDetails = {
        recipientName: activeDraft.recipientName,
        recipientPhone: activeDraft.recipientPhone,
        deliveryAddress: activeDraft.deliveryAddress,
        assignedTo: canAssign ? selectedShipper?.id : undefined,
      };
    }

    if (depositAmount > 0) {
      payload.depositAmount = String(depositAmount);
      payload.depositMethod = activeDraft.depositMethod;
    }

    createOrder.mutate(payload);
  }

  function addDraftTab() {
    const next = emptyDraft(crypto.randomUUID());

    setDrafts((current) => [...current, next]);
    selectDraftTab(next.id);
  }

  function selectDraftTab(id: string) {
    setActiveDraftId(id);
    setProductSearch('');
  }

  function closeDraftTab(id: string, index: number) {
    if (drafts.length < 2 || createOrder.isPending) {
      return;
    }

    const nearbyDraft = drafts[index + 1] ?? drafts[index - 1];

    setDrafts((current) => current.filter((draft) => draft.id !== id));

    if (activeDraftId === id && nearbyDraft) {
      selectDraftTab(nearbyDraft.id);
    }
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Tạo đơn hàng">
      <div className="order-create-page">
        <Modal
          className="order-created-modal"
          description={
            createdCustomer
              ? 'Khách hàng được lưu vào hệ thống cùng với đơn vừa tạo.'
              : 'Đơn hàng đã được lưu vào hệ thống.'
          }
          onClose={() => setCreatedOrder(null)}
          open={Boolean(createdOrder)}
          title={createdCustomer ? 'Đã thêm khách hàng mới' : 'Đã tạo đơn hàng'}
        >
          {createdOrder ? (
            <div className="order-created-content">
              {createdCustomer ? (
                <div className="order-created-customer">
                  <strong>{createdCustomer.name}</strong>
                  <span>
                    SĐT: {createdCustomer.phone}
                    {createdCustomer.code ? ` • ${createdCustomer.code}` : ''}
                  </span>
                </div>
              ) : (
                <p>Đơn {String(createdOrder.code ?? '')} đã tạo thành công.</p>
              )}
              <div className="order-created-actions">
                <Link
                  className="orders-list-create"
                  href={appRoutes.orderDetail(String(createdOrder.id))}
                >
                  Xem đơn hàng
                </Link>
              </div>
            </div>
          ) : null}
        </Modal>
        <header className="order-create-heading">
          <nav aria-label="Đường dẫn" className="order-create-breadcrumb">
            <Link href={appRoutes.dashboard}>Trang chủ</Link>
            <ChevronRight aria-hidden="true" />
            <Link href={appRoutes.orders}>Đơn hàng</Link>
            <ChevronRight aria-hidden="true" />
            <strong>Tạo đơn hàng</strong>
          </nav>
          <h1>Tạo đơn hàng</h1>
          <p>
            Đơn đặt trước của khách: chọn người phụ trách, kho xuất từng dòng và hẹn ngày giao. Bán
            lấy ngay tại quầy dùng nút Bán tại quầy.
          </p>
        </header>

        <form
          className="order-create-form"
          id="order-create-form"
          noValidate
          onSubmit={submitOrder}
        >
          <section aria-labelledby="order-products-title" className="order-create-card">
            <div className="order-create-section-heading">
              <h2 id="order-products-title">
                Sản phẩm
                <RequiredMark />
              </h2>
              <span className="order-create-count">
                {activeDraft.items.length} dòng · {itemCount} món
              </span>
            </div>

            <div aria-label="Các đơn đang mở" className="order-create-tabs" role="tablist">
              {drafts.map((draft, index) => (
                <div
                  className={`order-create-tab${draft.id === activeDraftId ? ' is-active' : ''}`}
                  key={draft.id}
                  role="presentation"
                >
                  <button
                    aria-selected={draft.id === activeDraftId}
                    className="order-create-tab-select"
                    disabled={createOrder.isPending}
                    onClick={() => selectDraftTab(draft.id)}
                    role="tab"
                    type="button"
                  >
                    <ClipboardList aria-hidden="true" />
                    Đơn {index + 1}
                  </button>
                  {drafts.length > 1 ? (
                    <button
                      aria-label={`Đóng tab đơn ${index + 1}`}
                      className="order-create-close-tab"
                      disabled={createOrder.isPending}
                      onClick={() => closeDraftTab(draft.id, index)}
                      type="button"
                    >
                      <X aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              ))}
              <button
                aria-label="Thêm đơn mới"
                className="order-create-add-tab"
                disabled={createOrder.isPending}
                onClick={addDraftTab}
                type="button"
              >
                <Plus aria-hidden="true" />
              </button>
            </div>

            <SearchList
              ariaLabel="Tìm sản phẩm cho đơn hàng"
              emptyMessage="Không tìm thấy sản phẩm phù hợp."
              error={products.error?.message}
              items={visibleProducts.slice(0, 8)}
              loading={products.isPending}
              loadingMessage="Đang tìm sản phẩm…"
              onChange={setProductSearch}
              onSelect={addProduct}
              overlay
              placeholder="Nhập mã, tên hoặc quét mã vạch..."
              renderItem={(product) => {
                const available = branchStock.get(product.id) ?? 0;

                return (
                  <>
                    <span className="order-product-result-icon">
                      <PackageSearch aria-hidden="true" />
                    </span>
                    <span className="order-product-result-name">
                      <strong>{recordLabel(product)}</strong>
                      <small>
                        {productCode(product)} · Tồn tại nơi bán{' '}
                        {branchInventory.isSuccess ? numberFormat.format(available) : '—'}
                      </small>
                    </span>
                    <b className="shrink-0">{money(productPrice(product))}</b>
                  </>
                );
              }}
              value={productSearch}
            />
            <p className="order-inventory-hint">
              Tồn khả dụng đã trừ hàng đang giữ. Đơn lấy hàng từ nguồn hàng đã chọn.
            </p>

            {activeDraft.items.length ? (
              <div className="order-lines-wrap">
                <table className="order-lines-table">
                  <thead>
                    <tr>
                      <th>Sản phẩm</th>
                      <th>Tồn nơi bán</th>
                      <th>Tồn nguồn hàng</th>
                      <th>Đơn giá</th>
                      <th>
                        Số lượng
                        <RequiredMark />
                      </th>
                      <th>Thành tiền trước thuế</th>
                      <th aria-label="Thao tác" />
                    </tr>
                  </thead>
                  <tbody>
                    {activeDraft.items.map((line) => {
                      const stock = inventoryByProduct.get(line.product.id);
                      const available = inventoryQuantity(stock);
                      const branchAvailable = branchStock.get(line.product.id) ?? 0;

                      return (
                        <tr key={line.product.id}>
                          <td>
                            <strong>{recordLabel(line.product)}</strong>
                            <small>{productCode(line.product)}</small>
                            <small>
                              Thuế GTGT {numberFormat.format(Number(line.product.taxRate ?? 0))}%
                            </small>
                          </td>
                          <td>
                            {branchInventory.isSuccess ? numberFormat.format(branchAvailable) : '—'}
                          </td>
                          <td>{inventory.isSuccess ? numberFormat.format(available) : '—'}</td>
                          <td>{money(productPrice(line.product))}</td>
                          <td>
                            <QuantityInput
                              aria-label={`Số lượng ${recordLabel(line.product)}`}
                              digitsOnly
                              min={1}
                              onValueChange={(value) =>
                                updateQuantity(line.product.id, Number(value))
                              }
                              required
                              step={1}
                              value={line.quantity}
                            />
                            {inventory.isSuccess && line.quantity > available ? (
                              <small role="status">
                                Nguồn hàng thiếu{' '}
                                {numberFormat.format(line.quantity - Math.max(0, available))}
                              </small>
                            ) : null}
                            {branchInventory.isSuccess && line.quantity > branchAvailable ? (
                              <small role="status">
                                Nơi bán thiếu{' '}
                                {numberFormat.format(line.quantity - Math.max(0, branchAvailable))}
                              </small>
                            ) : null}
                          </td>
                          <td>{money(productPrice(line.product) * line.quantity)}</td>
                          <td>
                            <button
                              aria-label={`Xóa ${recordLabel(line.product)}`}
                              className="order-line-remove"
                              onClick={() =>
                                updateDraft({
                                  items: activeDraft.items.filter(
                                    (item) => item.product.id !== line.product.id,
                                  ),
                                })
                              }
                              type="button"
                            >
                              <Trash2 aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="order-create-empty">
                <span>
                  <ShoppingCart aria-hidden="true" />
                </span>
                <strong>Đơn hàng chưa có mặt hàng</strong>
                <p>
                  Nhập tên, mã sản phẩm hoặc quét mã vạch ở ô tìm kiếm phía trên để thêm sản phẩm
                  vào đơn.
                </p>
                <FieldValidationMessage
                  message={
                    orderValidationMessages.find((error) => error.field === 'items')?.message
                  }
                />
              </div>
            )}
          </section>

          <section aria-labelledby="order-info-title" className="order-create-card">
            <div className="order-create-section-heading">
              <h2 id="order-info-title">Thông tin đơn hàng</h2>
            </div>
            <div className="order-create-info-grid">
              <div className="order-create-subsection">
                <div className="order-customer-heading">
                  <h3>Khách hàng</h3>
                  <div aria-label="Loại khách hàng" className="order-segmented-control">
                    <button
                      aria-pressed={isNewCustomer}
                      className={isNewCustomer ? 'is-active' : ''}
                      onClick={() =>
                        updateDraft({
                          customerMode: 'NEW',
                          customerId: '',
                          customerName: '',
                          customerPhone: '',
                        })
                      }
                      type="button"
                    >
                      Khách mới / vãng lai
                    </button>
                    <button
                      aria-pressed={!isNewCustomer}
                      className={!isNewCustomer ? 'is-active' : ''}
                      onClick={() => updateDraft({ customerMode: 'EXISTING' })}
                      type="button"
                    >
                      Khách có sẵn
                    </button>
                  </div>
                </div>
                {!isNewCustomer ? (
                  <label className="order-field">
                    <span>
                      Chọn khách hàng
                      <RequiredMark />
                    </span>
                    <select
                      onChange={(event) => selectCustomer(event.target.value)}
                      required
                      value={activeDraft.customerId}
                    >
                      <option value="">Chọn khách hàng</option>
                      {customers.data?.data.map((customer) => (
                        <option key={customer.id} value={customer.id}>
                          {recordLabel(customer)}{' '}
                          {customer.phone ? `· ${String(customer.phone)}` : ''}
                        </option>
                      ))}
                    </select>
                    <FieldValidationMessage
                      message={
                        orderValidationMessages.find((error) => error.field === 'customer')?.message
                      }
                    />
                  </label>
                ) : null}
                <div className="order-form-grid">
                  <label className="order-field">
                    <span>
                      Họ và tên
                      <RequiredMark />
                    </span>
                    <input
                      onChange={(event) => {
                        const customerName = event.target.value;

                        updateDraft({
                          customerName,
                          ...(activeDraft.recipientIsCustomer
                            ? { recipientName: customerName }
                            : {}),
                        });
                      }}
                      readOnly={!isNewCustomer}
                      required
                      value={activeDraft.customerName}
                    />
                    <FieldValidationMessage
                      message={
                        orderValidationMessages.find((error) => error.field === 'customerName')
                          ?.message
                      }
                    />
                  </label>
                  <label className="order-field">
                    <span>
                      Số điện thoại
                      <RequiredMark />
                    </span>
                    <input
                      onChange={(event) => {
                        const customerPhone = event.target.value;

                        updateDraft({
                          customerPhone,
                          ...(activeDraft.recipientIsCustomer
                            ? { recipientPhone: customerPhone }
                            : {}),
                        });
                      }}
                      readOnly={!isNewCustomer}
                      required
                      type="tel"
                      value={activeDraft.customerPhone}
                    />
                    <FieldValidationMessage
                      message={
                        orderValidationMessages.find((error) => error.field === 'customerPhone')
                          ?.message
                      }
                    />
                  </label>
                </div>
                {isNewCustomer ? (
                  <fieldset className="order-gender-field">
                    <legend>Giới tính</legend>
                    {[
                      ['MALE', 'Nam'],
                      ['FEMALE', 'Nữ'],
                      ['OTHER', 'Khác'],
                    ].map(([value, label]) => (
                      <label key={value}>
                        <input
                          checked={activeDraft.customerGender === value}
                          name={`gender-${activeDraft.id}`}
                          onChange={() => updateDraft({ customerGender: value })}
                          type="radio"
                        />
                        {label}
                      </label>
                    ))}
                  </fieldset>
                ) : null}
                {isNewCustomer ? (
                  <p className="order-field-hint">
                    Khách mới sẽ được thêm vào hệ thống khi tạo đơn.
                  </p>
                ) : null}
                <label className="order-check-row">
                  <input
                    checked={activeDraft.recipientIsCustomer}
                    onChange={(event) => {
                      const checked = event.target.checked;

                      updateDraft({
                        recipientIsCustomer: checked,
                        recipientName: checked
                          ? activeDraft.customerName
                          : activeDraft.recipientName,
                        recipientPhone: checked
                          ? activeDraft.customerPhone
                          : activeDraft.recipientPhone,
                        deliveryAddress: checked
                          ? activeDraft.customerAddress
                          : activeDraft.deliveryAddress,
                      });
                    }}
                    type="checkbox"
                  />
                  Người nhận là khách
                </label>
                {activeDraft.fulfillmentType === 'DELIVERY' ? (
                  <>
                    {!activeDraft.recipientIsCustomer ? (
                      <div className="order-form-grid">
                        <label className="order-field">
                          <span>
                            Tên người nhận
                            <RequiredMark />
                          </span>
                          <input
                            onChange={(event) => updateDraft({ recipientName: event.target.value })}
                            required
                            value={activeDraft.recipientName}
                          />
                          <FieldValidationMessage
                            message={
                              orderValidationMessages.find(
                                (error) => error.field === 'recipientName',
                              )?.message
                            }
                          />
                        </label>
                        <label className="order-field">
                          <span>
                            Số điện thoại người nhận
                            <RequiredMark />
                          </span>
                          <input
                            onChange={(event) =>
                              updateDraft({ recipientPhone: event.target.value })
                            }
                            required
                            type="tel"
                            value={activeDraft.recipientPhone}
                          />
                          <FieldValidationMessage
                            message={
                              orderValidationMessages.find(
                                (error) => error.field === 'recipientPhone',
                              )?.message
                            }
                          />
                        </label>
                      </div>
                    ) : null}
                    <label className="order-field">
                      <span>
                        Địa chỉ giao hàng
                        <RequiredMark />
                      </span>
                      <input
                        onChange={(event) => {
                          const address = event.target.value;

                          updateDraft({
                            deliveryAddress: address,
                            ...(activeDraft.recipientIsCustomer
                              ? { customerAddress: address }
                              : {}),
                          });
                        }}
                        required
                        value={activeDraft.deliveryAddress}
                      />
                      <FieldValidationMessage
                        message={
                          orderValidationMessages.find((error) => error.field === 'deliveryAddress')
                            ?.message
                        }
                      />
                    </label>
                  </>
                ) : null}
              </div>

              <div className="order-create-subsection order-location-fields">
                <label className="order-field">
                  <span>
                    Nơi bán
                    <RequiredMark />
                  </span>
                  <select
                    onChange={(event) =>
                      updateDraft({
                        branchId: event.target.value,
                        warehouseId: selectedWorkspaceWarehouse?.id ?? event.target.value,
                        locationManuallySet: true,
                        assignedTo: '',
                        responsibleId: '',
                        sellerId: '',
                      })
                    }
                    required
                    value={activeDraft.branchId}
                  >
                    <option value="">Chọn chi nhánh</option>
                    {branches.data?.data.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {recordLabel(branch)}
                      </option>
                    ))}
                  </select>
                  <FieldValidationMessage
                    message={
                      orderValidationMessages.find((error) => error.field === 'branchId')?.message
                    }
                  />
                </label>
                <label className="order-field">
                  <span>
                    Nguồn hàng
                    <RequiredMark />
                  </span>
                  <select
                    onChange={(event) =>
                      updateDraft({ warehouseId: event.target.value, locationManuallySet: true })
                    }
                    disabled={!activeDraft.branchId && !selectedWorkspaceWarehouse}
                    required
                    value={activeDraft.warehouseId}
                  >
                    <option value="">
                      {activeDraft.branchId || selectedWorkspaceWarehouse
                        ? 'Chọn nguồn hàng'
                        : 'Chọn nơi bán trước'}
                    </option>
                    {activeDraft.branchId || selectedWorkspaceWarehouse ? (
                      <>
                        {activeDraft.branchId ? (
                          <option value={activeDraft.branchId}>
                            Tồn tại chi nhánh bán (mặc định)
                          </option>
                        ) : null}
                        {sourceOptions.map((warehouse) => (
                          <option key={warehouse.id} value={warehouse.id}>
                            {recordLabel(warehouse)}
                          </option>
                        ))}
                      </>
                    ) : null}
                  </select>
                  <FieldValidationMessage
                    message={
                      orderValidationMessages.find((error) => error.field === 'warehouseId')
                        ?.message
                    }
                  />
                </label>
                <p className="order-field-hint">Cả đơn xuất từ nguồn hàng đã chọn.</p>
                {(['responsibleId', 'sellerId'] as const).map((field) => (
                  <label className="order-field" key={field}>
                    <span>{field === 'responsibleId' ? 'Người phụ trách' : 'Người bán'}</span>
                    <select
                      disabled={!activeDraft.branchId || !staff.isSuccess}
                      value={activeDraft[field]}
                      onChange={(event) => updateDraft({ [field]: event.target.value })}
                    >
                      <option value="">
                        {field === 'responsibleId'
                          ? 'Người tạo đơn (mặc định)'
                          : 'Chưa có người bán'}
                      </option>
                      {staff.data?.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.fullName}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                {staff.isError ? <FieldValidationMessage message={staff.error.message} /> : null}
                {canAssign && activeDraft.fulfillmentType === 'DELIVERY' ? (
                  <label className="order-field">
                    <span>Nhân viên giao hàng (không bắt buộc)</span>
                    <select
                      onChange={(event) => updateDraft({ assignedTo: event.target.value })}
                      disabled={!shippers.isSuccess || !shippers.data.length}
                      value={selectedShipper?.id ?? ''}
                    >
                      <option value="">
                        {shippers.isSuccess && !shippers.data.length
                          ? 'Chưa có nhân viên giao hàng tại chi nhánh'
                          : 'Chưa phân công'}
                      </option>
                      {shippers.data?.map((person) => (
                        <option key={person.id} value={person.id}>
                          {person.fullName}
                        </option>
                      ))}
                    </select>
                    {shippers.isError ? (
                      <FieldValidationMessage message={shippers.error.message} />
                    ) : null}
                  </label>
                ) : null}
                <div className="order-form-grid">
                  <label className="order-field">
                    <span>
                      Hình thức giao
                      <RequiredMark />
                    </span>
                    <select
                      onChange={(event) =>
                        updateDraft({
                          fulfillmentType: event.target.value as OrderDraft['fulfillmentType'],
                        })
                      }
                      value={activeDraft.fulfillmentType}
                    >
                      <option value="DELIVERY">Giao tận nơi</option>
                      <option value="PICKUP">Nhận tại cửa hàng</option>
                    </select>
                  </label>
                  <label className="order-field">
                    <span>Thời gian khách hẹn giao</span>
                    <span className="order-input-icon">
                      <input
                        onChange={(event) => updateDraft({ scheduledAt: event.target.value })}
                        type="datetime-local"
                        value={activeDraft.scheduledAt}
                      />
                      <CalendarDays aria-hidden="true" />
                    </span>
                  </label>
                </div>
                <p className="order-field-hint">
                  Mức ưu tiên: <span className="order-priority-chip">Bình thường</span> tự động theo
                  ngày hẹn
                </p>
              </div>
            </div>
          </section>

          <section aria-labelledby="order-payment-title" className="order-create-card">
            <div className="order-create-section-heading">
              <h2 id="order-payment-title">Thanh toán</h2>
            </div>
            <div className="order-payment-grid">
              <label className="order-field">
                <span>Phí giao hàng</span>
                <span className="order-currency-input">
                  <MoneyInput
                    onValueChange={(rawValue) => updateDraft({ shippingFee: rawValue })}
                    value={activeDraft.shippingFee}
                  />
                  <b>đ</b>
                </span>
              </label>
              <div className="order-discount-field">
                <label className="order-field">
                  <span>Giảm giá cả đơn</span>
                  <span className="order-currency-input">
                    <MoneyInput
                      grouping={activeDraft.discountType !== 'PERCENTAGE'}
                      max={activeDraft.discountType === 'PERCENTAGE' ? '100' : undefined}
                      onValueChange={(rawValue) => updateDraft({ discountValue: rawValue })}
                      value={activeDraft.discountValue}
                    />
                    <b>{activeDraft.discountType === 'PERCENTAGE' ? '%' : 'đ'}</b>
                  </span>
                </label>
                <select
                  aria-label="Loại giảm giá cả đơn"
                  onChange={(event) =>
                    updateDraft({ discountType: event.target.value as OrderDraft['discountType'] })
                  }
                  value={activeDraft.discountType}
                >
                  <option value="FIXED_AMOUNT">Số tiền</option>
                  <option value="PERCENTAGE">Phần trăm</option>
                </select>
              </div>
              <label className="order-field">
                <span>Tiền cọc</span>
                <select
                  onChange={(event) =>
                    updateDraft({ depositMode: event.target.value as OrderDraft['depositMode'] })
                  }
                  value={activeDraft.depositMode}
                >
                  <option value="NONE">Không cọc</option>
                  <option value="PERCENTAGE">Theo phần trăm</option>
                  <option value="AMOUNT">Theo số tiền</option>
                </select>
              </label>
              <label className="order-field">
                <span>
                  {activeDraft.depositMode === 'PERCENTAGE' ? 'Tỷ lệ cọc (%)' : 'Số tiền cọc (đ)'}
                </span>
                <span className="order-currency-input">
                  <MoneyInput
                    grouping={activeDraft.depositMode !== 'PERCENTAGE'}
                    disabled={activeDraft.depositMode === 'NONE'}
                    onValueChange={(rawValue) => updateDraft({ depositValue: rawValue })}
                    value={activeDraft.depositValue}
                  />
                  <b>{activeDraft.depositMode === 'PERCENTAGE' ? '%' : 'đ'}</b>
                </span>
              </label>
              {activeDraft.depositMode !== 'NONE' ? (
                <label className="order-field">
                  <span>
                    Hình thức nhận cọc
                    <RequiredMark />
                  </span>
                  <select
                    onChange={(event) => updateDraft({ depositMethod: event.target.value })}
                    value={activeDraft.depositMethod}
                  >
                    <option value="CASH">Tiền mặt</option>
                    <option value="BANK_TRANSFER">Chuyển khoản</option>
                    <option value="CARD">Thẻ</option>
                    <option value="E_WALLET">Ví điện tử</option>
                  </select>
                </label>
              ) : null}
            </div>
            <dl className="order-payment-totals">
              <div>
                <dt>Tiền hàng trước thuế</dt>
                <dd>{money(subtotal)}</dd>
              </div>
              {discountAmount > 0 ? (
                <div>
                  <dt>Giảm giá</dt>
                  <dd>−{money(discountAmount)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Thuế GTGT (VAT)</dt>
                <dd>{money(taxAmount)}</dd>
              </div>
              {shippingFee > 0 ? (
                <div>
                  <dt>Phí giao hàng</dt>
                  <dd>{money(shippingFee)}</dd>
                </div>
              ) : null}
              <div className="order-grand-total">
                <dt>Tổng tiền</dt>
                <dd>{money(total)}</dd>
              </div>
              <div>
                <dt>Đã cọc</dt>
                <dd>{money(depositAmount)}</dd>
              </div>
              <div>
                <dt>Còn phải thu</dt>
                <dd>{money(Math.max(0, total - depositAmount))}</dd>
              </div>
            </dl>
            <p className="order-payment-estimate">Số tạm tính; hệ thống tính lại khi tạo đơn.</p>
            <label className="order-field order-note-field">
              <span>Ghi chú</span>
              <textarea
                onChange={(event) => updateDraft({ note: event.target.value })}
                rows={3}
                value={activeDraft.note}
              />
            </label>
          </section>

          {createOrder.isError ? (
            <p className="order-create-error order-create-submit-error" role="alert">
              {createOrder.error.message}
            </p>
          ) : null}
          {branches.isError || warehouses.isError || customers.isError ? (
            <p className="order-create-error" role="alert">
              Không tải được dữ liệu chi nhánh, kho, khách hàng hoặc nhân viên. Kiểm tra quyền truy
              cập rồi tải lại.
            </p>
          ) : null}
        </form>

        <footer className="order-create-sticky-footer">
          <div>
            <span>{itemCount} món · Tổng đơn</span>
            <strong>{money(total)}</strong>
          </div>
          <button
            disabled={createOrder.isPending}
            onClick={() => {
              (
                document.getElementById('order-create-form') as HTMLFormElement | null
              )?.requestSubmit();
            }}
            type="button"
          >
            {createOrder.isPending ? 'Đang tạo…' : 'Tạo đơn'}
          </button>
        </footer>
      </div>
    </ProtectedAuthShell>
  );
}
