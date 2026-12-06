'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ChevronRight, Crown } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import {
  planFeatures,
  planName,
  planPeriod,
  planPrice,
  type BillingCycle,
  type PlanKind,
} from '@/features/billing/plan-catalog';
import { apiClient } from '@/lib/api/client';
import type { ApiSuccess } from '@/lib/api/types';
import { appRoutes } from '@/lib/routes';

import styles from './billing.module.css';

interface Plan {
  id: string;
  code: string;
  name: string;
  billingCycle: 'MONTHLY' | 'YEARLY';
  price: string;
  maxBranches: number;
  maxWarehouses: number;
  maxProducts: number;
  maxEmployees: number;
}

interface Subscription {
  id: string;
  planId: string;
  status: string;
  endAt: string;
  planSnapshot: {
    name?: string;
    maxBranches?: number;
    maxWarehouses?: number;
    maxProducts?: number;
    maxEmployees?: number;
  };
}

interface Payment {
  id: string;
  amount: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  paymentDate: string;
  expiresAt?: string | null;
}

interface Checkout {
  paymentId: string | null;
  checkoutUrl: string | null;
  expiresAt: string | null;
  status: string;
}

const kinds: PlanKind[] = ['trial', 'plus', 'pro'];

const paymentStatusLabels: Record<Payment['status'], string> = {
  PENDING: 'Chờ thanh toán',
  COMPLETED: 'Đã thanh toán',
  FAILED: 'Thất bại',
  CANCELLED: 'Đã hủy',
};

function secondsUntil(expiresAt: string) {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000));
}

async function list<T>(path: string): Promise<T[]> {
  const result = await apiClient.get<ApiSuccess<T[]>>(`${path}?limit=100`);

  return result.data;
}

function money(amount: string): string {
  return `${new Intl.NumberFormat('vi-VN').format(Number(amount))}đ`;
}

function date(value: string): string {
  return new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' }).format(new Date(value));
}

function quota(value: number | undefined): string {
  if (value === -1) {
    return 'Không giới hạn';
  }

  return value === undefined ? '—' : new Intl.NumberFormat('vi-VN').format(value);
}

