import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APIError, PayOS, type PaymentLink, type Webhook } from '@payos/node';
import type { SubscriptionCheckout } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound, serviceUnavailable } from '../../../common/http-errors.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import type { Principal, Transaction } from '../../retail/retail.types.js';
import { SubscriptionPolicy } from '../../retail/subscription-policy.service.js';

const checkoutDuration = 10 * 60_000;
const emailRetryInterval = 60_000;

@Injectable()
export class SubscriptionCheckoutService implements OnModuleInit, OnModuleDestroy {
  private readonly client?: PayOS;

  private readonly logger = new Logger(SubscriptionCheckoutService.name);

  private emailTimer?: ReturnType<typeof setInterval>;

  private expiryTimer?: ReturnType<typeof setInterval>;

  private expiryCursor?: string;

  private expiring = false;

  private sending = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly core: RetailCore,
    private readonly policy: SubscriptionPolicy,
  ) {
    const clientId = config.get<string>('SUBSCRIPTION_PAYOS_CLIENT_ID')?.trim();
    const apiKey = config.get<string>('SUBSCRIPTION_PAYOS_API_KEY')?.trim();
    const checksumKey = config.get<string>('SUBSCRIPTION_PAYOS_CHECKSUM_KEY')?.trim();

    if (clientId && apiKey && checksumKey) {
      this.client = new PayOS({ clientId, apiKey, checksumKey, timeout: 5000, maxRetries: 0 });
    }
  }

  onModuleInit() {
    if (!this.client) {
      return;
    }

    this.emailTimer = setInterval(() => void this.sendReceipts(), 15_000);
    this.emailTimer.unref();
    this.expiryTimer = setInterval(() => void this.sweepExpired(), 5_000);
    this.expiryTimer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.emailTimer);
    clearInterval(this.expiryTimer);
  }

  ensureAvailable() {
    this.payos();

    if (!this.emailSettings()) {
      throw serviceUnavailable(
        'BILLING_EMAIL_UNAVAILABLE',
        'Chưa cấu hình email xác nhận thanh toán.',
      );
    }
  }

  async reconcileExpired(principal: Principal) {
    const checkout = await this.prisma.subscriptionCheckout.findFirst({
      where: {
        closedAt: null,
        expiresAt: { lte: new Date() },
        payment: { businessId: principal.businessId, status: 'PENDING' },
      },
    });

    if (checkout) {
      await this.reconcile(checkout);
    }
  }

  async reserve(principal: Principal, paymentId: string, transaction: Transaction) {
    const open = await transaction.subscriptionCheckout.findFirst({
      where: {
        closedAt: null,
        payment: { businessId: principal.businessId, status: 'PENDING' },
      },
      select: { paymentId: true },
    });

    if (open) {
      throw conflict(
        'BILLING_CHECKOUT_OPEN',
        'Hãy xử lý yêu cầu chuyển khoản đang chờ trong lịch sử thanh toán.',
      );
    }

    const user = await transaction.user.findUniqueOrThrow({
      where: { businessId_id: { businessId: principal.businessId, id: principal.userId } },
      select: { email: true },
    });

    if (!user.email || !this.emailSettings()) {
      throw serviceUnavailable(
        'BILLING_EMAIL_UNAVAILABLE',
        'Chưa thể gửi xác nhận đến email của tài khoản.',
      );
    }

    return transaction.subscriptionCheckout.create({
      data: {
        paymentId,
        email: user.email,
        expiresAt: new Date(Date.now() + checkoutDuration),
      },
    });
  }

  async start(principal: Principal, paymentId: string) {
    const client = this.payos();
    const previous = await this.prisma.subscriptionCheckout.findFirst({
      where: {
        closedAt: null,
        payment: { businessId: principal.businessId, status: 'PENDING' },
      },
    });

    if (
      previous &&
      ((previous.paymentId === paymentId && previous.providerLinkId) ||
        previous.expiresAt.getTime() <= Date.now())
    ) {
      await this.reconcile(previous);
    }

    const reserved = await this.core.run(
      principal,
      async (transaction) => {
        const payment = await transaction.subscriptionPayment.findFirst({
          where: { id: paymentId, businessId: principal.businessId },
          include: { checkout: true },
        });

        if (!payment) {
          throw notFound('SUBSCRIPTION_PAYMENT_NOT_FOUND', 'Không tìm thấy yêu cầu thanh toán.');
        }

        if (payment.status !== 'PENDING') {
          return { payment, checkout: null };
        }

        if (payment.method !== 'BANK_TRANSFER' || payment.currency !== 'VND') {
          throw badRequest(
            'BILLING_PAYMENT_METHOD',
            'Yêu cầu thanh toán này không hỗ trợ chuyển khoản.',
          );
        }

        if (payment.checkout) {
          return { payment, checkout: payment.checkout };
        }

        const checkout = await this.reserve(principal, paymentId, transaction);

        return { payment, checkout };
      },
      false,
    );
    const { payment, checkout } = reserved;

    if (!checkout) {
      return { status: payment.status, checkoutUrl: null, expiresAt: null };
    }

    const amount = payment.amount.toNumber();

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw badRequest('BILLING_PAYMENT_AMOUNT', 'Số tiền chuyển khoản không hợp lệ.');
    }

    if (checkout.expiresAt.getTime() <= Date.now()) {
      throw conflict(
        'BILLING_CHECKOUT_EXPIRED',
        'Yêu cầu đã hết hạn. Hãy tạo yêu cầu thanh toán mới.',
      );
    }

    if (checkout.providerLinkId) {
      return {
        status: payment.status,
        checkoutUrl: this.checkoutUrl(checkout.providerLinkId),
        expiresAt: checkout.expiresAt,
      };
    }

    const returnUrl = new URL('/account/billing', this.config.getOrThrow<string>('FRONTEND_URL'));

    returnUrl.searchParams.set('payment', paymentId);

    let link: { id: string; orderCode: number; amount: number };

    try {
      const created = await client.paymentRequests.create({
        orderCode: checkout.orderCode,
        amount,
        description: `IK ${checkout.orderCode}`,
        cancelUrl: returnUrl.href,
        returnUrl: returnUrl.href,
        expiredAt: Math.floor(checkout.expiresAt.getTime() / 1000),
      });

      link = { id: created.paymentLinkId, orderCode: created.orderCode, amount: created.amount };
    } catch {
      link = await this.retrieve(checkout.orderCode);
    }

    this.checkLink(checkout, link, amount);
    await this.prisma.subscriptionCheckout.updateMany({
      where: { paymentId, providerLinkId: null, closedAt: null },
      data: { providerLinkId: link.id },
    });

    return {
      status: payment.status,
      checkoutUrl: this.checkoutUrl(link.id),
      expiresAt: checkout.expiresAt,
    };
  }

  async webhook(body: unknown) {
    const client = this.payos();
    let event;

    try {
      event = await client.webhooks.verify(body as Webhook);
    } catch {
      throw badRequest('BILLING_PAYOS_SIGNATURE', 'Chữ ký xác nhận chuyển khoản không hợp lệ.');
    }

    if (event.code === '00' && event.currency === 'VND' && Number.isSafeInteger(event.orderCode)) {
      const checkout = await this.prisma.subscriptionCheckout.findUnique({
        where: { orderCode: event.orderCode },
      });

      if (checkout && !checkout.closedAt) {
        await this.reconcile(checkout, event.paymentLinkId, event.reference);
      }
    }

    return { acknowledged: true };
  }

  private async sweepExpired() {
    if (this.expiring) {
      return;
    }

    this.expiring = true;

    try {
      const expired = await this.prisma.subscriptionCheckout.findMany({
        where: { closedAt: null, expiresAt: { lte: new Date() }, payment: { status: 'PENDING' } },
        orderBy: [{ expiresAt: 'asc' }, { paymentId: 'asc' }],
        ...(this.expiryCursor ? { cursor: { paymentId: this.expiryCursor }, skip: 1 } : {}),
        take: 10,
      });

      this.expiryCursor = expired.length === 10 ? expired.at(-1)?.paymentId : undefined;

      for (const checkout of expired) {
        try {
          await this.reconcile(checkout);
        } catch {
          this.logger.warn('Unable to reconcile an expired subscription payment. Will retry.');
        }
      }
    } catch {
      this.expiryCursor = undefined;
      this.logger.warn('Unable to check expired subscription payments. Will retry.');
    } finally {
      this.expiring = false;
    }
  }

  private async reconcile(checkout: SubscriptionCheckout, linkId?: string, referenceNo?: string) {
    const payment = await this.prisma.subscriptionPayment.findUniqueOrThrow({
      where: { id: checkout.paymentId },
    });

    if (payment.status !== 'PENDING') {
      return;
    }

    let link: PaymentLink;

    try {
      link = await this.payos().paymentRequests.get(checkout.orderCode);
    } catch (error) {
      const absent = error instanceof APIError && (error.status === 404 || error.code === '20');

      if (!absent || linkId || checkout.providerLinkId) {
        throw this.unavailable();
      }

      if (Date.now() > checkout.expiresAt.getTime() + 60_000) {
        await this.finish(checkout, payment.businessId, null);
      }

      return;
    }

    this.checkLink(checkout, link, payment.amount.toNumber());

    if (linkId && link.id !== linkId) {
      throw conflict('BILLING_PAYOS_MISMATCH', 'Mã chuyển khoản không khớp.');
    }

    if (link.status === 'PENDING' && link.amountPaid === 0 && checkout.expiresAt <= new Date()) {
      link = await this.payos().paymentRequests.cancel(checkout.orderCode, 'Het han thanh toan');
      this.checkLink(checkout, link, payment.amount.toNumber());
    }

    if (
      link.status === 'PAID' &&
      payment.amount.eq(link.amountPaid) &&
      link.amountRemaining === 0
    ) {
      await this.finish(checkout, payment.businessId, referenceNo || link.id);
      void this.sendReceipts();
    } else if (['CANCELLED', 'EXPIRED', 'FAILED'].includes(link.status) && link.amountPaid === 0) {
      await this.finish(
        checkout,
        payment.businessId,
        null,
        link.status === 'FAILED' ? 'FAILED' : 'CANCELLED',
      );
    }
  }

  private async finish(
    checkout: SubscriptionCheckout,
    businessId: string,
    referenceNo: string | null,
    unpaidStatus: 'CANCELLED' | 'FAILED' = 'CANCELLED',
  ) {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${businessId}, 0))::text`;
      const current = await transaction.subscriptionCheckout.findUniqueOrThrow({
        where: { paymentId: checkout.paymentId },
        include: { payment: true },
      });

      if (current.closedAt || current.payment.status !== 'PENDING') {
        return;
      }

      const now = new Date();

      if (referenceNo === null) {
        await transaction.subscriptionPayment.update({
          where: { id: current.paymentId },
          data: { status: unpaidStatus },
        });
        await transaction.subscriptionCheckout.update({
          where: { paymentId: current.paymentId },
          data: { closedAt: now },
        });

        return;
      }

      const result = await this.policy.activateConfirmedPayment(
        current.payment,
        referenceNo,
        transaction,
      );
      const snapshot = result.subscription.planSnapshot as { name?: string };
      const plan = snapshot.name ?? 'iKiot';
      const amount = new Intl.NumberFormat('vi-VN').format(current.payment.amount.toNumber());
      const endDate = new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'long',
        timeZone: 'Asia/Ho_Chi_Minh',
      }).format(result.subscription.endAt);

      await transaction.subscriptionCheckout.update({
        where: { paymentId: current.paymentId },
        data: {
          closedAt: now,
          emailNextAttempt: now,
          emailText: `iKiot đã nhận ${amount} ₫. Gói ${plan} đã được kích hoạt đến ${endDate}. Mã giao dịch: ${referenceNo}.`,
        },
      });
    });
  }

  private async sendReceipts() {
    const delivery = this.emailSettings();

    if (this.sending || !delivery) {
      return;
    }

    this.sending = true;

    try {
      const now = new Date();
      const pending = await this.prisma.subscriptionCheckout.findMany({
        where: { emailSentAt: null, emailNextAttempt: { lte: now }, emailText: { not: null } },
        orderBy: { emailNextAttempt: 'asc' },
        take: 10,
      });

      for (const receipt of pending) {
        const claim = await this.prisma.subscriptionCheckout.updateMany({
          where: {
            paymentId: receipt.paymentId,
            emailSentAt: null,
            emailNextAttempt: { lte: now },
          },
          data: { emailNextAttempt: new Date(Date.now() + emailRetryInterval) },
        });

        if (!claim.count) {
          continue;
        }

        try {
          const response = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${delivery.key}`,
              'Content-Type': 'application/json',
              'Idempotency-Key': `subscription-${receipt.paymentId}`,
            },
            body: JSON.stringify({
              from: delivery.from,
              to: [receipt.email],
              subject: 'iKiot đã xác nhận thanh toán gói',
              text: receipt.emailText,
            }),
            signal: AbortSignal.timeout(8000),
          });

          if (response.ok) {
            await this.prisma.subscriptionCheckout.update({
              where: { paymentId: receipt.paymentId },
              data: { emailSentAt: new Date(), emailNextAttempt: null },
            });
          } else {
            this.logger.warn(`Subscription receipt delivery returned HTTP ${response.status}`);
          }
        } catch {
          this.logger.warn('Subscription receipt delivery will retry.');
        }
      }
    } catch {
      this.logger.warn('Unable to process subscription receipt queue.');
    } finally {
      this.sending = false;
    }
  }

  private emailSettings() {
    const key = this.config.get<string>('LOGIN_OTP_RESEND_API_KEY');
    const from = this.config.get<string>('LOGIN_OTP_FROM');

    return key && from ? { key, from } : null;
  }

  private checkoutUrl(id: string) {
    return `https://pay.payos.vn/web/${encodeURIComponent(id)}`;
  }

  private checkLink(
    checkout: SubscriptionCheckout,
    link: { id: string; orderCode: number; amount: number },
    amount: number,
  ) {
    if (
      link.orderCode !== checkout.orderCode ||
      link.amount !== amount ||
      (checkout.providerLinkId && checkout.providerLinkId !== link.id)
    ) {
      throw conflict('BILLING_PAYOS_MISMATCH', 'Thông tin chuyển khoản không khớp với yêu cầu.');
    }
  }

  private async retrieve(orderCode: number) {
    try {
      return await this.payos().paymentRequests.get(orderCode);
    } catch {
      throw this.unavailable();
    }
  }

  private payos() {
    if (!this.client) {
      throw serviceUnavailable(
        'BILLING_PAYOS_DISABLED',
        'Chưa cấu hình kênh thanh toán gói iKiot.',
      );
    }

    return this.client;
  }

  private unavailable() {
    return serviceUnavailable(
      'BILLING_PAYOS_UNAVAILABLE',
      'Chưa kết nối được kênh thanh toán gói.',
    );
  }
}
