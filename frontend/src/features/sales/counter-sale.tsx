'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Banknote,
  Check,
  FileText,
  GripVertical,
  Minus,
  Plus,
  QrCode,
  Receipt,
  ShoppingCart,
  Sparkles,
  Store,
  Tag,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { io } from 'socket.io-client';

import { MoneyInput } from '@/components/ui/money-input';
import { Toast, type ToastType } from '@/components/ui/toast';
import { useAuthStore } from '@/features/auth/auth.store';
import { crmApi } from '@/features/crm/crm.api';
import type { Customer } from '@/features/crm/crm.types';
import { SearchList } from '@/components/ui/search-list';
import { CatalogItemLabel } from '@/features/catalog/catalog-image';
import { listResource, type RetailRecord } from '@/features/workspace/retail.api';
import { useWorkspaceLocation } from '@/features/workspace/workspace-location.store';
import { apiClient } from '@/lib/api/client';
import { normalizeApiError } from '@/lib/api/api-error';
import type { ApiSuccess } from '@/lib/api/types';

import { CounterCustomerDialog } from './counter-customer-dialog';
import { CounterPayosDialog, type PayosCheckout } from './counter-payos-dialog';
import { CounterReceipt, type ReceiptData, type ReceiptOrder } from './counter-receipt';
import { CounterVoucherDialog, type PosVoucher } from './counter-voucher-dialog';
import styles from './counter-sale.module.css';

interface Line {
  product: RetailRecord;
  quantity: number;
}

interface PayosAttempt {
  requestId: string;
  branchId: string;
  branch: string;
  customer: string;
  amount: string;
  body: Record<string, unknown>;
}

interface Draft {
  id: number;
  items: Line[];
  customer: Customer | null;
  promotionIds: string[];
  discount: string;
  unit: 'amount' | 'percent';
  cash: string | null;
  note: string;
}

const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

function amount(value: unknown) {
  return Math.max(0, Number(value) || 0);
}

function money(value: number) {
  return `${numberFormat.format(value)} đ`;
}

function unitPrice(line: Line) {
  return amount(line.product.sellingPrice);
}

function lineTotal(line: Line) {
  return Number((line.quantity * unitPrice(line)).toFixed(4));
}

function label(record: RetailRecord) {
  return String(record.name ?? record.code ?? record.id);
}

function newDraft(id: number): Draft {
  return {
    id,
    items: [],
    customer: null,
    promotionIds: [],
    discount: '',
    unit: 'amount',
    cash: null,
    note: '',
  };
}

