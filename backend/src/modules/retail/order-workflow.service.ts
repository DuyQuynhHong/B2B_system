import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../../../generated/prisma/client.js';
import * as Enums from '../../../generated/prisma/enums.js';
import { conflict, forbidden } from '../../common/http-errors.js';
import { CatalogRules } from './catalog-rules.service.js';
import { requireEligibleShipper } from './delivery-assignee.js';
import { PaymentProcessor } from './payment-processor.service.js';
import { RetailCore } from './retail-core.service.js';
import type { Input, OperationInput, Principal, Row, Transaction } from './retail.types.js';
import {
  allow,
  decimal,
  invalid,
  object,
  positive,
  text,
  uuid,
  validate,
} from './retail.validation.js';
import { WALK_IN_CUSTOMER } from './walk-in-customer.js';

type VoucherLine = {
  productId: string | null;
  categoryId?: string | null;
  net: ReturnType<typeof decimal>;
};

export function assertPosDiscountPermission(principal: Principal, discount: unknown) {
  if (!decimal(discount).isZero() && !principal.permissions.includes('pos.discount')) {
    throw forbidden('POS_DISCOUNT_FORBIDDEN', 'Bạn không có quyền giảm giá tại quầy.');
  }
}

export function assertPosCatalogPrice(unitPrice: unknown) {
  if (unitPrice !== undefined) {
    invalid('Đơn giá bán tại quầy được lấy từ danh mục hàng hóa.');
  }
}

@Injectable()
export class OrderWorkflow {
  constructor(
    private readonly core: RetailCore,
    private readonly catalog: CatalogRules,
    private readonly payments: PaymentProcessor,
  ) {}

  async walkInCustomerId(principal: Principal, transaction: Transaction) {
    const customer = await transaction.customer.findUniqueOrThrow({
      where: { businessId_code: { businessId: principal.businessId, code: WALK_IN_CUSTOMER.code } },
      select: { id: true },
    });

    return customer.id;
  }

  async detail(id: string, principal: Principal, transaction: Transaction) {
    const order = await this.core.get('Order', id, principal, transaction);
    const isPos = order.channel === 'POS';
    const canReadCustomer = principal.permissions.includes('customers.read');
    const locations = await transaction.order.findUniqueOrThrow({
      where: { id },
      select: {
        branches: { select: { name: true, address: true } },
        customers: { select: { code: true, name: true, phone: true } },
        warehouses: { select: { name: true } },
        users: { select: { fullName: true } },
        responsible: { select: { fullName: true } },
        seller: { select: { fullName: true } },
        deliveries: { select: { users: { select: { fullName: true } } } },
      },
    });
    const items = await transaction.orderItem.findMany({
      where: { businessId: principal.businessId, orderId: id },
      include: { orderItemComponents: true },
    });

    const warehouseName = locations.warehouses?.name ?? null;
    const walkIn =
      isPos && (!order.customerId || locations.customers?.code === WALK_IN_CUSTOMER.code);

    return {
      ...order,
      scheduledAt: isPos ? null : order.scheduledAt,
      branchName: locations.branches.name,
      branchAddress: locations.branches.address,
      customerName: walkIn
        ? WALK_IN_CUSTOMER.name
        : canReadCustomer
          ? (locations.customers?.name ?? null)
          : null,
      customerPhone: canReadCustomer ? (locations.customers?.phone ?? null) : null,
      warehouseName,
      creatorName: locations.users.fullName,
      responsibleName: locations.responsible?.fullName ?? locations.users.fullName,
      sellerName: locations.seller?.fullName ?? null,
      shipperName: isPos ? null : (locations.deliveries?.users?.fullName ?? null),
      items: items.map((item) => ({ ...item, warehouseName })),
    };
  }

