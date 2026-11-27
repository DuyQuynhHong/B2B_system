import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APIError, PayOS, type PaymentLink, type Webhook } from '@payos/node';
import { createHash, randomInt } from 'node:crypto';
import type { PosPayosCheckout } from '../../../../generated/prisma/client.js';
import { badRequest, conflict, notFound, serviceUnavailable } from '../../../common/http-errors.js';
import { PrismaService } from '../../../database/prisma.service.js';
import { OrderWorkflow } from '../../retail/order-workflow.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { decimal } from '../../retail/retail.validation.js';
import { payosCheckoutFor, PosPayosGateway } from './pos-payos.gateway.js';
import type { PayosPosOrderDto } from './pos.dto.js';
import { PosService } from './pos.service.js';

const expiryMs = 10 * 60_000;

@Injectable()
export class PosPayosService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PosPayosService.name);

  private readonly client?: PayOS;

  private timer?: ReturnType<typeof setInterval>;

  private sweeping = false;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly transactions: RetailTransactions,
    private readonly workflow: OrderWorkflow,
    private readonly core: RetailCore,
    private readonly pos: PosService,
    private readonly gatewayEvents: PosPayosGateway,
  ) {
    const clientId = config.get<string>('PAYOS_CLIENT_ID')?.trim();
    const apiKey = config.get<string>('PAYOS_API_KEY')?.trim();
    const checksumKey = config.get<string>('PAYOS_CHECKSUM_KEY')?.trim();

    if (clientId && apiKey && checksumKey) {
      this.client = new PayOS({
        clientId,
        apiKey,
        checksumKey,
        timeout: 5000,
        maxRetries: 0,
        baseURL: 'https://api-merchant.payos.vn',
        logLevel: 'off',
      });
    }
  }

  async enabled(businessId: string) {
    return Boolean(this.client && (await this.resolveBusinessIds()).includes(businessId));
  }

  onModuleInit() {
    if (this.client) {
      this.timer = setInterval(() => void this.sweepExpired(), 60_000);
      this.timer.unref();
    }
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  async start(principal: Principal, input: PayosPosOrderDto) {
    const client = await this.gateway(principal.businessId);
    const { requestId, expectedTotal, promotionId, promotionIds, ...body } = input;
    const requestHash = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const selected = promotionIds ?? (promotionId ? [promotionId] : []);
    const intent = await this.transactions.run(
      principal,
      { params: { id: requestId }, body: input },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.payos.start', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const existing = await transaction.posPayosCheckout.findFirst({
          where: { orderId: requestId, businessId: principal.businessId },
        });

        if (existing) {
          const order = await this.core.get('Order', requestId, principal, transaction);

          if (order.createdBy !== principal.userId || existing.requestHash !== requestHash) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'Mã yêu cầu đã được dùng cho giao dịch khác.');
          }

          return existing;
        }

        if (
          await transaction.order.findUnique({ where: { id: requestId }, select: { id: true } })
        ) {
          throw conflict('PAYOS_ORDER_ALREADY_EXISTS', 'Mã yêu cầu đã được dùng cho một đơn khác.');
        }

        this.pos.validateCheckout(principal, body, selected);
        await this.workflow.createDraft({ ...context, body }, transaction, 'POS', {
          id: requestId,
          promotionIds: selected,
        });
        const order = await this.workflow.calculate(requestId, principal, transaction, true);
        const amount = decimal(order.totalAmount);

        if (!amount.eq(decimal(expectedTotal))) {
          throw conflict(
            'PRICE_CHANGED',
            'Tổng tiền đã thay đổi. Kiểm tra lại trước khi thanh toán.',
            [amount.toString()],
          );
        }

        if (amount.lte(0) || !amount.isInteger() || !Number.isSafeInteger(amount.toNumber())) {
          throw badRequest('PAYOS_INVALID_AMOUNT', 'payOS yêu cầu số tiền dương và nguyên đồng.');
        }

        await this.workflow.reserve(requestId, principal, transaction, true);
        await transaction.order.update({
          where: { id: requestId },
          data: { status: 'CONFIRMED', version: { increment: 1 } },
        });

        return transaction.posPayosCheckout.create({
          data: {
            orderId: requestId,
            businessId: principal.businessId,
            providerCode: BigInt(randomInt(1_000_000_000_000, 99_999_999_999_999)),
            requestHash,
            amount,
            expiresAt: new Date(Date.now() + expiryMs),
          },
        });
      },
    );

    if (intent.status !== 'PENDING' || intent.linkId || intent.expiresAt.getTime() <= Date.now()) {
      return this.refresh(principal, requestId);
    }

    const returnUrl = `${this.config.getOrThrow<string>('FRONTEND_URL')}/check-out`;
    let link;

    try {
      link = await client.paymentRequests.create({
        orderCode: Number(intent.providerCode),
        amount: intent.amount.toNumber(),
        description: intent.providerCode.toString(36).toUpperCase(),
        returnUrl,
        cancelUrl: returnUrl,
        expiredAt: Math.floor(intent.expiresAt.getTime() / 1000),
      });
    } catch {
      return this.refresh(principal, requestId);
    }

    this.checkLink(intent, link.paymentLinkId, link.orderCode, link.amount);
    await this.prisma.posPayosCheckout.updateMany({
      where: {
        orderId: requestId,
        businessId: principal.businessId,
        status: 'PENDING',
        OR: [{ linkId: null }, { linkId: link.paymentLinkId }],
      },
      data: { linkId: link.paymentLinkId, qrCode: link.qrCode },
    });

    return this.refresh(principal, requestId);
  }

  async refresh(principal: Principal, id: string, cancel = false) {
    const client = await this.gateway(principal.businessId);
    const intent = await this.prisma.posPayosCheckout.findFirst({
      where: payosCheckoutFor(principal, id),
    });

    if (!intent) {
      throw notFound('PAYOS_CHECKOUT_NOT_FOUND', 'Không tìm thấy giao dịch QR.');
    }

    const status = await this.reconcile(principal, intent, client, cancel);

    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false },
      async (_, transaction) => {
        const latest = await transaction.posPayosCheckout.findUniqueOrThrow({
          where: { orderId: id },
        });
        const order = await this.workflow.detail(id, principal, transaction);

        return {
          requestId: id,
          status: latest.status === 'PENDING' ? status : latest.status,
          amount: latest.amount.toString(),
          expiresAt: latest.expiresAt,
          qrCode: latest.qrCode,
          checkoutUrl: latest.linkId
            ? `https://pay.payos.vn/web/${encodeURIComponent(latest.linkId)}`
            : null,
          receipt:
            latest.status === 'PAID'
              ? await this.pos.checkoutReceipt(order, id, principal, transaction)
              : null,
        };
      },
    );
  }

  async webhook(body: unknown) {
    const client = this.client;

    if (!client) {
      throw serviceUnavailable('PAYOS_DISABLED', 'Hệ thống chưa cấu hình payOS.');
    }

    let event;

    try {
      event = await client.webhooks.verify(body as Webhook);
    } catch {
      throw badRequest('PAYOS_SIGNATURE', 'Chữ ký webhook payOS không hợp lệ.');
    }

    if (event.code === '00' && event.currency === 'VND' && Number.isSafeInteger(event.orderCode)) {
      const businessIds = await this.resolveBusinessIds();

      if (!businessIds.length) {
        return { acknowledged: true };
      }

      const intent = await this.prisma.posPayosCheckout.findFirst({
        where: {
          businessId: { in: businessIds },
          providerCode: BigInt(event.orderCode),
          status: { in: ['PENDING', 'CANCELLED'] },
        },
        include: { orders: { select: { createdBy: true } } },
      });

      if (intent && (!intent.linkId || intent.linkId === event.paymentLinkId)) {
        if (intent.status === 'CANCELLED') {
          this.logger.warn(
            `payOS received a transfer after cancellation for order ${intent.orderId}; reconcile manually`,
          );
        } else {
          const status = await this.reconcile(
            this.actor(intent),
            intent,
            client,
            false,
            event.paymentLinkId,
          );

          if (status === 'REVIEW') {
            this.gatewayEvents.changed(intent.orderId);
          }
        }
      }
    }

    return { acknowledged: true };
  }

  private async reconcile(
    principal: Principal,
    intent: PosPayosCheckout,
    client: PayOS,
    cancel = false,
    webhookLinkId?: string,
  ) {
    if (intent.status !== 'PENDING') {
      return intent.status;
    }

    let link: PaymentLink;

    try {
      link = await client.paymentRequests.get(Number(intent.providerCode));
    } catch (error) {
      if (error instanceof APIError && (error.status === 404 || error.code === '20')) {
        if (!intent.linkId && Date.now() >= intent.expiresAt.getTime() + 60_000) {
          await this.finish(principal, intent, 'CANCELLED');

          return 'CANCELLED';
        }

        return 'PENDING';
      }

      throw serviceUnavailable(
        'PAYOS_UNAVAILABLE',
        'Chưa kết nối được payOS. Hãy kiểm tra lại trạng thái giao dịch.',
      );
    }

    this.checkLink(intent, link.id, link.orderCode, link.amount);

    if (webhookLinkId && webhookLinkId !== link.id) {
      throw conflict('PAYOS_MISMATCH', 'Mã giao dịch payOS không khớp.');
    }

    if (
      (cancel || Date.now() >= intent.expiresAt.getTime()) &&
      link.status === 'PENDING' &&
      link.amountPaid === 0
    ) {
      try {
        link = await client.paymentRequests.cancel(link.id, 'Hủy thanh toán tại quầy');
      } catch {
        throw serviceUnavailable(
          'PAYOS_UNAVAILABLE',
          'Chưa xác nhận được hủy QR. Hãy kiểm tra lại trạng thái giao dịch.',
        );
      }

      this.checkLink(intent, link.id, link.orderCode, link.amount);
    }

    if (link.status === 'PAID' && intent.amount.eq(link.amountPaid)) {
      await this.finish(principal, intent, 'PAID', link);

      return 'PAID';
    }

    if (['CANCELLED', 'EXPIRED', 'FAILED'].includes(link.status) && link.amountPaid === 0) {
      await this.finish(principal, intent, 'CANCELLED', link);

      return 'CANCELLED';
    }

    await this.prisma.posPayosCheckout.updateMany({
      where: {
        orderId: intent.orderId,
        businessId: intent.businessId,
        status: 'PENDING',
        linkId: null,
      },
      data: { linkId: link.id },
    });

    return link.amountPaid > 0 || link.status === 'PAID' ? 'REVIEW' : 'PENDING';
  }

  private async finish(
    principal: Principal,
    intent: PosPayosCheckout,
    status: 'PAID' | 'CANCELLED',
    link?: PaymentLink,
  ) {
    const changed = await this.transactions.run(
      principal,
      { params: { id: intent.orderId } },
      {
        write: true,
        requireSubscription: false,
        audit: {
          action: status === 'PAID' ? 'pos.payos.paid' : 'pos.payos.cancelled',
          resource: 'Order',
          model: 'Order',
        },
      },
      async (_, transaction) => {
        const latest = await transaction.posPayosCheckout.findUniqueOrThrow({
          where: { orderId: intent.orderId },
        });

        if (latest.status !== 'PENDING') {
          return false;
        }

        await transaction.posPayosCheckout.update({
          where: { orderId: intent.orderId },
          data: { status, linkId: link?.id ?? latest.linkId },
        });

        if (status === 'PAID') {
          await this.pos.completePayment(
            principal,
            intent.orderId,
            {
              expectedTotal: intent.amount.toString(),
              amount: intent.amount.toString(),
              method: 'BANK_TRANSFER',
              idempotencyKey: `pos:${intent.orderId}`,
              referenceNo: link?.id,
            },
            transaction,
            true,
          );

          return true;
        }

        const order = await this.core.get('Order', intent.orderId, principal, transaction);

        await this.workflow.cancel(order, {}, principal, transaction);

        return true;
      },
    );

    if (changed) {
      this.gatewayEvents.changed(intent.orderId);
    }
  }

  private async sweepExpired() {
    const client = this.client;

    if (!client || this.sweeping) {
      return;
    }

    this.sweeping = true;

    try {
      const businessIds = await this.resolveBusinessIds();

      if (!businessIds.length) {
        return;
      }

      const expired = await this.prisma.posPayosCheckout.findMany({
        where: {
          businessId: { in: businessIds },
          status: 'PENDING',
          expiresAt: { lte: new Date() },
        },
        include: { orders: { select: { createdBy: true } } },
        orderBy: [{ lastCheckedAt: { sort: 'asc', nulls: 'first' } }, { expiresAt: 'asc' }],
        take: 20,
      });

      for (const intent of expired) {
        try {
          await this.prisma.posPayosCheckout.updateMany({
            where: { orderId: intent.orderId, status: 'PENDING' },
            data: { lastCheckedAt: new Date() },
          });
          await this.reconcile(this.actor(intent), intent, client);
        } catch {
          this.logger.warn(`payOS reconciliation pending for order ${intent.orderId}`);
        }
      }
    } catch {
      this.logger.warn('payOS expiry reconciliation will retry');
    } finally {
      this.sweeping = false;
    }
  }

  private actor(intent: PosPayosCheckout & { orders: { createdBy: string } }): Principal {
    return {
      sessionId: '',
      businessId: intent.businessId,
      userId: intent.orders.createdBy,
      branchId: null,
      permissions: [],
    };
  }

  private async resolveBusinessIds() {
    const select = { businessId: true };
    const merchants = await this.prisma.posPayosMerchant.findMany({ select });

    if (merchants.length) {
      return merchants.map(({ businessId }) => businessId);
    }

    await this.prisma.$executeRaw`
      WITH candidates AS (SELECT id FROM businesses ORDER BY id LIMIT 2)
      INSERT INTO pos_payos_merchant (business_id)
      SELECT id FROM candidates
      WHERE (SELECT count(*) FROM candidates) = 1
        AND NOT EXISTS (SELECT 1 FROM pos_payos_checkouts)
        AND NOT EXISTS (SELECT 1 FROM pos_payos_merchant)
      ON CONFLICT (business_id) DO NOTHING
    `;

    const configured = await this.prisma.posPayosMerchant.findMany({ select });

    return configured.map(({ businessId }) => businessId);
  }

  private async gateway(businessId: string) {
    if (!this.client || !(await this.enabled(businessId))) {
      throw serviceUnavailable('PAYOS_DISABLED', 'Doanh nghiệp chưa cấu hình payOS.');
    }

    return this.client;
  }

  private checkLink(intent: PosPayosCheckout, id: string, code: number, amount: number) {
    if (
      !id ||
      code !== Number(intent.providerCode) ||
      !intent.amount.eq(amount) ||
      (intent.linkId && intent.linkId !== id)
    ) {
      throw conflict('PAYOS_MISMATCH', 'Thông tin giao dịch payOS không khớp với đơn hàng.');
    }
  }
}