export default function BillingPage() {
  const queryClient = useQueryClient();
  const [cycle, setCycle] = useState<BillingCycle>('monthly');
  const [selected, setSelected] = useState<PlanKind | null>(null);
  const [notice, setNotice] = useState('');
  const requestKeys = useRef(new Map<string, string>());
  const [paymentId, setPaymentId] = useState<string | null>(null);
  const [checkoutLink, setCheckoutLink] = useState<string | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    const parameters = new URLSearchParams(window.location.search);
    const plan = parameters.get('plan');
    const returnedPayment = parameters.get('payment');

    if (returnedPayment && /^[0-9a-f-]{36}$/i.test(returnedPayment)) {
      setPaymentId(returnedPayment);
    }

    if (plan === 'plus' || plan === 'pro') {
      setSelected(plan);
    }

    if (parameters.get('cycle') === 'yearly') {
      setCycle('yearly');
    }
  }, []);

  const plans = useQuery({
    queryKey: ['billing', 'plans'],
    queryFn: () => list<Plan>('/subscription-plans'),
  });
  const current = useQuery({
    queryKey: ['billing', 'current'],
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<Subscription | null>>('/subscriptions/current')).data,
  });
  const subscriptions = useQuery({
    queryKey: ['billing', 'subscriptions'],
    queryFn: () => list<Subscription>('/subscriptions'),
  });
  const payments = useQuery({
    queryKey: ['billing', 'payments', subscriptions.data?.map((item) => item.id).join(',')],
    enabled: Boolean(subscriptions.data),
    queryFn: async () => {
      const groups = await Promise.all(
        (subscriptions.data ?? []).map(async (subscription) => ({
          subscription,
          items: await list<Payment>(`/subscriptions/${subscription.id}/payments`),
        })),
      );

      return groups.flatMap(({ subscription, items }) =>
        items.map((payment) => ({ ...payment, subscription })),
      );
    },
    refetchInterval: (query) =>
      query.state.data?.some((payment) => payment.status === 'PENDING') ? 5000 : false,
  });

  const trackedPayment = useQuery({
    queryKey: ['billing', 'payment', paymentId],
    enabled: Boolean(paymentId),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<Payment>>(`/subscription-payments/${paymentId}`)).data,
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 4000 : false),
  });
  const trackedStatus = trackedPayment.data?.status;
  const trackedExpiry = trackedPayment.data?.expiresAt;

  useEffect(() => {
    if (trackedStatus !== 'PENDING' || !trackedExpiry) {
      return;
    }

    const update = () => {
      setRemainingSeconds(secondsUntil(trackedExpiry));
    };

    update();
    const timer = window.setInterval(update, 1000);

    return () => window.clearInterval(timer);
  }, [trackedExpiry, trackedStatus]);

  useEffect(() => {
    if (trackedStatus && trackedStatus !== 'PENDING') {
      void queryClient.invalidateQueries({ queryKey: ['billing', 'current'] });
      void queryClient.invalidateQueries({ queryKey: ['billing', 'subscriptions'] });
      void queryClient.invalidateQueries({ queryKey: ['billing', 'payments'] });
    }
  }, [queryClient, trackedStatus]);

  async function refreshHistory() {
    await queryClient.invalidateQueries({ queryKey: ['billing', 'subscriptions'] });
    await queryClient.invalidateQueries({ queryKey: ['billing', 'payments'] });
  }

  function reservePayosTab() {
    const tab = window.open('about:blank', '_blank');

    if (tab) {
      tab.opener = null;
    }

    return tab;
  }

  async function openCheckout(checkout: Checkout, tab: Window | null) {
    setSelected(null);
    setPaymentId(checkout.paymentId);
    setRemainingSeconds(checkout.expiresAt ? secondsUntil(checkout.expiresAt) : null);
    setCheckoutLink(checkout.checkoutUrl);

    const url = new URL(window.location.href);

    url.searchParams.delete('plan');

    if (checkout.paymentId) {
      url.searchParams.set('payment', checkout.paymentId);
    } else {
      url.searchParams.delete('payment');
    }

    window.history.replaceState(window.history.state, '', url);

    if (checkout.checkoutUrl && tab && !tab.closed) {
      tab.location.replace(checkout.checkoutUrl);
    } else {
      tab?.close();
    }

    if (checkout.status === 'COMPLETED') {
      setNotice('Thanh toán thành công. Gói dịch vụ đã được kích hoạt.');
      await queryClient.invalidateQueries({ queryKey: ['billing', 'current'] });
    }

    await queryClient.invalidateQueries({ queryKey: ['billing', 'payment', checkout.paymentId] });
  }

  const resume = useMutation({
    mutationFn: async ({ id }: { id: string; tab: Window | null }) => {
      const response = await apiClient.post<ApiSuccess<Omit<Checkout, 'paymentId'>>>(
        `/subscription-payments/${id}/checkout`,
      );

      return { paymentId: id, ...response.data };
    },
    onSuccess: (checkout, { tab }) => openCheckout(checkout, tab),
    onError: (_error, { tab }) => tab?.close(),
    onSettled: refreshHistory,
  });

  const subscribe = useMutation({
    mutationFn: async ({ plan }: { plan: Plan; tab: Window | null }) => {
      const idempotencyKey = requestKeys.current.get(plan.id) ?? crypto.randomUUID();

      requestKeys.current.set(plan.id, idempotencyKey);

      const response = await apiClient.post<ApiSuccess<Checkout>>('/subscription-checkouts', {
        planId: plan.id,
        method: 'BANK_TRANSFER',
        idempotencyKey,
      });

      return response.data;
    },
    onSuccess: (checkout, { plan, tab }) => {
      requestKeys.current.delete(plan.id);

      return openCheckout(checkout, tab);
    },
    onError: (_error, { tab }) => tab?.close(),
    onSettled: refreshHistory,
  });

  const displayedSubscription =
    current.data ??
    [...(subscriptions.data ?? [])].sort(
      (left, right) => Date.parse(right.endAt) - Date.parse(left.endAt),
    )[0];
  const currentPlan = plans.data?.find((plan) => plan.id === displayedSubscription?.planId);
  const currentLimits = displayedSubscription?.planSnapshot;
  const active = Boolean(
    displayedSubscription &&
    ['ACTIVE', 'TRIAL'].includes(displayedSubscription.status) &&
    Date.parse(displayedSubscription.endAt) > Date.now(),
  );
  const selectedPlan = plans.data?.find(
    (plan) =>
      selected !== null &&
      plan.billingCycle === (cycle === 'yearly' ? 'YEARLY' : 'MONTHLY') &&
      (plan.code.toLowerCase().includes(selected) || plan.name.toLowerCase().includes(selected)),
  );
  const history = [...(payments.data ?? [])].sort(
    (left, right) => Date.parse(right.paymentDate) - Date.parse(left.paymentDate),
  );
  const countdown =
    remainingSeconds === null
      ? null
      : `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`;

  let trackedMessage = 'Đang chờ xác nhận chuyển khoản.';

  if (trackedStatus === 'COMPLETED') {
    trackedMessage =
      'Thanh toán thành công. Gói đã được kích hoạt. Thông báo xác nhận sẽ được gửi tới email tài khoản.';
  } else if (trackedStatus === 'CANCELLED') {
    trackedMessage = 'Yêu cầu chuyển khoản đã hủy. Bạn có thể tạo yêu cầu mới.';
  } else if (trackedStatus === 'FAILED') {
    trackedMessage = 'Yêu cầu thanh toán đã kết thúc. Bạn có thể chọn gói để tạo yêu cầu mới.';
  } else if (trackedPayment.isError) {
    trackedMessage = 'Không tải được trạng thái thanh toán. Hãy kiểm tra lại trong lịch sử.';
  } else if (trackedStatus === 'PENDING' && remainingSeconds === 0) {
    trackedMessage = 'Đã hết thời gian chuyển khoản. Hệ thống đang xác nhận trạng thái với PayOS.';
  }

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Gói & Thanh toán">
      <div className={styles.page}>
        <nav aria-label="Đường dẫn" className={styles.breadcrumb}>
          <Link href={appRoutes.dashboard}>Trang chủ</Link>
          <ChevronRight size={14} /> Cài đặt <ChevronRight size={14} /> Gói & Thanh toán
        </nav>
        <h1>Gói & Thanh toán</h1>
        <p className={styles.subtitle}>Quản lý gói đăng ký và thông tin thanh toán</p>
        {paymentId ? (
          <div className={styles.notice}>
            <p role="status">{trackedMessage}</p>
            {trackedStatus === 'PENDING' && countdown && remainingSeconds !== 0 ? (
              <p>
                Thời gian còn lại <time>{countdown}</time>
              </p>
            ) : null}
            {checkoutLink &&
            (trackedStatus === 'PENDING' || !trackedStatus) &&
            remainingSeconds !== 0 ? (
              <a href={checkoutLink} rel="noopener noreferrer" target="_blank">
                Mở trang PayOS
              </a>
            ) : null}
          </div>
        ) : null}

        <div className={styles.overview}>
          <section className={styles.panel}>
            <h2>Gói hiện tại</h2>
            <p>Thông tin gói đăng ký của bạn.</p>
            {current.isLoading ? <p>Đang tải...</p> : null}
            {current.isError ? <p role="alert">Không tải được gói hiện tại.</p> : null}
            {displayedSubscription ? (
              <>
                <div className={styles.currentName}>
                  <Crown size={20} />
                  <strong>
                    {currentPlan?.name ?? displayedSubscription.planSnapshot?.name ?? 'Gói dịch vụ'}
                  </strong>
                  <span>
                    {active
                      ? displayedSubscription.status === 'TRIAL'
                        ? 'Đang dùng thử'
                        : 'Đang hoạt động'
                      : 'Chưa có gói đang hoạt động'}
                  </span>
                </div>
                {!active ? (
                  <div className={styles.alert}>
                    <AlertTriangle size={20} />
                    <p>Bạn cần một gói đang hoạt động để sử dụng đầy đủ tính năng.</p>
                  </div>
                ) : (
                  <p>Sử dụng đến {date(displayedSubscription.endAt)}</p>
                )}
                <div className={styles.limits}>
                  <div>
                    Chi nhánh
                    <strong>{quota(currentLimits?.maxBranches ?? currentPlan?.maxBranches)}</strong>
                  </div>
                  <div>
                    Kho
                    <strong>
                      {quota(currentLimits?.maxWarehouses ?? currentPlan?.maxWarehouses)}
                    </strong>
                  </div>
                  <div>
                    Sản phẩm
                    <strong>{quota(currentLimits?.maxProducts ?? currentPlan?.maxProducts)}</strong>
                  </div>
                  <div>
                    Nhân viên
                    <strong>
                      {quota(currentLimits?.maxEmployees ?? currentPlan?.maxEmployees)}
                    </strong>
                  </div>
                </div>
              </>
            ) : null}
          </section>
          <section className={styles.panel}>
            <h2>Lịch sử thanh toán</h2>
            <p>Các giao dịch nâng cấp gói gần nhất.</p>
            {subscriptions.isLoading || payments.isLoading ? <p>Đang tải lịch sử...</p> : null}
            {subscriptions.isError || payments.isError ? (
              <p role="alert">Không tải được lịch sử thanh toán.</p>
            ) : null}
            {history.length === 0 && !subscriptions.isLoading && !payments.isLoading ? (
              <p>Chưa có giao dịch thanh toán.</p>
            ) : null}
            <div className={styles.history}>
              {history.slice(0, 5).map((payment) => (
                <div className={styles.historyRow} key={payment.id}>
                  <div>
                    <strong>{payment.subscription.planSnapshot?.name ?? 'Gói dịch vụ'}</strong>
                    <small>{date(payment.paymentDate)}</small>
                  </div>
                  <div>
                    <strong>{money(payment.amount)}</strong>
                    <span>{paymentStatusLabels[payment.status]}</span>
                    {payment.status === 'PENDING' &&
                    !(payment.id === paymentId && remainingSeconds === 0) ? (
                      <div>
                        <button
                          className="text-sm underline"
                          disabled={resume.isPending || subscribe.isPending}
                          onClick={() => resume.mutate({ id: payment.id, tab: reservePayosTab() })}
                          type="button"
                        >
                          Tiếp tục chuyển khoản
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
            {resume.isError ? <p role="alert">{resume.error.message}</p> : null}
          </section>
        </div>

        <section className={styles.plans}>
          <div className={styles.plansHead}>
            <div>
              <h2>Các gói dịch vụ</h2>
              <p>Nâng cấp để mở rộng tính năng và giới hạn sử dụng.</p>
            </div>
            <div aria-label="Chu kỳ thanh toán" className={styles.switch} role="group">
              <button
                aria-pressed={cycle === 'monthly'}
                className={cycle === 'monthly' ? styles.selected : ''}
                onClick={() => setCycle('monthly')}
                type="button"
              >
                Hàng tháng
              </button>
              <button
                aria-pressed={cycle === 'yearly'}
                className={cycle === 'yearly' ? styles.selected : ''}
                onClick={() => setCycle('yearly')}
                type="button"
              >
                Hàng năm <span>-20%</span>
              </button>
            </div>
          </div>
          {notice ? (
            <p className={styles.notice} role="status">
              {notice}
            </p>
          ) : null}
          {plans.isError ? <p role="alert">Không tải được danh sách gói dịch vụ.</p> : null}
          <div className={styles.planGrid}>
            {kinds.map((kind) => (
              <article className={styles.planCard} key={kind}>
                <h3>
                  {kind === 'trial' ? 'Dùng Thử' : planName(kind, cycle)}{' '}
                  {kind === 'plus' ? <span>Phổ biến</span> : null}
                </h3>
                <strong className={styles.price}>{planPrice(kind, cycle)}</strong>
                <p>{planPeriod(kind, cycle)}</p>
                <button
                  className={kind === 'plus' ? 'text-primary-foreground' : undefined}
                  disabled={kind === 'trial' || plans.isLoading}
                  onClick={() => setSelected(kind)}
                  type="button"
                >
                  {kind === 'trial' ? 'Gói dùng thử' : `Nâng cấp lên ${planName(kind, cycle)}`}
                </button>
                <ul>
                  {planFeatures[kind].map((feature) => (
                    <li key={feature}>
                      <Check size={16} />
                      {feature}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </section>

        {selected ? (
          <div className={styles.backdrop} onClick={() => setSelected(null)} role="presentation">
            <div
              aria-labelledby="billing-dialog-title"
              aria-modal="true"
              className={styles.dialog}
              onClick={(event) => event.stopPropagation()}
              role="dialog"
            >
              <h2 id="billing-dialog-title">Đăng ký gói {planName(selected, cycle)}</h2>
              <p>
                Giá gói:{' '}
                <strong>
                  {selectedPlan ? money(selectedPlan.price) : planPrice(selected, cycle)}
                </strong>{' '}
                / {cycle === 'yearly' ? 'năm' : 'tháng'}
              </p>
              <p>
                Hệ thống sẽ tạo yêu cầu thanh toán bằng chuyển khoản ngân hàng. Gói được kích hoạt
                sau khi thanh toán được xác nhận. Thời hạn chuyển khoản là 10 phút.
              </p>
              {!selectedPlan ? (
                <p role="alert">Gói này chưa có trong hệ thống. Vui lòng liên hệ quản trị viên.</p>
              ) : null}
              {subscribe.isError ? <p role="alert">{subscribe.error.message}</p> : null}
              <div className={styles.dialogActions}>
                <button onClick={() => setSelected(null)} type="button">
                  Đóng
                </button>
                <button
                  className="text-primary-foreground"
                  disabled={!selectedPlan || subscribe.isPending || resume.isPending}
                  onClick={() =>
                    selectedPlan && subscribe.mutate({ plan: selectedPlan, tab: reservePayosTab() })
                  }
                  type="button"
                >
                  {subscribe.isPending ? 'Đang xử lý...' : 'Chuyển khoản qua payOS'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </ProtectedAuthShell>
  );
}