  async staffOptions(branchId: string, principal: Principal, transaction: Transaction) {
    await this.core.reference('Branch', branchId, principal, transaction);

    return transaction.user.findMany({
      where: {
        businessId: principal.businessId,
        status: 'ACTIVE',
        roles: { status: 'ACTIVE' },
        ...(principal.managedLocation || principal.workLocation
          ? { branchId }
          : { OR: [{ branchId }, { branchId: null }] }),
      },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
  }

  async voucherDiscount(
    promotion: Row,
    cart: {
      branchId: string;
      customerId?: string;
      orderId?: string;
      base: ReturnType<typeof decimal>;
      hasManualDiscount: boolean;
      lines: VoucherLine[];
    },
    principal: Principal,
    transaction: Transaction,
  ) {
    await this.catalog.assertPromotionBranch(promotion, cart.branchId, transaction);

    if (!cart.lines.length) {
      throw conflict('PROMOTION_EMPTY_CART', 'Thêm sản phẩm để dùng khuyến mãi.');
    }

    if (cart.base.lt(decimal(promotion.minOrderAmount ?? 0))) {
      throw conflict('PROMOTION_MINIMUM', 'Giá trị giỏ hàng chưa đạt mức tối thiểu.');
    }

    if (!promotion.allowStacking && cart.hasManualDiscount) {
      throw conflict('PROMOTION_STACKING', 'Khuyến mãi này không áp dụng cùng giảm giá khác.');
    }

    const promotionId = text(promotion, 'id');
    const usage = {
      businessId: principal.businessId,
      OR: [{ promotionId }, { secondPromotionId: promotionId }],
      ...(cart.orderId ? { id: { not: cart.orderId } } : {}),
      status: { not: Enums.OrderStatus.CANCELLED },
    };

    if (
      typeof promotion.usageLimit === 'number' &&
      (await transaction.order.count({ where: usage })) >= promotion.usageLimit
    ) {
      throw conflict('PROMOTION_LIMIT', 'Khuyến mãi đã hết lượt sử dụng.');
    }

    if (typeof promotion.perCustomerLimit === 'number') {
      const customer = cart.customerId
        ? await transaction.customer.findUnique({
            where: { id: cart.customerId, businessId: principal.businessId },
            select: { code: true },
          })
        : null;

      if (!cart.customerId || !customer || customer.code === WALK_IN_CUSTOMER.code) {
        throw conflict('PROMOTION_CUSTOMER_REQUIRED', 'Chọn khách hàng để áp dụng khuyến mãi.');
      }

      if (
        (await transaction.order.count({ where: { ...usage, customerId: cart.customerId } })) >=
        promotion.perCustomerLimit
      ) {
        throw conflict('PROMOTION_CUSTOMER_LIMIT', 'Khách hàng đã dùng hết lượt khuyến mãi.');
      }
    }

    let eligibleLines = cart.lines;

    if (promotion.scope === 'CATEGORY' || promotion.scope === 'PRODUCT') {
      const categories = new Set<string>([
        ...((promotion.categoryIds as string[] | undefined) ?? []),
        ...(typeof promotion.categoryId === 'string' ? [promotion.categoryId] : []),
      ]);
      const products = new Set<string>((promotion.productIds as string[] | undefined) ?? []);

      eligibleLines = cart.lines.filter((line) =>
        promotion.scope === 'CATEGORY'
          ? Boolean(line.categoryId && categories.has(line.categoryId))
          : Boolean(line.productId && products.has(line.productId)),
      );

      if (!eligibleLines.length) {
        throw conflict('PROMOTION_TARGET', 'Giỏ hàng chưa có sản phẩm thuộc phạm vi khuyến mãi.');
      }
    }

    const eligible = eligibleLines.reduce((total, line) => total.plus(line.net), decimal(0));
    const discount = this.catalog.promotionDiscount(promotion, eligible, cart.base);
    const balances = this.allocateVoucherBalances(eligibleLines, eligible.minus(discount));
    const byLine = new Map(eligibleLines.map((line, index) => [line, balances[index]!]));

    return { discount, lines: cart.lines.map((line) => byLine.get(line) ?? line) };
  }

  allocateVoucherBalances(lines: VoucherLine[], balance: ReturnType<typeof decimal>) {
    const net = lines.reduce((total, line) => total.plus(line.net), decimal(0));

    if (net.eq(balance) || net.isZero()) {
      return lines;
    }

    let accumulated = decimal(0);
    let allocated = decimal(0);

    return lines.map((line) => {
      accumulated = accumulated.plus(line.net);
      const next = accumulated.mul(balance).div(net).toDecimalPlaces(4);
      const available = next.minus(allocated);

      allocated = next;

      return { ...line, net: available };
    });
  }

  async ensureInvoice(id: string, principal: Principal, transaction: Transaction) {
    const where = { businessId: principal.businessId, orderId: id };
    const existing = await transaction.invoice.findFirst({ where });

    if (existing) {
      return existing;
    }

    const order = await transaction.order.findUniqueOrThrow({ where: { id } });
    const [business, customer, items] = await Promise.all([
      transaction.business.findUniqueOrThrow({ where: { id: principal.businessId } }),
      order.customerId
        ? transaction.customer.findUnique({ where: { id: order.customerId } })
        : Promise.resolve(null),
      transaction.orderItem.findMany({ where }),
    ]);
    const snapshot = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

    return transaction.invoice.create({
      data: {
        ...where,
        invoiceNo: order.code,
        invoiceDate: new Date(),
        ...(order.channel === 'POS' && order.status === 'COMPLETED'
          ? { status: Enums.InvoiceStatus.ISSUED, issuedAt: order.completedAt ?? new Date() }
          : {}),
        subtotal: order.subtotal,
        discountAmount: order.discountAmount.plus(order.promotionDiscountAmount),
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
        shippingFee: order.shippingFee,
        roundingAdjustment: order.roundingAdjustment,
        sellerSnapshot: snapshot(business),
        buyerSnapshot: snapshot(
          customer && customer.code !== WALK_IN_CUSTOMER.code ? customer : WALK_IN_CUSTOMER,
        ),
        itemsSnapshot: snapshot(items),
      },
    });
  }

  async calculate(
    id: string,
    principal: Principal,
    transaction: Transaction,
    refreshPrices = false,
  ) {
    const order = await this.core.get('Order', id, principal, transaction);
    let lines = await transaction.orderItem.findMany({
      where: { businessId: principal.businessId, orderId: id },
    });

    if (refreshPrices) {
      if (!lines.length) {
        throw conflict('EMPTY_ORDER', 'Order must contain at least one item');
      }

      for (const line of lines) {
        const product = await this.core.reference(
          line.itemType === 'PRODUCT' ? 'Product' : 'Combo',
          line.productId ?? line.comboId,
          principal,
          transaction,
        );
        const useOverride = order.channel !== 'POS' && line.priceOverridden;
        const unitPrice = useOverride ? line.unitPrice : decimal(product.sellingPrice);
        const taxRate =
          order.channel === 'POS' && line.itemType === 'PRODUCT'
            ? decimal(product.taxRate)
            : line.taxRate;
        const net = line.quantity.mul(unitPrice).toDecimalPlaces(4).minus(line.discountAmount);

        if (net.lt(0)) {
          invalid('Line discount exceeds the current price');
        }

        const taxAmount = net.mul(taxRate).div(100).toDecimalPlaces(4);

        await transaction.orderItem.update({
          where: { id: line.id },
          data: {
            unitPrice,
            taxRate,
            taxAmount,
            lineTotal: net.plus(taxAmount),
            priceOverridden: useOverride,
          },
        });
        await this.components(line.id, order, principal, transaction);
      }

      lines = await transaction.orderItem.findMany({
        where: { businessId: principal.businessId, orderId: id },
      });
    }

    const subtotal = lines.reduce(
      (total, line) => total.plus(line.quantity.mul(line.unitPrice).toDecimalPlaces(4)),
      decimal(0),
    );
    const lineDiscount = lines.reduce((total, line) => total.plus(line.discountAmount), decimal(0));
    const net = subtotal.minus(lineDiscount);
    const manual =
      order.discountType === 'PERCENTAGE'
        ? net.mul(decimal(order.discountValue)).div(100).toDecimalPlaces(4)
        : order.discountType === 'FIXED_AMOUNT'
          ? decimal(order.discountValue)
          : decimal(0);

    if (manual.gt(net)) {
      invalid('Order discount exceeds the remaining value');
    }

    let promotionAmount = decimal(0);
    const promotionData: Input = {};

    if (order.promotionId) {
      const ids = [order.promotionId, order.secondPromotionId].filter(
        (id): id is string => typeof id === 'string',
      );
      const promos = await transaction.promotion.findMany({
        where: { businessId: principal.businessId, id: { in: ids } },
      });
      const selected = ids.map((promotionId) =>
        promos.find((promotion) => promotion.id === promotionId),
      );
      const primary = selected[0];

      if (!primary || selected.some((promotion) => !promotion)) {
        throw conflict('PROMOTION_UNAVAILABLE', 'Khuyến mãi không còn tồn tại.');
      }

      if (selected.length > 1 && selected.some((promotion) => !promotion?.allowStacking)) {
        throw conflict('PROMOTION_STACKING', 'Cả hai khuyến mãi phải cho phép cộng dồn.');
      }

      const products = await transaction.product.findMany({
        where: {
          businessId: principal.businessId,
          id: { in: lines.flatMap((line) => (line.productId ? [line.productId] : [])) },
        },
        select: { id: true, categoryId: true },
      });
      const categories = new Map(products.map((product) => [product.id, product.categoryId]));
      const base = net.minus(manual);
      let voucherLines = this.allocateVoucherBalances(
        lines.map((line) => ({
          productId: line.productId,
          categoryId: line.productId ? categories.get(line.productId) : undefined,
          net: line.quantity.mul(line.unitPrice).toDecimalPlaces(4).minus(line.discountAmount),
        })),
        base,
      );

      for (const promotion of selected) {
        const result = await this.voucherDiscount(
          promotion!,
          {
            orderId: id,
            branchId: text(order, 'branchId'),
            customerId: typeof order.customerId === 'string' ? order.customerId : undefined,
            base,
            hasManualDiscount: lineDiscount.plus(manual).gt(0),
            lines: voucherLines,
          },
          principal,
          transaction,
        );

        promotionAmount = promotionAmount.plus(result.discount);
        voucherLines = result.lines;
      }

      Object.assign(promotionData, {
        promotionCode: primary.code,
        promotionDiscountType: primary.discountType,
        promotionDiscountValue: primary.discountValue,
      });
    }

    const shippingFee = decimal(order.shippingFee ?? 0);
    const finalNet = net.minus(manual).minus(promotionAmount);
    const taxAmount = net.isZero()
      ? decimal(0)
      : lines
          .reduce((total, line) => total.plus(line.taxAmount), decimal(0))
          .mul(finalNet)
          .div(net)
          .toDecimalPlaces(4);
    const exactTotal = finalNet.plus(taxAmount).plus(shippingFee);
    const totalAmount = order.channel === 'POS' ? exactTotal.toDecimalPlaces(0) : exactTotal;

    return this.core.model('Order', transaction).update({
      where: { id },
      data: {
        ...promotionData,
        subtotal,
        discountAmount: lineDiscount.plus(manual),
        promotionDiscountAmount: promotionAmount,
        taxAmount,
        totalAmount,
        roundingAdjustment: totalAmount.minus(exactTotal),
        version: { increment: 1 },
      },
    });
  }

  async postStock(order: Row, principal: Principal, transaction: Transaction) {
    if (order.stockPostedAt) {
      return;
    }

    const warehouseId = uuid(order.warehouseId, 'warehouseId');

    const stockPrincipal = await this.orderStockPrincipal(order, principal, transaction);

    await this.release(text(order, 'id'), principal, transaction);
    const lines = await transaction.orderItem.findMany({
      where: { businessId: principal.businessId, orderId: text(order, 'id') },
      include: { orderItemComponents: true },
    });

    if (!lines.length || lines.some((line) => !line.orderItemComponents.length)) {
      throw conflict('EMPTY_ORDER_COMPONENTS', 'Order item stock components are missing');
    }

    for (const line of lines) {
      let cost = decimal(0);

      for (const component of line.orderItemComponents) {
        const inventory = await this.core.stock(
          stockPrincipal,
          warehouseId,
          component.productId,
          transaction,
        );
        const quantity = line.quantity.mul(component.quantityPerItem).toDecimalPlaces(3);

        if (
          order.channel === 'POS' &&
          inventory.quantity.minus(inventory.reservedQuantity).lt(quantity)
        ) {
          throw conflict('INSUFFICIENT_STOCK', `${line.itemName} không đủ tồn kho để thanh toán.`);
        }

        cost = cost.plus(inventory.averageCost.mul(component.quantityPerItem));
        await transaction.orderItemComponent.update({
          where: { id: component.id },
          data: { unitCost: inventory.averageCost },
        });
        await this.core.move(
          stockPrincipal,
          transaction,
          warehouseId,
          component.productId,
          quantity.negated(),
          'SALE_OUT',
          'ORDER',
          text(order, 'id'),
          `sale:${text(order, 'id')}:${line.id}:${component.productId}`,
          inventory.averageCost,
          line.id,
        );
      }

      await transaction.orderItem.update({
        where: { id: line.id },
        data: { costPrice: cost.toDecimalPlaces(4) },
      });
    }

    await transaction.order.update({
      where: { id: text(order, 'id') },
      data: { stockPostedAt: new Date() },
    });
  }

  async complete(order: Row, principal: Principal, transaction: Transaction) {
    const id = text(order, 'id');

    if (order.status === 'COMPLETED') {
      return this.detail(id, principal, transaction);
    }

    this.core.assertState(order, ['CONFIRMED', 'PACKING', 'READY_TO_DELIVER', 'DELIVERING']);
    const delivery = await transaction.delivery.findFirst({
      where: { businessId: principal.businessId, orderId: id },
    });

    if (delivery && delivery.status !== 'DELIVERED') {
      throw conflict('DELIVERY_INCOMPLETE', 'Complete the delivery before completing this order');
    }

    const balance = await this.payments.updateStatus(id, principal, transaction);

    if (balance.net.lt(decimal(order.totalAmount))) {
      throw conflict('PAYMENT_INCOMPLETE', 'Order still has an outstanding balance');
    }

    await this.postStock(order, principal, transaction);
    await transaction.order.update({
      where: { id },
      data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } },
    });

    return this.detail(id, principal, transaction);
  }

