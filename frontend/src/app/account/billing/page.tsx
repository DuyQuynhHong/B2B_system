'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Check, ChevronRight, Crown } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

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
  status: string;
  paymentDate: string;
}

interface Checkout {
  paymentId: string | null;
  checkoutUrl: string | null;
  status: string;
}

const kinds: PlanKind[] = ['trial', 'plus', 'pro'];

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
  const [requestKey, setRequestKey] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);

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
  });

  const trackedPayment = useQuery({
    queryKey: ['billing', 'payment', paymentId],
    enabled: Boolean(paymentId),
    queryFn: async () =>
      (await apiClient.get<ApiSuccess<Payment>>(`/subscription-payments/${paymentId}`)).data,
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 4000 : false),
  });
  const trackedStatus = trackedPayment.data?.status;

  useEffect(() => {
    if (trackedStatus && trackedStatus !== 'PENDING') {
      void queryClient.invalidateQueries({ queryKey: ['billing', 'current'] });
      void queryClient.invalidateQueries({ queryKey: ['billing', 'subscriptions'] });
      void queryClient.invalidateQueries({ queryKey: ['billing', 'payments'] });
    }
  }, [queryClient, trackedStatus]);

  async function openCheckout(checkout: Checkout) {
    setSelected(null);
    setRequestKey(null);
    setPaymentId(checkout.paymentId);
    await queryClient.invalidateQueries({ queryKey: ['billing', 'payments'] });
    await queryClient.invalidateQueries({ queryKey: ['billing', 'payment', checkout.paymentId] });

    if (checkout.checkoutUrl) {
      window.location.assign(checkout.checkoutUrl);
    } else if (checkout.status === 'COMPLETED') {
      setNotice('Thanh toán thành công. Gói dịch vụ đã được kích hoạt.');
      await queryClient.invalidateQueries({ queryKey: ['billing', 'current'] });
    }
  }

  const resume = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiClient.post<ApiSuccess<Omit<Checkout, 'paymentId'>>>(
        `/subscription-payments/${id}/checkout`,
      );

      return { paymentId: id, ...response.data };
    },
    onSuccess: openCheckout,
  });

  const subscribe = useMutation({
    mutationFn: async (plan: Plan) => {
      const idempotencyKey = requestKey ?? crypto.randomUUID();

      setRequestKey(idempotencyKey);

      const response = await apiClient.post<ApiSuccess<Checkout>>('/subscription-checkouts', {
        planId: plan.id,
        method: 'BANK_TRANSFER',
        idempotencyKey,
      });

      return response.data;
    },
    onSuccess: openCheckout,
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
          <p className={styles.notice} role="status">
            {trackedStatus === 'COMPLETED'
              ? 'Thanh toán thành công. Gói đã được kích hoạt. Thông báo xác nhận sẽ được gửi tới email tài khoản.'
              : trackedStatus === 'FAILED'
                ? 'Yêu cầu thanh toán đã kết thúc. Bạn có thể chọn gói để tạo yêu cầu mới.'
                : trackedPayment.isError
                  ? 'Không tải được trạng thái thanh toán. Hãy kiểm tra lại trong lịch sử.'
                  : 'Đang chờ xác nhận chuyển khoản.'}
          </p>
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
            <p>Các hóa đơn gần nhất của tài khoản.</p>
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
                    <span>
                      {payment.status === 'COMPLETED'
                        ? 'Đã thanh toán'
                        : payment.status === 'FAILED'
                          ? 'Thất bại'
                          : 'Chờ thanh toán'}
                    </span>
                    {payment.status === 'PENDING' ? (
                      <div>
                        <button
                          className="text-sm underline"
                          disabled={resume.isPending}
                          onClick={() => resume.mutate(payment.id)}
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
                sau khi thanh toán được xác nhận.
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
                  disabled={!selectedPlan || subscribe.isPending}
                  onClick={() => selectedPlan && subscribe.mutate(selectedPlan)}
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