export function CounterSale({
  initialBranchId,
  onClose,
}: {
  initialBranchId?: string;
  onClose: () => void;
}) {
  const user = useAuthStore((state) => state.session?.user);
  const accessToken = useAuthStore((state) => state.session?.accessToken);
  const location = useWorkspaceLocation();
  const fixedLocation = user?.workLocation ?? user?.managedLocation;
  const assignedBranchId = user?.branchId ?? undefined;
  const payosStorageKey = `pos-payos:${user?.businessId}:${user?.id}`;
  const [payosAttempt, setPayosAttempt] = useState<PayosAttempt | null>(() => {
    try {
      const attempt = JSON.parse(
        sessionStorage.getItem(payosStorageKey) ?? 'null',
      ) as PayosAttempt | null;

      return assignedBranchId && attempt?.branchId !== assignedBranchId ? null : attempt;
    } catch {
      return null;
    }
  });
  const fixedBranchId =
    assignedBranchId ??
    payosAttempt?.branchId ??
    (location?.kind === 'branches' ? location.id : undefined);
  const [method, setMethod] = useState<'CASH' | 'PAYOS'>('CASH');
  const [payosSocketErrorId, setPayosSocketErrorId] = useState<string>();
  const queryClient = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const nextDraftId = useRef(2);
  const [branchChoice, setBranchChoice] = useState(payosAttempt?.branchId ?? initialBranchId ?? '');
  const [drafts, setDrafts] = useState([newDraft(1)]);
  const [draftId, setDraftId] = useState(1);
  const [search, setSearch] = useState('');
  const [receipt, setReceipt] = useState<ReceiptData>();
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDialog, setShowCustomerDialog] = useState(false);
  const [showPromotions, setShowPromotions] = useState(false);
  const [warehouseChoice, setWarehouseChoice] = useState('');
  const [confirmedTotal, setConfirmedTotal] = useState<string>();
  const [notice, setNotice] = useState('');
  const [toast, setToast] = useState<{ id: number; type: ToastType; message: string }>();
  const [checkingStock, setCheckingStock] = useState(false);
  const [quantityInput, setQuantityInput] = useState<{ productId: string; value: string }>();
  const [salesShare, setSalesShare] = useState(65);
  const stockCheckActive = useRef(false);
  const requestIds = useRef(new Map<number, string>());
  const submitting = useRef(false);
  const customerKeyword = useDeferredValue(customerSearch.trim());
  const pendingSearch = useDeferredValue(search.trim());
  const draft = drafts.find(({ id }) => id === draftId) ?? drafts[0]!;

  const context = useQuery({
    queryKey: ['pos-context', user?.businessId, user?.id],
    queryFn: async () => {
      const response = await apiClient.get<
        ApiSuccess<{
          branches: RetailRecord[];
          warehouses: RetailRecord[];
          settings: { defaultWarehouseId?: string } | null;
          payosEnabled?: boolean;
        }>
      >('/pos/context');

      return response.data;
    },
  });
  const branches = (context.data?.branches ?? []).filter(
    ({ id }) => !fixedBranchId || id === fixedBranchId,
  );
  const branch = branches.find(({ id }) => id === (fixedBranchId ?? branchChoice));
  const branchId = branch?.id;
  const warehouses = (context.data?.warehouses ?? []).filter(
    (record) => record.branchId === branchId,
  );
  const warehouse = fixedLocation
    ? warehouses[0]
    : (warehouses.find(({ id }) => id === warehouseChoice) ?? warehouses[0]);
  const canEditCart = user?.permissions.includes('pos.write');
  const canPay = canEditCart && user?.permissions.includes('pos.pay');
  const canDiscount = canEditCart && user?.permissions.includes('pos.discount');
  const canPromote = canEditCart && user?.permissions.includes('pos.promotion');
  const products = useQuery({
    queryKey: ['pos-products', user?.businessId, user?.id, branchId, warehouse?.id, pendingSearch],
    queryFn: async () => {
      const result = await listResource('pos/products/search', {
        page: 1,
        limit: pendingSearch ? 12 : 3,
        keyword: pendingSearch || undefined,
        warehouseId: warehouse?.id,
        branchId,
      });

      return {
        ...result,
        data: result.data.map((product): RetailRecord => ({
          ...product,
          stockWarehouseId: warehouse?.id,
        })),
      };
    },
    enabled: Boolean(branchId),
  });
  const productRows = products.data?.data ?? [];
  const canReadCustomers = user?.permissions.includes('customers.read');
  const canCreateCustomers = user?.permissions.includes('customers.write');
  const customers = useQuery({
    queryKey: ['pos-customers', user?.businessId, user?.id, branchId, customerKeyword],
    queryFn: () =>
      crmApi.customers({
        branchId,
        page: 1,
        limit: 8,
        keyword: customerKeyword,
        status: 'ACTIVE',
        excludeWalkIn: 'true',
      }),
    enabled: Boolean(branchId && canReadCustomers && customerKeyword && !draft.customer),
  });
  const count = draft.items.reduce((total, item) => total + item.quantity, 0);
  const subtotal = draft.items.reduce((total, item) => total + lineTotal(item), 0);
  const discountValue = canDiscount ? amount(draft.discount) : 0;
  const discountError =
    draft.unit === 'percent' && discountValue > 100
      ? 'Tỷ lệ giảm giá tối đa là 100%.'
      : draft.unit === 'amount' && discountValue > subtotal
        ? 'Giảm giá không được vượt quá tiền hàng.'
        : undefined;
  const discount =
    draft.unit === 'percent'
      ? Number(((subtotal * Math.min(discountValue, 100)) / 100).toFixed(4))
      : Math.min(subtotal, discountValue);
  const taxableTotal = Math.max(0, subtotal - discount);
  const lineTax = draft.items.reduce(
    (total, item) =>
      total + Number(((lineTotal(item) * amount(item.product.taxRate)) / 100).toFixed(4)),
    0,
  );
  const tax = subtotal ? Number(((lineTax * taxableTotal) / subtotal).toFixed(4)) : 0;
  const cartPayload = {
    branchId,
    customerId: draft.customer?.id,
    promotionIds: draft.promotionIds,
    items: draft.items.map((item) => ({
      productId: item.product.id,
      quantity: String(item.quantity),
    })),
    ...(discountValue && !discountError
      ? {
          discountType: draft.unit === 'percent' ? 'PERCENTAGE' : 'FIXED_AMOUNT',
          discountValue: discountValue.toFixed(4),
        }
      : {}),
  };
  const vouchers = useQuery({
    queryKey: ['pos-vouchers', user?.businessId, user?.id, cartPayload],
    queryFn: async () => {
      const response = await apiClient.post<
        ApiSuccess<{
          vouchers: PosVoucher[];
          discountAmount: string;
          taxAmount: string;
          totalAmount: string;
          selectionError: string | null;
        }>
      >('/pos/vouchers/preview', cartPayload);

      return response.data;
    },
    enabled: Boolean(
      branchId && canPromote && !discountError && (showPromotions || draft.promotionIds.length),
    ),
  });
  const voucherQuote = draft.promotionIds.length ? vouchers.data : undefined;
  const voucherError =
    voucherQuote?.selectionError ??
    (draft.promotionIds.length && vouchers.isError
      ? normalizeApiError(vouchers.error).message
      : undefined);
  const due = Math.round(
    Number(confirmedTotal ?? voucherQuote?.totalAmount ?? (taxableTotal + tax).toFixed(4)),
  );
  const cash = draft.cash ?? String(due);
  const change = Math.max(0, amount(cash) - due);
  const payosKey = ['pos-payos', user?.businessId, user?.id, payosAttempt?.requestId];
  const startPayos = useMutation({
    mutationFn: async (attempt: PayosAttempt) =>
      (await apiClient.post<ApiSuccess<PayosCheckout>>('/pos/payos', attempt.body)).data,
    onSuccess: (checkout) =>
      queryClient.setQueryData(
        ['pos-payos', user?.businessId, user?.id, checkout.requestId],
        checkout,
      ),
    onError: (error) => {
      const failure = normalizeApiError(error);

      if (failure.code === 'PAYOS_ORDER_ALREADY_EXISTS') {
        clearPayos();
        setMethod('CASH');

        return showPaymentError(error);
      }

      if (
        [
          'PRICE_CHANGED',
          'INSUFFICIENT_STOCK',
          'PAYOS_INVALID_AMOUNT',
          'VALIDATION_ERROR',
          'PERMISSION_DENIED',
          'POS_DISCOUNT_FORBIDDEN',
          'POS_PROMOTION_FORBIDDEN',
        ].includes(failure.code)
      ) {
        clearPayos();

        return showPaymentError(error);
      }
    },
    onSettled: () => {
      submitting.current = false;
    },
  });
  const payos = useQuery({
    queryKey: payosKey,
    enabled: Boolean(payosAttempt && !startPayos.isPending && user),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<PayosCheckout>>(`/pos/payos/${payosAttempt?.requestId}`))
        .data,
    refetchOnReconnect: (query) => !query.state.data,
    refetchOnWindowFocus: false,
    retry: false,
  });

  const watchPayosId =
    payos.data?.status === 'PENDING' || payos.data?.status === 'REVIEW'
      ? payos.data.requestId
      : undefined;
  const syncPayos = useEffectEvent(async (requestId: string) => {
    if (requestId === payosAttempt?.requestId) {
      const filter = { queryKey: payosKey, exact: true };

      await queryClient.cancelQueries(filter);
      await queryClient.invalidateQueries(filter);
    }
  });

  useEffect(() => {
    if (!watchPayosId || !accessToken) {
      return;
    }

    const socket = io({
      path: '/api/v1/pos/payos/socket',
      addTrailingSlash: false,
      transports: ['websocket'],
      auth: { token: accessToken, requestId: watchPayosId },
    });

    socket.on('payos:watching', (requestId: string) => {
      if (requestId === watchPayosId) {
        setPayosSocketErrorId(undefined);
        void syncPayos(requestId);
      }
    });
    socket.on('payos:changed', (requestId: string) => {
      if (requestId === watchPayosId) {
        void syncPayos(requestId);
      }
    });
    const showSocketError = () => setPayosSocketErrorId(watchPayosId);

    socket.on('disconnect', showSocketError);
    socket.on('connect_error', (error) => {
      showSocketError();

      if (error.message === 'PAYOS_SOCKET_AUTH_FAILED') {
        void syncPayos(watchPayosId);
      }
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [accessToken, watchPayosId]);

  const cancelPayos = useMutation({
    mutationFn: async (id: string) =>
      (await apiClient.post<ApiSuccess<PayosCheckout>>(`/pos/payos/${id}/cancel`)).data,
    onSuccess: (checkout) => queryClient.setQueryData(payosKey, checkout),
    onError: (error) => {
      if (normalizeApiError(error).code === 'PAYOS_CHECKOUT_NOT_FOUND') {
        clearPayos();
        setNotice('Giao dịch QR chưa được tạo.');
      }
    },
  });
  const finishPayos = useEffectEvent((checkout: PayosCheckout) => {
    if (!payosAttempt || checkout.requestId !== payosAttempt.requestId) {
      return;
    }

    if (checkout.receipt && checkout.status === 'PAID') {
      const { branch, customer } = payosAttempt;

      clearPayos();
      cancelDraft();
      setToast(undefined);
      setReceipt({ order: checkout.receipt, branch, customer, seller: user?.fullName ?? '—' });
      void queryClient.invalidateQueries();
    } else if (checkout.status === 'CANCELLED') {
      clearPayos();
      setNotice('Mã QR đã được hủy hoặc hết hạn.');
      void queryClient.invalidateQueries({ queryKey: ['pos-products'] });
    }
  });

  useEffect(() => {
    if (payos.data) {
      finishPayos(payos.data);
    }
  }, [payos.data]);

  function clearPayos() {
    sessionStorage.removeItem(payosStorageKey);
    setPayosAttempt(null);
  }

  async function showPaymentError(error: unknown) {
    const failure = normalizeApiError(error);
    const total = failure.details[0];

    if (failure.code === 'INSUFFICIENT_STOCK') {
      notify('warning', failure.message);
    }

    setNotice(failure.message);

    if (failure.code === 'PRICE_CHANGED' && total && /^\d+(\.\d{1,4})?$/.test(total)) {
      setConfirmedTotal(total);

      if (warehouse) {
        try {
          const items = await Promise.all(
            draft.items.map(async (line) => ({
              ...line,
              product: await readStock(line.product, warehouse.id),
            })),
          );

          updateDraft((current) => ({ ...current, items }), true);
          void queryClient.invalidateQueries({ queryKey: ['pos-vouchers'] });
        } catch (refreshError) {
          notify('error', normalizeApiError(refreshError).message);
        }
      }
    }
  }

  const payment = useMutation({
    mutationFn: async (requestId: string) => {
      const result = await apiClient.post<ApiSuccess<ReceiptOrder>>('/pos/checkout', {
        requestId,
        ...cartPayload,
        warehouseId: warehouse?.id,
        note: draft.note.trim() || undefined,
        expectedTotal: String(due),
        receivedAmount: amount(cash).toFixed(4),
      });

      return result.data;
    },
    onSuccess: (order) => {
      cancelDraft();
      setToast(undefined);
      setReceipt({
        order,
        branch: branch ? label(branch) : '—',
        seller: user?.fullName ?? '—',
        customer: draft.customer?.name ?? 'Khách vãng lai',
      });
      void queryClient.invalidateQueries();
    },
    onError: showPaymentError,
    onSettled: () => {
      submitting.current = false;
    },
  });
  const canSubmit = Boolean(
    canPay &&
    warehouse &&
    count &&
    !discountError &&
    !checkingStock &&
    !payment.isPending &&
    !startPayos.isPending &&
    !payosAttempt &&
    (method === 'CASH' || (context.data?.payosEnabled && due > 0 && Number.isSafeInteger(due))) &&
    (!draft.promotionIds.length || (voucherQuote && !voucherError)),
  );

  function submitPayment() {
    if (quantityInput && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();

      return;
    }

    if (!canSubmit || submitting.current || stockCheckActive.current) {
      return;
    }

    if (method === 'CASH' && amount(cash) < due) {
      setNotice('Tiền khách đưa chưa đủ để thanh toán.');

      return;
    }

    const requestId = requestIds.current.get(draft.id) ?? crypto.randomUUID();

    if (method === 'PAYOS' && branch && warehouse) {
      const attempt = {
        requestId,
        branchId: branch.id,
        branch: label(branch),
        customer: draft.customer?.name ?? 'Khách vãng lai',
        amount: String(due),
        body: {
          requestId,
          ...cartPayload,
          warehouseId: warehouse.id,
          note: draft.note.trim() || undefined,
          expectedTotal: String(due),
        },
      };

      setNotice('');
      cancelPayos.reset();
      submitting.current = true;
      sessionStorage.setItem(payosStorageKey, JSON.stringify(attempt));
      setPayosAttempt(attempt);
      startPayos.mutate(attempt);

      return;
    }

    requestIds.current.set(draft.id, requestId);
    submitting.current = true;
    setNotice('');
    payment.mutate(requestId);
  }

  useEffect(() => {
    const element = dialog.current;
    const previousOverflow = document.body.style.overflow;

    element?.showModal();
    document.body.style.overflow = 'hidden';

    return () => {
      element?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    if (branchId) {
      searchField.current?.focus();
    }
  }, [branchId]);

  function updateDraft(update: (current: Draft) => Draft, keepTotal = false) {
    if (!keepTotal) {
      setConfirmedTotal(undefined);
      setNotice('');
    }

    setDrafts((current) => current.map((item) => (item.id === draft.id ? update(item) : item)));
  }

  function updateLine(productId: string, update: (line: Line) => Line) {
    updateDraft((current) => ({
      ...current,
      items: current.items.map((line) => (line.product.id === productId ? update(line) : line)),
    }));
  }

  function selectCustomer(customer: Customer | null) {
    updateDraft((current) => ({ ...current, customer }));
    setCustomerSearch('');
  }

  function notify(type: ToastType, message: string) {
    setToast((current) => ({ id: (current?.id ?? 0) + 1, type, message }));
  }

  function checkStock(operation: () => Promise<void>) {
    if (stockCheckActive.current || submitting.current) {
      return;
    }

    stockCheckActive.current = true;
    setCheckingStock(true);

    void operation()
      .catch((error: unknown) => notify('error', normalizeApiError(error).message))
      .finally(() => {
        stockCheckActive.current = false;
        setCheckingStock(false);
      });
  }

  async function readStock(product: RetailRecord, warehouseId: string): Promise<RetailRecord> {
    const { data } = await listResource('pos/products/search', {
      page: 1,
      limit: 1,
      productId: product.id,
      warehouseId,
      branchId,
    });
    const stock = data.find(({ id }) => id === product.id);

    return {
      ...product,
      ...stock,
      stockWarehouseId: warehouseId,
      availableQuantity: stock?.availableQuantity,
      branchQuantity: stock?.branchQuantity,
      centralQuantity: stock?.centralQuantity,
      totalQuantity: stock?.totalQuantity,
    };
  }

  function hasStock(product: RetailRecord, quantity: number) {
    if (product.availableQuantity === undefined) {
      notify('warning', `Không thể xác nhận tồn kho của ${label(product)}.`);

      return false;
    }

    const available = amount(product.availableQuantity);

    if (available < quantity) {
      notify(
        'warning',
        available === 0
          ? `${label(product)} đã hết hàng.`
          : `${label(product)} chỉ còn ${numberFormat.format(available)} trong kho bán.`,
      );

      return false;
    }

    return true;
  }

  function saveQuantity(product: RetailRecord, quantity: number, added = false) {
    if (!canEditCart) {
      return;
    }

    const existing = draft.items.find((item) => item.product.id === product.id);

    if (existing && quantity <= existing.quantity) {
      if (quantity !== existing.quantity) {
        updateLine(product.id, (line) => ({ ...line, quantity }));
      }

      return;
    }

    if (!warehouse) {
      notify('warning', 'Chọn kho xuất hàng trước khi thêm sản phẩm.');

      return;
    }

    checkStock(async () => {
      const checked = await readStock(product, warehouse.id);

      if (!hasStock(checked, quantity)) {
        if (existing) {
          updateLine(product.id, (line) => ({ ...line, product: checked }));
        }

        return;
      }

      if (existing) {
        updateLine(product.id, (line) => ({ ...line, product: checked, quantity }));
      } else {
        updateDraft((current) => ({
          ...current,
          items: [...current.items, { product: checked, quantity }],
        }));
      }

      if (added) {
        notify('success', `Đã thêm ${label(product)} vào giỏ hàng.`);
        setSearch((current) => (current === search ? '' : current));
        searchField.current?.focus();
      }
    });
  }

  function addProduct(product: RetailRecord) {
    const quantity = draft.items.find((item) => item.product.id === product.id)?.quantity ?? 0;

    saveQuantity(product, quantity + 1, true);
  }

  function changeWarehouse(warehouseId: string) {
    const lines = drafts.flatMap((item) => item.items);
    const required = new Map<string, Line>();

    for (const line of lines) {
      const previous = required.get(line.product.id);

      if (!previous || line.quantity > previous.quantity) {
        required.set(line.product.id, line);
      }
    }

    if (!required.size) {
      setWarehouseChoice(warehouseId);

      return;
    }

    checkStock(async () => {
      const checked = await Promise.all(
        [...required.values()].map(async (line) => ({
          ...line,
          product: await readStock(line.product, warehouseId),
        })),
      );
      const unavailable = checked.find((line) => !hasStock(line.product, line.quantity));

      if (unavailable) {
        return;
      }

      const byId = new Map(checked.map(({ product }) => [product.id, product]));

      setDrafts((current) =>
        current.map((item) => ({
          ...item,
          items: item.items.map((line) => ({
            ...line,
            product: byId.get(line.product.id) ?? line.product,
          })),
        })),
      );
      setWarehouseChoice(warehouseId);
      setConfirmedTotal(undefined);
      setNotice('');
    });
  }

  function resizePanels(share: number) {
    const width = (workspaceRef.current?.clientWidth ?? 0) - 64;

    if (width <= 0) {
      return;
    }

    const lower = Math.max(20, Math.min(45, (280 / width) * 100));
    const upper = Math.min(80, ((width - 330) / width) * 100);

    setSalesShare(Math.round(Math.max(lower, Math.min(upper, share))));
  }

  function cancelDraft() {
    const remaining = drafts.filter(({ id }) => id !== draft.id);
    const next = remaining.length ? remaining : [newDraft(draft.id)];

    setDrafts(next);
    activateDraft(next[0]!.id);
    requestIds.current.delete(draft.id);
  }

  function activateDraft(id: number) {
    setDraftId(id);
    setSearch('');
    setCustomerSearch('');
    setConfirmedTotal(undefined);
    setNotice('');
    setShowPromotions(false);
    setMethod('CASH');
  }

  const back = (
    <button
      className={styles.back}
      disabled={payment.isPending || Boolean(payosAttempt)}
      onClick={onClose}
      type="button"
    >
      <ArrowLeft size={16} aria-hidden /> Quay lại
    </button>
  );

  return (
    <dialog
      aria-label={branch ? 'Bán tại quầy' : 'Chọn chi nhánh bán hàng'}
      className={styles.screen}
      onCancel={(event) => {
        event.preventDefault();

        if (
          !showCustomerDialog &&
          !showPromotions &&
          !receipt &&
          !payment.isPending &&
          !payosAttempt
        ) {
          onClose();
        }
      }}
      onKeyDown={(event) => {
        if (payment.isPending || payosAttempt) {
          return;
        }

        if (event.key === 'F2' && branch) {
          event.preventDefault();
          searchField.current?.focus();
        }

        if (event.key === 'F4' && branch && method === 'CASH') {
          event.preventDefault();
          updateDraft((current) => ({ ...current, cash: null }), true);
        }

        if (event.key === 'F9' && branch) {
          event.preventDefault();
          submitPayment();
        }
      }}
      ref={dialog}
    >
      {!branch ? (
        <div className={styles.branchScreen}>
          <section className={styles.branchCard} aria-labelledby="pos-branch-title">
            <h2 id="pos-branch-title">Chọn chi nhánh bán hàng</h2>
            <p className={styles.muted}>Chọn nơi bán cho các hóa đơn tại quầy.</p>
            <div className={styles.branchList}>
              {context.isPending ? <p role="status">Đang tải chi nhánh…</p> : null}
              {context.isError ? (
                <div role="alert">
                  <p>{context.error.message}</p>
                  <button
                    className={styles.back}
                    onClick={() => void context.refetch()}
                    type="button"
                  >
                    Thử lại
                  </button>
                </div>
              ) : null}
              {context.isSuccess && branches.length === 0 ? (
                <p role="status">Chưa có chi nhánh đang hoạt động.</p>
              ) : null}
              {branches.map((record) => (
                <button
                  className={styles.control}
                  key={record.id}
                  onClick={() => setBranchChoice(record.id)}
                  type="button"
                >
                  <Store aria-hidden size={17} /> {label(record)}
                </button>
              ))}
            </div>
            {back}
          </section>
        </div>
      ) : (
        <div
          className={styles.workspace}
          inert={payment.isPending || startPayos.isPending || Boolean(payosAttempt)}
          ref={workspaceRef}
          style={
            {
              '--sales-share': `${salesShare}fr`,
              '--payment-share': `${100 - salesShare}fr`,
            } as CSSProperties
          }
        >
          <div className={styles.sales} id="pos-sales-pane">
            <section className={styles.searchPanel} aria-label="Hóa đơn và sản phẩm">
              <div className={styles.tabs} aria-label="Hóa đơn đang mở">
                {drafts.map(({ id }) => (
                  <button
                    aria-pressed={id === draft.id}
                    className={styles.tab}
                    disabled={checkingStock}
                    key={id}
                    onClick={() => activateDraft(id)}
                    type="button"
                  >
                    <Receipt aria-hidden size={16} /> Hóa đơn {id}
                  </button>
                ))}
                <button
                  aria-label="Thêm hóa đơn"
                  className={styles.iconButton}
                  disabled={checkingStock || !canEditCart}
                  onClick={() => {
                    const id = nextDraftId.current++;

                    setDrafts((current) => [...current, newDraft(id)]);
                    activateDraft(id);
                  }}
                  type="button"
                >
                  <Plus aria-hidden size={17} />
                </button>
              </div>
              <SearchList
                ariaLabel="Tìm sản phẩm theo mã, tên hoặc mã vạch"
                disabled={checkingStock}
                emptyMessage="Không tìm thấy sản phẩm."
                error={products.error?.message}
                inputRef={searchField}
                items={productRows}
                loading={products.isPending || pendingSearch !== search.trim()}
                loadingMessage="Đang tìm sản phẩm…"
                onChange={setSearch}
                onInputKeyDown={(event) => {
                  if (event.key === 'Enter' && pendingSearch === search.trim()) {
                    const exact = productRows.find((product) =>
                      [product.code, product.barcode].some(
                        (value) =>
                          String(value ?? '').toLowerCase() === pendingSearch.toLowerCase(),
                      ),
                    );
                    const product =
                      exact ?? (productRows.length === 1 ? productRows[0] : undefined);

                    if (pendingSearch && product) {
                      addProduct(product);
                    }
                  }
                }}
                onSelect={addProduct}
                overlay
                placeholder="Tìm sản phẩm [F2] (Nhập mã, tên hoặc quét mã vạch)…"
                renderItem={(product) => (
                  <CatalogItemLabel
                    imageUrl={product.imageUrl}
                    name={label(product)}
                    detail={[product.sku ?? product.code, money(amount(product.sellingPrice))]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                )}
                value={search}
              />
              {!search.trim() && productRows.length ? (
                <div className={styles.quick}>
                  <span>
                    <Sparkles aria-hidden size={14} /> Mua nhanh
                  </span>
                  {productRows.map((product) => {
                    const name = product.code
                      ? `${label(product)} (${product.code})`
                      : label(product);

                    return (
                      <button
                        key={product.id}
                        disabled={checkingStock}
                        onClick={() => addProduct(product)}
                        title={name}
                        type="button"
                      >
                        {name}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </section>

            <section
              aria-label="Giỏ hàng"
              className={styles.cart}
              data-empty={!count}
              tabIndex={count ? 0 : undefined}
            >
              {!count ? (
                <>
                  <div className={styles.cartIcon}>
                    <ShoppingCart aria-hidden size={30} />
                  </div>
                  <h2>Giỏ hàng đang trống</h2>
                  <p className={styles.muted}>
                    Nhập tên, mã sản phẩm hoặc quét mã vạch ở ô tìm kiếm để thêm sản phẩm vào đơn
                    hàng.
                  </p>
                </>
              ) : (
                <table className={styles.cartTable}>
                  <thead>
                    <tr>
                      <th scope="col">STT</th>
                      <th scope="col">Sản phẩm</th>
                      <th scope="col">Số lượng</th>
                      <th scope="col">Đơn giá</th>
                      <th scope="col">Thành tiền</th>
                      <th scope="col">
                        <span className="sr-only">Thao tác</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {draft.items.map((line, index) => {
                      const { product, quantity } = line;
                      const code = String(product.code ?? '');
                      const sku = String(product.sku ?? '');
                      const availableStock =
                        product.stockWarehouseId === warehouse?.id &&
                        product.availableQuantity !== undefined
                          ? numberFormat.format(Number(product.availableQuantity))
                          : undefined;

                      return (
                        <tr key={product.id}>
                          <td className={styles.muted}>{index + 1}</td>
                          <td className={styles.productCell}>
                            <strong>{label(product)}</strong>
                            {code || sku ? (
                              <small className={styles.muted}>
                                {[code, sku && `SKU: ${sku}`].filter(Boolean).join(' · ')}
                              </small>
                            ) : null}
                            {availableStock !== undefined ? (
                              <small className={styles.stockInfo}>
                                <span>
                                  Kho xuất khả dụng: <b>{availableStock}</b>
                                </span>
                                <span>
                                  Tồn CN: {numberFormat.format(Number(product.branchQuantity ?? 0))}
                                </span>
                                {product.centralQuantity !== undefined ? (
                                  <span>
                                    Tồn các kho:{' '}
                                    {numberFormat.format(Number(product.centralQuantity))}
                                  </span>
                                ) : null}
                                {product.totalQuantity !== undefined ? (
                                  <span>
                                    Toàn chuỗi: {numberFormat.format(Number(product.totalQuantity))}
                                  </span>
                                ) : null}
                              </small>
                            ) : null}
                          </td>
                          <td>
                            <div className={styles.stepper}>
                              <button
                                aria-label={`Giảm số lượng ${label(product)}`}
                                className={styles.control}
                                disabled={checkingStock || quantity <= 1}
                                onClick={() => saveQuantity(product, Math.max(1, quantity - 1))}
                                type="button"
                              >
                                <Minus aria-hidden size={15} />
                              </button>
                              <input
                                aria-label={`Số lượng ${label(product)}`}
                                className={styles.control}
                                disabled={checkingStock}
                                inputMode="numeric"
                                maxLength={6}
                                onBlur={(event) => {
                                  const value = event.target.value;

                                  setQuantityInput(undefined);

                                  if (value) {
                                    saveQuantity(product, Math.max(1, amount(value)));
                                  }
                                }}
                                onChange={(event) =>
                                  setQuantityInput({
                                    productId: product.id,
                                    value: event.target.value.replace(/\D/g, ''),
                                  })
                                }
                                onFocus={(event) => event.target.select()}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.currentTarget.blur();
                                  }
                                }}
                                value={
                                  quantityInput?.productId === product.id
                                    ? quantityInput.value
                                    : quantity
                                }
                              />
                              <button
                                aria-label={`Tăng số lượng ${label(product)}`}
                                className={styles.control}
                                disabled={checkingStock}
                                onClick={() => saveQuantity(product, quantity + 1)}
                                type="button"
                              >
                                <Plus aria-hidden size={15} />
                              </button>
                            </div>
                          </td>
                          <td className={styles.cartPrice}>
                            <span>{money(unitPrice(line))}</span>
                            {product.unit ? (
                              <small className={styles.muted}>/ {String(product.unit)}</small>
                            ) : null}
                            <small className={styles.muted}>
                              VAT {numberFormat.format(amount(product.taxRate))}%
                            </small>
                          </td>
                          <td className={styles.cartLineTotal}>
                            <strong>{money(lineTotal(line))}</strong>
                          </td>
                          <td>
                            <button
                              aria-label={`Xóa ${label(product)}`}
                              className={styles.iconButton}
                              disabled={checkingStock}
                              onClick={() => {
                                updateDraft((current) => ({
                                  ...current,
                                  items: current.items.filter(
                                    (item) => item.product.id !== product.id,
                                  ),
                                }));
                                notify('info', `Đã xóa ${label(product)} khỏi giỏ hàng.`);
                              }}
                              type="button"
                            >
                              <Trash2 aria-hidden size={16} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </section>
            {back}
          </div>

          <div
            aria-controls="pos-sales-pane"
            aria-label="Điều chỉnh độ rộng giỏ hàng"
            aria-orientation="vertical"
            aria-valuemax={80}
            aria-valuemin={20}
            aria-valuenow={salesShare}
            className={styles.splitter}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                event.preventDefault();
                resizePanels(salesShare + (event.key === 'ArrowRight' ? 3 : -3));
              }
            }}
            onPointerDown={(event) => {
              if (event.button === 0) {
                event.preventDefault();
                event.currentTarget.focus();
                event.currentTarget.setPointerCapture(event.pointerId);
              }
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId) && workspaceRef.current) {
                const bounds = workspaceRef.current.getBoundingClientRect();

                resizePanels(((event.clientX - bounds.left - 32) / (bounds.width - 64)) * 100);
              }
            }}
            role="separator"
            tabIndex={0}
          >
            <GripVertical aria-hidden size={14} />
          </div>
          <section aria-labelledby="pos-payment-title" className={styles.payment}>
            <header className={styles.paymentHeader}>
              <h2 id="pos-payment-title">Thông tin thanh toán</h2>
              <span className={styles.badge}>SL: {count} món</span>
            </header>
            <div className={styles.paymentBody} tabIndex={0} aria-label="Chi tiết thanh toán">
              <div className={styles.field}>
                <label htmlFor="pos-customer">Khách hàng</label>
                <SearchList
                  ariaLabel="Tìm khách hàng"
                  disabled={!canReadCustomers}
                  emptyMessage="Không tìm thấy khách hàng."
                  endAction={
                    <button
                      aria-label={draft.customer ? 'Bỏ chọn khách hàng' : 'Thêm khách hàng'}
                      className={styles.control}
                      disabled={!draft.customer && !canCreateCustomers}
                      onClick={() => {
                        if (draft.customer) {
                          selectCustomer(null);
                        } else {
                          setShowCustomerDialog(true);
                        }
                      }}
                      type="button"
                    >
                      {draft.customer ? (
                        <X aria-hidden size={17} />
                      ) : (
                        <UserPlus aria-hidden size={17} />
                      )}
                    </button>
                  }
                  error={customers.error?.message}
                  inputId="pos-customer"
                  items={customers.data?.data ?? []}
                  loading={customers.isPending || customerKeyword !== customerSearch.trim()}
                  loadingMessage="Đang tìm khách hàng…"
                  onChange={setCustomerSearch}
                  onSelect={(customer) => selectCustomer(customer)}
                  placeholder="Tìm khách hàng (Tên, SĐT)…"
                  readOnly={Boolean(draft.customer)}
                  renderItem={(customer) => (
                    <span className="grid min-w-0 gap-0.5">
                      <strong>{customer.name}</strong>
                      {customer.phone ? (
                        <small className="text-muted">{customer.phone}</small>
                      ) : null}
                    </span>
                  )}
                  showResults={Boolean(
                    !draft.customer && customerSearch.trim() && canReadCustomers,
                  )}
                  value={
                    draft.customer
                      ? [draft.customer.name, draft.customer.phone].filter(Boolean).join(' · ')
                      : customerSearch
                  }
                />
              </div>

              <div className={styles.total}>
                <span>Tổng tiền hàng</span>
                <strong>{money(subtotal)}</strong>
              </div>
              {canPromote ? (
                <button
                  className={styles.promotion}
                  aria-haspopup="dialog"
                  onClick={() => setShowPromotions(true)}
                  type="button"
                >
                  <Tag aria-hidden size={16} /> Áp dụng khuyến mãi
                  {draft.promotionIds.length ? (
                    <span>· {draft.promotionIds.length} khuyến mãi</span>
                  ) : null}
                </button>
              ) : null}
              {voucherQuote && !voucherError ? (
                <div className={styles.total}>
                  <span>Tiền giảm khuyến mãi</span>
                  <strong>{money(amount(voucherQuote.discountAmount))}</strong>
                </div>
              ) : null}
              {voucherError ? (
                <p className={styles.customerError} role="alert">
                  {voucherError}
                </p>
              ) : null}
              {canDiscount && count > 0 ? (
                <div className={styles.field}>
                  <div className={styles.total}>
                    <label htmlFor="pos-discount">Giảm giá toàn đơn</label>
                    <div className={styles.discount}>
                      {draft.unit === 'amount' ? (
                        <MoneyInput
                          className={styles.control}
                          disabled={!canDiscount}
                          id="pos-discount"
                          onValueChange={(value) =>
                            updateDraft((current) => ({
                              ...current,
                              discount: value,
                            }))
                          }
                          placeholder="0"
                          value={draft.discount}
                        />
                      ) : (
                        <input
                          className={styles.control}
                          disabled={!canDiscount}
                          id="pos-discount"
                          inputMode="numeric"
                          maxLength={3}
                          onChange={(event) =>
                            updateDraft((current) => ({
                              ...current,
                              discount: event.target.value.replace(/\D/g, ''),
                            }))
                          }
                          placeholder="0"
                          value={draft.discount}
                        />
                      )}
                      <div className={styles.units}>
                        <button
                          aria-label="Giảm theo số tiền"
                          disabled={!canDiscount}
                          aria-pressed={draft.unit === 'amount'}
                          onClick={() =>
                            updateDraft((current) =>
                              current.unit === 'amount'
                                ? current
                                : { ...current, unit: 'amount', discount: '' },
                            )
                          }
                          type="button"
                        >
                          đ
                        </button>
                        <button
                          aria-label="Giảm theo phần trăm"
                          disabled={!canDiscount}
                          aria-pressed={draft.unit === 'percent'}
                          onClick={() =>
                            updateDraft((current) =>
                              current.unit === 'percent'
                                ? current
                                : { ...current, unit: 'percent', discount: '' },
                            )
                          }
                          type="button"
                        >
                          %
                        </button>
                      </div>
                    </div>
                  </div>
                  {discountError ? (
                    <small className={styles.customerError} role="alert">
                      {discountError}
                    </small>
                  ) : null}
                  {draft.unit === 'percent' && discount > 0 && !discountError ? (
                    <div className={styles.total}>
                      <span>Tiền giảm toàn đơn</span>
                      <strong>−{money(discount)}</strong>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {count > 0 && !confirmedTotal && !voucherError ? (
                <div className={styles.total}>
                  <span>Thuế GTGT</span>
                  <strong>{money(voucherQuote ? amount(voucherQuote.taxAmount) : tax)}</strong>
                </div>
              ) : null}
              <div className={`${styles.total} ${styles.due}`}>
                <span>Khách cần trả</span>
                <strong>{money(due)}</strong>
              </div>

              <div className={styles.field}>
                <span>Phương thức thanh toán</span>
                <div className={styles.methods}>
                  <button
                    aria-pressed={method === 'CASH'}
                    className={method === 'CASH' ? styles.method : styles.control}
                    onClick={() => setMethod('CASH')}
                    type="button"
                  >
                    <Banknote aria-hidden size={16} /> Tiền mặt
                    {method === 'CASH' ? <Check aria-hidden size={15} /> : null}
                  </button>
                  <button
                    aria-pressed={method === 'PAYOS'}
                    className={method === 'PAYOS' ? styles.method : styles.control}
                    disabled={!context.data?.payosEnabled}
                    onClick={() => setMethod('PAYOS')}
                    type="button"
                  >
                    <QrCode aria-hidden size={16} /> QR payOS
                    {method === 'PAYOS' ? <Check aria-hidden size={15} /> : null}
                  </button>
                </div>
                {!context.data?.payosEnabled ? (
                  <small className={styles.muted}>Doanh nghiệp chưa cấu hình payOS.</small>
                ) : method === 'PAYOS' && (!Number.isSafeInteger(due) || due <= 0) ? (
                  <small className={styles.muted}>
                    payOS yêu cầu số tiền dương và nguyên đồng.
                  </small>
                ) : null}
              </div>
              {method === 'CASH' ? (
                <>
                  <div className={styles.field}>
                    <div className={styles.total}>
                      <label htmlFor="pos-cash">Tiền khách đưa</label>
                      <button
                        className={styles.textButton}
                        onClick={() => updateDraft((current) => ({ ...current, cash: null }), true)}
                        type="button"
                      >
                        Đủ tiền (F4)
                      </button>
                    </div>
                    <div className={styles.control}>
                      <Banknote aria-hidden size={16} />
                      <MoneyInput
                        id="pos-cash"
                        placeholder="0"
                        value={cash}
                        onValueChange={(cash) =>
                          updateDraft((current) => ({ ...current, cash }), true)
                        }
                      />
                      <span aria-hidden>đ</span>
                    </div>
                  </div>
                  <div className={`${styles.total} ${styles.change}`}>
                    <span>Tiền thừa trả khách</span>
                    <strong>{money(change)}</strong>
                  </div>
                </>
              ) : null}
              <label className={styles.field}>
                <span>
                  <Store aria-hidden size={15} /> Nơi bán <b>*</b>
                </span>
                <select
                  className={styles.control}
                  disabled={
                    checkingStock ||
                    Boolean(fixedBranchId) ||
                    drafts.some(({ items }) => items.length > 0)
                  }
                  onChange={(event) => {
                    setBranchChoice(event.target.value);
                    setDrafts((current) => current.map((item) => ({ ...item, customer: null })));
                    setCustomerSearch('');
                    setShowCustomerDialog(false);
                    setWarehouseChoice('');
                    setSearch('');
                  }}
                  required
                  value={branch.id}
                >
                  {branches.map((record) => (
                    <option key={record.id} value={record.id}>
                      {label(record)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span>
                  Kho xuất hàng <b>*</b>
                </span>
                <select
                  className={styles.control}
                  value={warehouse?.id ?? ''}
                  disabled={checkingStock || Boolean(fixedLocation)}
                  onChange={(event) => changeWarehouse(event.target.value)}
                  required
                >
                  <option value="" disabled>
                    {warehouses.length ? 'Chọn kho xuất hàng' : 'Chi nhánh chưa có kho bán'}
                  </option>
                  {warehouses.map((record) => (
                    <option key={record.id} value={record.id}>
                      Tồn tại {label(record)}
                    </option>
                  ))}
                </select>
              </label>
              <label className={styles.field}>
                <span>
                  <FileText aria-hidden size={15} /> Ghi chú đơn hàng
                </span>
                <textarea
                  className={styles.control}
                  maxLength={2000}
                  onChange={(event) =>
                    updateDraft((current) => ({ ...current, note: event.target.value }))
                  }
                  placeholder="Nhập ghi chú xuất đơn…"
                  rows={2}
                  value={draft.note}
                />
              </label>
            </div>
            <footer className={styles.paymentFooter}>
              {notice ? (
                <small className={styles.muted} role="status">
                  {notice}
                </small>
              ) : null}
              <button
                className={styles.checkout}
                data-has-items={canSubmit}
                disabled={!canSubmit}
                onClick={submitPayment}
                type="button"
              >
                {payment.isPending
                  ? 'Đang thanh toán…'
                  : method === 'PAYOS'
                    ? 'Tạo mã QR (F9)'
                    : 'Thanh toán (F9)'}
              </button>
              <button
                className={styles.cancel}
                disabled={checkingStock}
                onClick={cancelDraft}
                type="button"
              >
                Hủy đơn hàng
              </button>
            </footer>
          </section>
          {showPromotions ? (
            <CounterVoucherDialog
              vouchers={vouchers.data?.vouchers ?? []}
              selected={draft.promotionIds}
              loading={vouchers.isPending}
              error={vouchers.isError ? normalizeApiError(vouchers.error).message : undefined}
              onClose={() => setShowPromotions(false)}
              onConfirm={(promotionIds) => {
                updateDraft((current) => ({ ...current, promotionIds }));
                setShowPromotions(false);
              }}
            />
          ) : null}
          {showCustomerDialog && branchId ? (
            <CounterCustomerDialog
              branchId={branchId}
              onClose={() => setShowCustomerDialog(false)}
              onGuest={() => {
                selectCustomer(null);
                setShowCustomerDialog(false);
              }}
              onCreated={(customer) => {
                selectCustomer(customer);
                setShowCustomerDialog(false);
              }}
            />
          ) : null}
        </div>
      )}
      {payosAttempt ? (
        <CounterPayosDialog
          amount={payosAttempt.amount}
          checkout={payos.data}
          busy={startPayos.isPending || cancelPayos.isPending}
          error={
            (cancelPayos.error ?? payos.error ?? startPayos.error)
              ? normalizeApiError(cancelPayos.error ?? payos.error ?? startPayos.error).message
              : payosSocketErrorId === payosAttempt.requestId
                ? 'Mất kết nối cập nhật thanh toán. Trạng thái sẽ tự đồng bộ khi kết nối lại.'
                : undefined
          }
          onCancel={() => cancelPayos.mutate(payosAttempt.requestId)}
        />
      ) : null}
      {receipt ? <CounterReceipt data={receipt} onClose={() => setReceipt(undefined)} /> : null}
      {payment.isPending ? <Toast message="Đang xử lý…" type="loading" /> : null}
      {!payment.isPending && toast ? (
        <Toast key={toast.id} message={toast.message} type={toast.type} />
      ) : null}
    </dialog>
  );
}