  async cancel(order: Row, body: Input, principal: Principal, transaction: Transaction) {
    allow(body, ['reason', 'restock']);
    const id = text(order, 'id');
    const checkout = await transaction.posPayosCheckout.findUnique({
      where: { businessId_orderId: { businessId: principal.businessId, orderId: id } },
      select: { status: true },
    });

    if (checkout?.status === 'PENDING') {
      throw conflict('PAYOS_PENDING', 'Hãy hủy mã QR payOS trước khi hủy đơn.');
    }

    if (order.status === 'CANCELLED') {
      return this.detail(id, principal, transaction);
    }

    this.core.assertState(order, [
      'DRAFT',
      'CONFIRMED',
      'PACKING',
      'READY_TO_DELIVER',
      'DELIVERING',
    ]);
    const balance = await this.payments.balance(id, principal, transaction);

    if (balance.net.gt(0)) {
      throw conflict(
        'ORDER_HAS_PAYMENTS',
        'Reverse outstanding payments before canceling this order',
      );
    }

    await this.release(id, principal, transaction);

    if (order.stockPostedAt) {
      if (body.restock !== true) {
        invalid('restock:true must confirm the shipped goods physically returned');
      }

      const stockPrincipal = await this.orderStockPrincipal(order, principal, transaction);
      const lines = await transaction.orderItem.findMany({
        where: { businessId: principal.businessId, orderId: id },
        include: { orderItemComponents: true },
      });

      for (const line of lines) {
        for (const component of line.orderItemComponents) {
          await this.core.move(
            stockPrincipal,
            transaction,
            text(order, 'warehouseId'),
            component.productId,
            line.quantity.mul(component.quantityPerItem),
            'REVERSAL_IN',
            'ORDER',
            id,
            `order-cancel:${id}:${line.id}:${component.productId}`,
            component.unitCost,
            line.id,
          );
        }
      }
    }

    await transaction.delivery.updateMany({
      where: { businessId: principal.businessId, orderId: id },
      data: { status: 'CANCELLED' },
    });
    await transaction.order.update({
      where: { id },
      data: { status: 'CANCELLED', cancelledAt: new Date(), version: { increment: 1 } },
    });

    return this.detail(id, principal, transaction);
  }

