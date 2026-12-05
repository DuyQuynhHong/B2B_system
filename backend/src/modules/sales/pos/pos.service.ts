import { HttpException, Injectable } from '@nestjs/common';
import { conflict, forbidden } from '../../../common/http-errors.js';
import { PaginatedResult } from '../../../common/paginated-result.js';
import { assignedLocation } from '../../identity/auth.types.js';
import {
  assertPosCatalogPrice,
  assertPosDiscountPermission,
  OrderWorkflow,
} from '../../retail/order-workflow.service.js';
import { PaymentProcessor } from '../../retail/payment-processor.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Input, Principal, Row, Transaction } from '../../retail/retail.types.js';
import {
  allow,
  decimal,
  invalid,
  object,
  positive,
  text,
  validate,
} from '../../retail/retail.validation.js';
import * as Dto from './pos.dto.js';
import * as Queries from './pos.query.dto.js';

@Injectable()
export class PosService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly orderWorkflow: OrderWorkflow,
    private readonly payments: PaymentProcessor,
  ) {}

  searchPosProducts(principal: Principal, query: Queries.PosProductQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal, query } = context;
        const { warehouseId, branchId, productId, ...filters } = query;
        const page = await this.core.list(
          'Product',
          principal,
          filters,
          { status: 'ACTIVE', ...(productId ? { id: productId } : {}) },
          transaction,
        );

        if (typeof warehouseId !== 'string' || !(page instanceof PaginatedResult)) {
          return page;
        }

        const warehouse = await this.core.checkBranch(
          principal,
          warehouseId,
          transaction,
          typeof branchId === 'string' ? branchId : undefined,
        );
        const locationBranch = typeof branchId === 'string' ? branchId : warehouse.branchId;

        if (typeof branchId === 'string') {
          await this.core.reference('Branch', branchId, principal, transaction);
        }

        const stock = await transaction.inventory.findMany({
          where: {
            businessId: principal.businessId,
            productId: { in: page.data.map((product) => String(product.id)) },
            warehouses: {
              status: 'ACTIVE',
              isDamagedWarehouse: false,
              ...(assignedLocation(principal) && principal.branchId
                ? { branchId: principal.branchId }
                : {}),
            },
          },
          include: { warehouses: { select: { branchId: true } } },
        });
        const available = new Map<string, string>();
        const branchStock = new Map<string, ReturnType<typeof decimal>>();
        const centralStock = new Map<string, ReturnType<typeof decimal>>();
        const totalStock = new Map<string, ReturnType<typeof decimal>>();

        for (const row of stock) {
          if (row.warehouseId === warehouseId) {
            available.set(row.productId, row.quantity.minus(row.reservedQuantity).toString());
          }

          if (locationBranch && row.warehouses.branchId === locationBranch) {
            branchStock.set(
              row.productId,
              (branchStock.get(row.productId) ?? decimal(0)).plus(row.quantity),
            );
          }

          if (!principal.branchId && row.warehouses.branchId === null) {
            centralStock.set(
              row.productId,
              (centralStock.get(row.productId) ?? decimal(0)).plus(row.quantity),
            );
          }

          totalStock.set(
            row.productId,
            (totalStock.get(row.productId) ?? decimal(0)).plus(row.quantity),
          );
        }

        return new PaginatedResult(
          page.data.map((product) => ({
            ...product,
            availableQuantity: available.get(String(product.id)) ?? '0',
            branchQuantity: branchStock.get(String(product.id))?.toString() ?? '0',
            ...(!principal.branchId
              ? { centralQuantity: centralStock.get(String(product.id))?.toString() ?? '0' }
              : {}),
            ...(!assignedLocation(principal)
              ? { totalQuantity: totalStock.get(String(product.id))?.toString() ?? '0' }
              : {}),
          })),
          page.meta,
        );
      },
    );
  }

  listPosDrafts(principal: Principal, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list(
          'Order',
          principal,
          query,
          { channel: 'POS', status: 'DRAFT', createdBy: principal.userId },
          transaction,
        );
      },
    );
  }

  getPosContext(principal: Principal) {
    return this.transactions.run(
      principal,
      {},
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal } = context;

        return {
          branches: await this.core.rows('Branch', principal, { status: 'ACTIVE' }, transaction),
          warehouses: await this.core.rows(
            'Warehouse',
            principal,
            { status: 'ACTIVE', branchId: { not: null } },
            transaction,
          ),
          settings: assignedLocation(principal)
            ? null
            : await transaction.businessSetting.findUnique({
                where: { businessId: principal.businessId },
              }),
          paymentMethods: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'],
        };
      },
    );
  }

  createPosOrder(principal: Principal, body: Dto.CreatePosOrderDto) {
    return this.transactions.run(
      principal,
      { body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.createPosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        return this.orderWorkflow.createDraft(context, transaction, 'POS');
      },
    );
  }

  checkout(principal: Principal, input: Dto.CheckoutPosOrderDto) {
    const { requestId, expectedTotal, receivedAmount, promotionId, promotionIds, ...body } = input;
    const selected = promotionIds ?? (promotionId ? [promotionId] : []);

    return this.transactions.run(
      principal,
      { body: input },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.checkout', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const existing = await transaction.order.findFirst({
          where: { id: requestId, businessId: principal.businessId },
        });

        if (existing) {
          const qr = await transaction.posPayosCheckout.findUnique({
            where: { businessId_orderId: { businessId: principal.businessId, orderId: requestId } },
            select: { orderId: true },
          });

          if (
            qr ||
            existing.channel !== 'POS' ||
            existing.status !== 'COMPLETED' ||
            existing.createdBy !== principal.userId ||
            existing.branchId !== body.branchId ||
            existing.warehouseId !== body.warehouseId ||
            existing.promotionId !== (selected[0] ?? null) ||
            existing.secondPromotionId !== (selected[1] ?? null) ||
            !existing.totalAmount.eq(decimal(expectedTotal))
          ) {
            throw conflict('IDEMPOTENCY_CONFLICT', 'Mã thanh toán đã thuộc về giao dịch khác.');
          }

          const order = await this.orderWorkflow.detail(requestId, principal, transaction);

          return this.checkoutReceipt(order, requestId, principal, transaction);
        }

        this.validateCheckout(principal, body, selected);

        await this.orderWorkflow.createDraft({ ...context, body }, transaction, 'POS', {
          id: requestId,
          promotionIds: selected,
        });

        const order = await this.completePayment(
          principal,
          requestId,
          { expectedTotal, receivedAmount, method: 'CASH', idempotencyKey: `pos:${requestId}` },
          transaction,
        );

        return this.checkoutReceipt(order, requestId, principal, transaction);
      },
    );
  }

  validateCheckout(principal: Principal, body: Dto.CreatePosOrderDto, selected: string[]) {
    if (!body.branchId || !body.warehouseId || !body.items?.length) {
      invalid('Chọn chi nhánh, kho bán và ít nhất một sản phẩm.');
    }

    assertPosDiscountPermission(principal, body.discountValue);

    if (selected.length && !principal.permissions.includes('pos.promotion')) {
      throw forbidden('POS_PROMOTION_FORBIDDEN', 'Bạn không có quyền áp dụng khuyến mãi.');
    }
  }

  async checkoutReceipt(
    order: Awaited<ReturnType<OrderWorkflow['detail']>>,
    id: string,
    principal: Principal,
    transaction: Transaction,
  ) {
    const invoice = await transaction.invoice.findFirstOrThrow({
      where: { businessId: principal.businessId, orderId: id },
      select: { invoiceNo: true },
    });
    const payment = await transaction.payment.findFirst({
      where: { businessId: principal.businessId, orderId: id, idempotencyKey: `pos:${id}` },
      select: {
        amount: true,
        receivedAmount: true,
        changeAmount: true,
        method: true,
        referenceNo: true,
      },
    });
    const branch = await transaction.branch.findFirstOrThrow({
      where: { businessId: principal.businessId, id: text(order, 'branchId') },
      select: {
        name: true,
        address: true,
        phone: true,
        businesses: { select: { name: true, address: true, contactPhone: true, taxCode: true } },
      },
    });

    return {
      ...order,
      invoiceNo: invoice.invoiceNo,
      paymentMethod: payment?.method ?? 'CASH',
      paymentReference: payment?.referenceNo ?? null,
      receivedAmount: (payment?.receivedAmount ?? payment?.amount)?.toString() ?? '0',
      changeAmount: payment?.changeAmount?.toString() ?? '0',
      taxes: this.receiptTaxes(order),
      store: {
        businessName: branch.businesses.name,
        branchName: branch.name,
        address: branch.address ?? branch.businesses.address,
        phone: branch.phone ?? branch.businesses.contactPhone,
        taxCode: branch.businesses.taxCode,
      },
    };
  }

  private receiptTaxes(order: Awaited<ReturnType<OrderWorkflow['detail']>>) {
    const saved: Row = order;
    const groups = new Map<
      string,
      { base: ReturnType<typeof decimal>; tax: ReturnType<typeof decimal> }
    >();

    for (const item of order.items) {
      const rate = item.taxRate.toString();
      const group = groups.get(rate) ?? { base: decimal(0), tax: decimal(0) };
      const lineBase = item.quantity
        .mul(item.unitPrice)
        .toDecimalPlaces(4)
        .minus(item.discountAmount);

      groups.set(rate, { base: group.base.plus(lineBase), tax: group.tax.plus(item.taxAmount) });
    }

    const lineBaseTotal = [...groups.values()].reduce(
      (total, group) => total.plus(group.base),
      decimal(0),
    );
    const base = decimal(saved.subtotal)
      .minus(decimal(saved.discountAmount))
      .minus(decimal(saved.promotionDiscountAmount));
    const ratio = lineBaseTotal.isZero() ? decimal(0) : base.div(lineBaseTotal);
    let baseSoFar = decimal(0);
    let taxSoFar = decimal(0);

    return [...groups.entries()]
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([rate, group]) => {
        const previousBase = baseSoFar.toDecimalPlaces(4);
        const previousTax = taxSoFar.toDecimalPlaces(4);

        baseSoFar = baseSoFar.plus(group.base.mul(ratio));
        taxSoFar = taxSoFar.plus(group.tax.mul(ratio));

        return {
          rate,
          base: baseSoFar.toDecimalPlaces(4).minus(previousBase).toString(),
          tax: taxSoFar.toDecimalPlaces(4).minus(previousTax).toString(),
        };
      });
  }

  previewVouchers(principal: Principal, body: Dto.PreviewPosVouchersDto) {
    return this.transactions.run(
      principal,
      { body },
      { write: false, feature: 'POS' },
      async (_, transaction) => {
        if (!body.branchId) {
          invalid('Chọn chi nhánh bán hàng.');
        }

        assertPosDiscountPermission(principal, body.discountValue);

        const branchId = body.branchId;
        const now = new Date();

        await this.core.reference('Branch', branchId, principal, transaction);

        if (body.customerId) {
          await this.core.reference('Customer', body.customerId, principal, transaction);
        }

        if (!body.items?.length) {
          return {
            vouchers: [],
            discountAmount: '0',
            taxAmount: '0',
            totalAmount: '0',
            selectionError: body.promotionIds?.length ? 'Thêm sản phẩm để dùng khuyến mãi.' : null,
          };
        }

        const [promotions, catalog] = await Promise.all([
          transaction.promotion.findMany({
            where: {
              businessId: principal.businessId,
              status: 'ACTIVE',
              startAt: { lte: now },
              endAt: { gt: now },
              OR: [
                { branchId },
                { branchId: null, promotionBranches: { some: { branchId } } },
                { branchId: null, promotionBranches: { none: {} } },
              ],
            },
            include: { promotionBranches: { select: { branchId: true } } },
            orderBy: [{ name: 'asc' }, { id: 'asc' }],
          }),
          transaction.product.findMany({
            where: {
              businessId: principal.businessId,
              status: 'ACTIVE',
              id: {
                in: (body.items ?? []).flatMap((line) => (line.productId ? [line.productId] : [])),
              },
            },
            select: { id: true, categoryId: true, sellingPrice: true, taxRate: true },
          }),
        ]);
        const byId = new Map(catalog.map((product) => [product.id, product]));
        const lines = (body.items ?? []).map((line) => {
          if ('unitPrice' in line) {
            assertPosCatalogPrice(line.unitPrice);
          }

          assertPosDiscountPermission(principal, line.discountAmount);
          const product = byId.get(line.productId ?? '');

          if (!product || line.comboId) {
            invalid('Giỏ hàng có sản phẩm không còn bán.');
          }

          const price = product.sellingPrice;
          const discount = decimal(line.discountAmount);
          const net = positive(line.quantity, 'quantity')
            .mul(price)
            .toDecimalPlaces(4)
            .minus(discount);

          if (price.lt(0) || discount.lt(0) || net.lt(0)) {
            invalid('Đơn giá hoặc giảm giá dòng hàng không hợp lệ.');
          }

          return {
            productId: product.id,
            categoryId: product.categoryId,
            net,
            tax: net.mul(product.taxRate).div(100).toDecimalPlaces(4),
            discount,
          };
        });
        const net = lines.reduce((total, line) => total.plus(line.net), decimal(0));
        const rate = decimal(body.discountValue);
        const manual =
          body.discountType === 'PERCENTAGE'
            ? net.mul(rate).div(100).toDecimalPlaces(4)
            : body.discountType === 'FIXED_AMOUNT'
              ? rate
              : decimal(0);

        if (manual.lt(0) || manual.gt(net)) {
          invalid('Giảm giá đơn hàng không hợp lệ.');
        }

        const base = net.minus(manual);
        const cart = {
          branchId,
          customerId: body.customerId ?? undefined,
          base,
          hasManualDiscount: manual.gt(0) || lines.some((line) => line.discount.gt(0)),
          lines: this.orderWorkflow.allocateVoucherBalances(lines, base),
        };
        const evaluate = async (promotion: (typeof promotions)[number], balances = cart.lines) => {
          try {
            return {
              applied: await this.orderWorkflow.voucherDiscount(
                promotion,
                { ...cart, lines: balances },
                principal,
                transaction,
              ),
              reason: null,
            };
          } catch (error) {
            if (error instanceof HttpException && error.getStatus() === 409) {
              const response = error.getResponse() as { message: string };

              return { applied: null, reason: response.message };
            }

            throw error;
          }
        };
        const vouchers = await Promise.all(
          promotions.map(async ({ promotionBranches, ...promotion }) => {
            const { reason } = await evaluate({ ...promotion, promotionBranches });

            return {
              ...promotion,
              branchIds: promotionBranches.map((branch) => branch.branchId),
              branchSpecific: Boolean(promotion.branchId || promotionBranches.length),
              reason,
            };
          }),
        );
        const selected = (body.promotionIds ?? []).map((id) =>
          promotions.find((promotion) => promotion.id === id),
        );
        let selectionError: string | null = selected.some((promotion) => !promotion)
          ? 'Một khuyến mãi đã hết hạn hoặc không áp dụng tại chi nhánh này.'
          : null;
        let discountAmount = decimal(0);

        if (selected.length > 1 && selected.some((promotion) => !promotion?.allowStacking)) {
          selectionError = 'Cả hai khuyến mãi phải cho phép cộng dồn.';
        }

        if (!selectionError) {
          let balances = cart.lines;

          for (const promotion of selected) {
            const result = await evaluate(promotion!, balances);

            if (!result.applied) {
              selectionError = result.reason;
              discountAmount = decimal(0);
              break;
            }

            discountAmount = discountAmount.plus(result.applied.discount);
            balances = result.applied.lines;
          }
        }

        const afterDiscount = base.minus(discountAmount);
        const taxes = net.isZero()
          ? decimal(0)
          : lines
              .reduce((total, line) => total.plus(line.tax), decimal(0))
              .mul(afterDiscount)
              .div(net)
              .toDecimalPlaces(4);

        return {
          vouchers,
          discountAmount: discountAmount.toString(),
          taxAmount: taxes.toString(),
          totalAmount: afterDiscount.plus(taxes).toDecimalPlaces(0).toString(),
          selectionError,
        };
      },
    );
  }

  applyPosPromotion(principal: Principal, id: string, body: Dto.ApplyPosPromotionDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.applyPosPromotion', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate('Order', body, ['promotionId'], ['promotionId']);
        const promotion = await this.core.reference(
          'Promotion',
          data.promotionId,
          principal,
          transaction,
        );

        Object.assign(data, {
          promotionCode: promotion.code,
          promotionDiscountType: promotion.discountType,
          promotionDiscountValue: promotion.discountValue,
          promotionDiscountAmount: 0,
          secondPromotionId: null,
        });
        await this.orderWorkflow.location({ ...order, ...data }, principal, transaction);
        await this.core.references('Order', data, principal, transaction);
        await this.core
          .model('Order', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 lines');
          }

          const old = await transaction.orderItem.findMany({
            where: { businessId: principal.businessId, orderId: id },
            select: { id: true },
          });

          await transaction.orderItemComponent.deleteMany({
            where: {
              businessId: principal.businessId,
              orderItemId: { in: old.map((line) => line.id) },
            },
          });
          await transaction.orderItem.deleteMany({
            where: { businessId: principal.businessId, orderId: id },
          });

          for (const input of body.items as unknown[]) {
            await this.orderWorkflow.line(
              { ...order, ...data },
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  removePosPromotion(principal: Principal, id: string, body: Dto.RemovePosPromotionDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.removePosPromotion', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        allow(body, []);
        data = {
          promotionId: null,
          secondPromotionId: null,
          promotionCode: null,
          promotionDiscountType: null,
          promotionDiscountValue: null,
          promotionDiscountAmount: 0,
        };
        await this.orderWorkflow.location({ ...order, ...data }, principal, transaction);
        await this.core.references('Order', data, principal, transaction);
        await this.core
          .model('Order', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 lines');
          }

          const old = await transaction.orderItem.findMany({
            where: { businessId: principal.businessId, orderId: id },
            select: { id: true },
          });

          await transaction.orderItemComponent.deleteMany({
            where: {
              businessId: principal.businessId,
              orderItemId: { in: old.map((line) => line.id) },
            },
          });
          await transaction.orderItem.deleteMany({
            where: { businessId: principal.businessId, orderId: id },
          });

          for (const input of body.items as unknown[]) {
            await this.orderWorkflow.line(
              { ...order, ...data },
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  calculatePosOrder(principal: Principal, id: string, body: Dto.CalculatePosOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.calculatePosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        allow(body, []);
        this.core.assertState(order, ['DRAFT']);
        await this.orderWorkflow.calculate(id, principal, transaction, true);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  changePosLocation(principal: Principal, id: string, body: Dto.ChangePosLocationDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.changePosLocation', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate('Order', body, ['branchId', 'warehouseId'], ['branchId', 'warehouseId']);
        await this.orderWorkflow.location({ ...order, ...data }, principal, transaction);
        await this.core.references('Order', data, principal, transaction);
        await this.core
          .model('Order', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 lines');
          }

          const old = await transaction.orderItem.findMany({
            where: { businessId: principal.businessId, orderId: id },
            select: { id: true },
          });

          await transaction.orderItemComponent.deleteMany({
            where: {
              businessId: principal.businessId,
              orderItemId: { in: old.map((line) => line.id) },
            },
          });
          await transaction.orderItem.deleteMany({
            where: { businessId: principal.businessId, orderId: id },
          });

          for (const input of body.items as unknown[]) {
            await this.orderWorkflow.line(
              { ...order, ...data },
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  setPosCustomer(principal: Principal, id: string, body: Dto.SetPosCustomerDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.setPosCustomer', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        const data = validate('Order', body, ['customerId']);

        if (data.customerId === null) {
          data.customerId = await this.orderWorkflow.walkInCustomerId(principal, transaction);
        }

        await this.orderWorkflow.location({ ...order, ...data }, principal, transaction);
        await this.core.references('Order', data, principal, transaction);
        await this.core
          .model('Order', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 lines');
          }

          const old = await transaction.orderItem.findMany({
            where: { businessId: principal.businessId, orderId: id },
            select: { id: true },
          });

          await transaction.orderItemComponent.deleteMany({
            where: {
              businessId: principal.businessId,
              orderItemId: { in: old.map((line) => line.id) },
            },
          });
          await transaction.orderItem.deleteMany({
            where: { businessId: principal.businessId, orderId: id },
          });

          for (const input of body.items as unknown[]) {
            await this.orderWorkflow.line(
              { ...order, ...data },
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  setPosDiscount(principal: Principal, id: string, body: Dto.SetPosDiscountDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.setPosDiscount', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        let data: Input = {};

        data = validate(
          'Order',
          body,
          ['discountType', 'discountValue'],
          ['discountType', 'discountValue'],
        );
        await this.orderWorkflow.location({ ...order, ...data }, principal, transaction);
        await this.core.references('Order', data, principal, transaction);
        await this.core
          .model('Order', transaction)
          .update({ where: { id }, data: { ...data, version: { increment: 1 } } });

        if (body.items !== undefined) {
          if (!Array.isArray(body.items) || body.items.length > 200) {
            invalid('items must contain at most 200 lines');
          }

          const old = await transaction.orderItem.findMany({
            where: { businessId: principal.businessId, orderId: id },
            select: { id: true },
          });

          await transaction.orderItemComponent.deleteMany({
            where: {
              businessId: principal.businessId,
              orderItemId: { in: old.map((line) => line.id) },
            },
          });
          await transaction.orderItem.deleteMany({
            where: { businessId: principal.businessId, orderId: id },
          });

          for (const input of body.items as unknown[]) {
            await this.orderWorkflow.line(
              { ...order, ...data },
              object(input),
              principal,
              transaction,
            );
          }
        }

        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  cancelPosOrder(principal: Principal, id: string, body: Dto.CancelPosOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.cancelPosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        return this.orderWorkflow.cancel(order, body, principal, transaction);
      },
    );
  }

  addPosItem(principal: Principal, id: string, body: Dto.AddPosItemDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.addPosItem', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        await this.orderWorkflow.line(order, body, principal, transaction, params.itemId);
        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  payPosOrder(principal: Principal, id: string, body: Dto.PayPosOrderDto) {
    return this.transactions.run(
      principal,
      { params: { id }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.payPosOrder', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        return this.completePayment(
          context.principal,
          context.params.id!,
          context.body,
          transaction,
        );
      },
    );
  }

  async completePayment(
    principal: Principal,
    id: string,
    body: Input,
    transaction: Transaction,
    verifiedPayos = false,
  ) {
    const order = await this.core.get('Order', id, principal, transaction);

    if (order.channel !== 'POS') {
      throw conflict('NOT_POS_ORDER', 'This is not a POS order');
    }

    if (order.status === 'COMPLETED') {
      return this.orderWorkflow.detail(id, principal, transaction);
    }

    this.core.assertState(order, ['DRAFT', 'CONFIRMED']);
    const current =
      order.status === 'DRAFT'
        ? await this.orderWorkflow.calculate(id, principal, transaction, true)
        : order;

    if (
      body.expectedTotal !== undefined &&
      !decimal(body.expectedTotal).eq(decimal(current.totalAmount))
    ) {
      throw conflict('PRICE_CHANGED', 'Tổng tiền đã thay đổi. Kiểm tra lại trước khi thanh toán.', [
        String(current.totalAmount),
      ]);
    }

    if (decimal(current.totalAmount).gt(0)) {
      await this.payments.add(current, body, principal, transaction, true, verifiedPayos);
    } else {
      allow(body, ['idempotencyKey', 'expectedTotal', 'method', 'amount', 'receivedAmount']);
      await this.payments.updateStatus(id, principal, transaction);
    }

    const balance = await this.payments.balance(id, principal, transaction);

    if (balance.net.lt(decimal(current.totalAmount))) {
      throw conflict('PAYMENT_INCOMPLETE', 'Đơn bán tại quầy cần được thanh toán đủ.');
    }

    await this.orderWorkflow.postStock(current, principal, transaction);
    await transaction.order.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } },
    });
    await this.orderWorkflow.ensureInvoice(id, principal, transaction);

    return this.orderWorkflow.detail(id, principal, transaction);
  }

  getPosOrder(principal: Principal, id: string) {
    return this.transactions.run(
      principal,
      { params: { id } },
      { write: false, feature: 'POS' },
      async (context, transaction) => {
        const { principal, params } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  updatePosItem(principal: Principal, id: string, itemId: string, body: Dto.UpdatePosItemDto) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.updatePosItem', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        await this.core.child('OrderItem', params.itemId!, 'orderId', id, principal, transaction);
        await this.orderWorkflow.line(order, body, principal, transaction, params.itemId!);
        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }

  removePosItem(principal: Principal, id: string, itemId: string, body: Dto.RemovePosItemDto) {
    return this.transactions.run(
      principal,
      { params: { id, itemId }, body },
      {
        write: true,
        feature: 'POS',
        audit: { action: 'pos.removePosItem', resource: 'Order', model: 'Order' },
      },
      async (context, transaction) => {
        const { principal, params, body } = context;
        const id = params.id!;
        const order = await this.core.get('Order', id, principal, transaction);

        if (order.channel !== 'POS') {
          throw conflict('NOT_POS_ORDER', 'This is not a POS order');
        }

        this.core.assertState(order, ['DRAFT']);
        await this.core.child('OrderItem', params.itemId!, 'orderId', id, principal, transaction);
        allow(body, []);
        await transaction.orderItemComponent.deleteMany({
          where: { businessId: principal.businessId, orderItemId: params.itemId! },
        });
        await transaction.orderItem.deleteMany({
          where: { businessId: principal.businessId, id: params.itemId!, orderId: id },
        });
        await this.orderWorkflow.calculate(id, principal, transaction);

        return this.orderWorkflow.detail(id, principal, transaction);
      },
    );
  }
}