  async createDraft(
    context: OperationInput,
    transaction: Transaction,
    channel: 'POS' | 'DELIVERY',
    checkout?: { id: string; promotionIds: string[] },
  ) {
    const { principal, body } = context;
    const input = { ...body };
    const newCustomer = input.newCustomer;
    const deliveryDetails = input.deliveryDetails;
    const depositAmount = input.depositAmount;
    const depositMethod = input.depositMethod;
    const responsibleId = input.responsibleId;
    const sellerId = input.sellerId;

    delete input.items;
    delete input.newCustomer;
    delete input.deliveryDetails;
    delete input.depositAmount;
    delete input.depositMethod;
    delete input.responsibleId;
    delete input.sellerId;
    const data = validate('Order', input, [
      'code',
      'branchId',
      'warehouseId',
      'customerId',
      'note',
      'channel',
      'discountType',
      'discountValue',
      'fulfillmentType',
      'scheduledAt',
      'shippingFee',
    ]);
    const settings = await transaction.businessSetting.findUniqueOrThrow({
      where: { businessId: principal.businessId },
    });

    if (!data.branchId) {
      data.branchId =
        principal.branchId ??
        (settings.defaultWarehouseId
          ? (
              await transaction.warehouse.findUniqueOrThrow({
                where: { id: settings.defaultWarehouseId },
              })
            ).branchId
          : null);
    }

    if (!data.branchId) {
      invalid('branchId is required');
    }

    const createsCustomer = !data.customerId && newCustomer !== undefined;

    if (createsCustomer) {
      const customer = object(newCustomer);

      if (typeof customer.name !== 'string' || !customer.name.trim()) {
        invalid('newCustomer.name is required');
      }

      if (typeof customer.phone !== 'string' || !customer.phone.trim()) {
        invalid('newCustomer.phone is required');
      }

      const createdCustomer = await this.catalog.create(
        'Customer',
        {
          name: customer.name.trim(),
          phone: customer.phone.trim(),
          homeBranchId: data.branchId,
          ...(typeof customer.gender === 'string' ? { gender: customer.gender } : {}),
          ...(typeof customer.address === 'string' ? { address: customer.address } : {}),
        },
        principal,
        transaction,
      );

      data.customerId = createdCustomer.id;
    }

    const shippingFee = decimal(data.shippingFee ?? 0);

    if (shippingFee.lt(0)) {
      invalid('shippingFee cannot be negative');
    }

    data.fulfillmentType ??= 'DELIVERY';
    data.shippingFee = shippingFee;
    data.totalAmount = shippingFee;

    if ((channel === 'POS' || principal.branchId) && data.warehouseId === undefined) {
      data.warehouseId = data.branchId;
    }

    if (data.warehouseId === undefined && settings.defaultWarehouseId) {
      const warehouse = await transaction.warehouse.findUniqueOrThrow({
        where: { id: settings.defaultWarehouseId },
      });

      if (!warehouse.branchId || warehouse.branchId === data.branchId) {
        data.warehouseId = warehouse.id;
      }
    }

    data.channel = channel === 'POS' ? 'POS' : (data.channel ?? 'DELIVERY');

    if (data.channel === 'POS') {
      if (!principal.permissions.includes('pos.write')) {
        throw forbidden('PERMISSION_DENIED', 'Bạn không có quyền tạo đơn bán tại quầy.');
      }

      assertPosDiscountPermission(principal, data.discountValue);
      data.fulfillmentType = 'PICKUP';
      data.scheduledAt = null;
      data.customerId ??= await this.walkInCustomerId(principal, transaction);
    }

    if (checkout) {
      data.id = checkout.id;
    }

    data.currency = settings.currency;
    data.code ??= `${settings.orderPrefix}_${randomUUID().slice(0, 8).toUpperCase()}`;
    await this.location(data, principal, transaction);
    await this.core.references(
      'Order',
      createsCustomer ? { ...data, customerId: undefined } : data,
      principal,
      transaction,
    );

    if (responsibleId || sellerId) {
      const candidates = await this.staffOptions(text(data, 'branchId'), principal, transaction);
      const staffIds = new Set(candidates.map(({ id }) => id));

      for (const [field, id] of [
        ['responsibleId', responsibleId],
        ['sellerId', sellerId],
      ] as const) {
        if (id != null && !staffIds.has(uuid(id, field))) {
          throw conflict(
            'ORDER_STAFF_UNAVAILABLE',
            'Nhân viên đã chọn không làm việc tại nơi bán.',
          );
        }
      }
    }

    data.responsibleId = responsibleId ?? principal.userId;
    data.sellerId = sellerId ?? null;

    if (checkout?.promotionIds.length) {
      const promotions = await transaction.promotion.findMany({
        where: { businessId: principal.businessId, id: { in: checkout.promotionIds } },
      });
      const primary = promotions.find(({ id }) => id === checkout.promotionIds[0]);

      if (!primary || promotions.length !== checkout.promotionIds.length) {
        throw conflict('PROMOTION_UNAVAILABLE', 'Khuyến mãi không còn tồn tại.');
      }

      data.promotionId = primary.id;
      data.promotionCode = primary.code;
      data.promotionDiscountType = primary.discountType;
      data.promotionDiscountValue = primary.discountValue;
      data.secondPromotionId = checkout.promotionIds[1];
    }

    const order = await this.core
      .model('Order', transaction)
      .create({ data: { ...data, businessId: principal.businessId, createdBy: principal.userId } });

    if (data.fulfillmentType === 'DELIVERY') {
      const delivery = object(deliveryDetails);
      const recipientName =
        typeof delivery.recipientName === 'string' ? delivery.recipientName.trim() : '';
      const recipientPhone =
        typeof delivery.recipientPhone === 'string' ? delivery.recipientPhone.trim() : '';
      const deliveryAddress =
        typeof delivery.deliveryAddress === 'string' ? delivery.deliveryAddress.trim() : '';
      const assignedTo = typeof delivery.assignedTo === 'string' ? delivery.assignedTo : null;

      if (!recipientName || !recipientPhone || !deliveryAddress) {
        invalid('deliveryDetails are required for delivery orders');
      }

      if (assignedTo) {
        if (!principal.permissions.includes('deliveries.assign')) {
          throw forbidden(
            'DELIVERY_ASSIGN_PERMISSION_REQUIRED',
            'Bạn chưa có quyền phân công shipper.',
          );
        }

        await requireEligibleShipper(
          transaction,
          principal.businessId,
          text(order, 'branchId'),
          assignedTo,
        );
      }

      await transaction.delivery.create({
        data: {
          businessId: principal.businessId,
          orderId: text(order, 'id'),
          assignedTo,
          assignedAt: assignedTo ? new Date() : null,
          status: assignedTo ? 'ASSIGNED' : 'PENDING',
          code: `DEL_${randomUUID().slice(0, 8).toUpperCase()}`,
          recipientName,
          recipientPhone,
          deliveryAddress,
        },
      });
    }

    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length > 200) {
        invalid('items must be an array of at most 200 lines');
      }

      for (const line of body.items as unknown[]) {
        await this.line(order, object(line), principal, transaction);
      }
    }

    const calculated = await this.calculate(text(order, 'id'), principal, transaction);

    if (depositAmount !== undefined) {
      const amount = decimal(depositAmount);

      if (amount.lte(0) || amount.gt(decimal(calculated.totalAmount))) {
        invalid('depositAmount must be greater than zero and no more than the order total');
      }

      if (!depositMethod) {
        invalid('depositMethod is required when recording a deposit');
      }

      await this.payments.add(
        { ...order, ...calculated },
        {
          method: depositMethod as Enums.PaymentMethod,
          amount: String(amount),
          idempotencyKey: `order-deposit:${randomUUID()}`,
        },
        principal,
        transaction,
        true,
      );
    }

    return this.detail(text(order, 'id'), principal, transaction);
  }

  async line(
    order: Row,
    input: Input,
    principal: Principal,
    transaction: Transaction,
    itemId?: string,
  ) {
    const old = itemId ? await this.core.get('OrderItem', itemId, principal, transaction) : {};
    const data = validate(
      'OrderItem',
      input,
      ['productId', 'comboId', 'quantity', 'unitPrice', 'discountAmount'],
      itemId ? [] : ['quantity'],
    );
    const combined = { ...old, ...data };
    const isPos = order.channel === 'POS';

    if (isPos) {
      assertPosCatalogPrice(input.unitPrice);
      assertPosDiscountPermission(principal, input.discountAmount);
    }

    if (Boolean(combined.productId) === Boolean(combined.comboId)) {
      invalid('An order item must contain exactly one productId or comboId');
    }

    const itemType = combined.productId ? 'PRODUCT' : 'COMBO';
    const product = await this.core.reference(
      itemType === 'PRODUCT' ? 'Product' : 'Combo',
      combined.productId ?? combined.comboId,
      principal,
      transaction,
    );
    const quantity = positive(combined.quantity, 'quantity');
    const unitPrice = decimal(
      isPos ? product.sellingPrice : (combined.unitPrice ?? product.sellingPrice),
    );
    const discountAmount = decimal(combined.discountAmount ?? 0);
    const net = quantity.mul(unitPrice).toDecimalPlaces(4).minus(discountAmount);

    if (net.lt(0)) {
      invalid('Line discount exceeds the line value');
    }

    const settings = await transaction.businessSetting.findUniqueOrThrow({
      where: { businessId: principal.businessId },
    });
    const taxRate = itemType === 'PRODUCT' ? decimal(product.taxRate) : settings.defaultTaxRate;
    const taxAmount = net.mul(taxRate).div(100).toDecimalPlaces(4);
    const saved = {
      ...data,
      itemType,
      quantity,
      unitPrice,
      discountAmount,
      taxRate,
      taxAmount,
      lineTotal: net.plus(taxAmount),
      itemCode: product.code,
      itemName: product.name,
      unit: product.unit ?? 'combo',
      priceOverridden: !isPos && (input.unitPrice !== undefined || old.priceOverridden === true),
      costPrice: 0,
    };
    const line = itemId
      ? await this.core
          .model('OrderItem', transaction)
          .update({ where: { id: itemId }, data: saved })
      : await this.core
          .model('OrderItem', transaction)
          .create({ data: { ...saved, orderId: order.id, businessId: principal.businessId } });

    await this.components(text(line, 'id'), order, principal, transaction);

    return line;
  }

  private async components(
    itemId: string,
    order: Row,
    principal: Principal,
    transaction: Transaction,
  ) {
    const line = await transaction.orderItem.findUniqueOrThrow({ where: { id: itemId } });
    const components = line.productId
      ? [{ productId: line.productId, quantity: decimal(1) }]
      : await transaction.comboItem.findMany({
          where: { businessId: principal.businessId, comboId: line.comboId! },
        });

    if (!components.length) {
      throw conflict('EMPTY_COMBO', 'Combo has no product components');
    }

    await transaction.orderItemComponent.deleteMany({
      where: { businessId: principal.businessId, orderItemId: itemId },
    });
    let cost = decimal(0);

    for (const component of components) {
      const product = await this.core.reference(
        'Product',
        component.productId,
        principal,
        transaction,
      );
      const inventory = order.warehouseId
        ? await this.core.stock(
            principal,
            text(order, 'warehouseId'),
            component.productId,
            transaction,
          )
        : null;
      const unitCost = inventory?.averageCost ?? decimal(product.purchasePrice);

      cost = cost.plus(unitCost.mul(component.quantity));
      await transaction.orderItemComponent.create({
        data: {
          businessId: principal.businessId,
          orderItemId: itemId,
          productId: component.productId,
          quantityPerItem: component.quantity,
          unitCost,
        },
      });
    }

    await transaction.orderItem.update({
      where: { id: itemId },
      data: { costPrice: cost.toDecimalPlaces(4) },
    });
  }

  async reserve(id: string, principal: Principal, transaction: Transaction, requireFull = false) {
    const order = await this.core.get('Order', id, principal, transaction);
    const warehouseId = uuid(order.warehouseId, 'warehouseId');

    const stockPrincipal = await this.orderStockPrincipal(order, principal, transaction);
    const lines = await transaction.orderItem.findMany({
      where: { businessId: principal.businessId, orderId: id },
      include: { orderItemComponents: true },
    });
    const settings = await transaction.businessSetting.findUniqueOrThrow({
      where: { businessId: principal.businessId },
    });

    for (const line of lines) {
      for (const component of line.orderItemComponents) {
        const inventory = await this.core.stock(
          stockPrincipal,
          warehouseId,
          component.productId,
          transaction,
        );
        const quantity = component.quantityPerItem.mul(line.quantity);
        const available = inventory.quantity.minus(inventory.reservedQuantity);

        if (requireFull && available.lt(quantity)) {
          throw conflict('INSUFFICIENT_STOCK', `${line.itemName} không đủ tồn kho để tạo mã QR.`);
        }

        if (!settings.allowNegativeStock && available.lte(0)) {
          continue;
        }

        const reservationQuantity =
          !settings.allowNegativeStock && available.lt(quantity) ? available : quantity;

        await transaction.stockReservation.create({
          data: {
            businessId: principal.businessId,
            orderId: id,
            orderItemId: line.id,
            warehouseId,
            productId: component.productId,
            quantity: reservationQuantity,
          },
        });
        await transaction.inventory.update({
          where: { id: inventory.id },
          data: { reservedQuantity: { increment: reservationQuantity } },
        });
      }
    }
  }

  private async release(id: string, principal: Principal, transaction: Transaction) {
    const reservations = await transaction.stockReservation.findMany({
      where: { businessId: principal.businessId, orderId: id, status: 'ACTIVE' },
    });

    for (const reservation of reservations) {
      await transaction.inventory.update({
        where: {
          businessId_warehouseId_productId: {
            businessId: principal.businessId,
            warehouseId: reservation.warehouseId,
            productId: reservation.productId,
          },
        },
        data: { reservedQuantity: { decrement: reservation.quantity } },
      });
      await transaction.stockReservation.update({
        where: { id: reservation.id },
        data: { status: 'RELEASED' },
      });
    }
  }

  async location(order: Row, principal: Principal, transaction: Transaction) {
    await this.core.reference('Branch', order.branchId, principal, transaction);

    if (order.warehouseId) {
      await this.core.checkBranch(
        principal,
        text(order, 'warehouseId'),
        transaction,
        order.channel === 'POS' ? text(order, 'branchId') : undefined,
      );
    }
  }

  private async orderStockPrincipal(order: Row, principal: Principal, transaction: Transaction) {
    await this.core.reference('Branch', order.branchId, principal, transaction);
    // The scoped order fixes the source warehouse. A shipper can post this order's stock
    // from its source without gaining access to other orders or warehouses.
    const stockPrincipal =
      order.channel === 'POS'
        ? principal
        : { ...principal, branchId: null, managedLocation: undefined, workLocation: undefined };

    await this.location(order, stockPrincipal, transaction);

    return stockPrincipal;
  }
}
