import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { conflict } from '../../common/http-errors.js';
import { CatalogRules } from './catalog-rules.service.js';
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

@Injectable()
export class OrderWorkflow {
  constructor(
    private readonly core: RetailCore,
    private readonly catalog: CatalogRules,
    private readonly payments: PaymentProcessor,
  ) {}

  async detail(id: string, principal: Principal, transaction: Transaction) {
    const order = await this.core.get('Order', id, principal, transaction);
    const items = await transaction.orderItem.findMany({
      where: { businessId: principal.businessId, orderId: id },
      include: { orderItemComponents: true },
    });

    return { ...order, items };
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
        const unitPrice = line.priceOverridden ? line.unitPrice : decimal(product.sellingPrice);
        const net = line.quantity.mul(unitPrice).toDecimalPlaces(4).minus(line.discountAmount);

        if (net.lt(0)) {
          invalid('Line discount exceeds the current price');
        }

        const taxAmount = net.mul(line.taxRate).div(100).toDecimalPlaces(4);

        await transaction.orderItem.update({
          where: { id: line.id },
          data: { unitPrice, taxAmount, lineTotal: net.plus(taxAmount) },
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
      const promotion = await this.core.reference(
        'Promotion',
        order.promotionId,
        principal,
        transaction,
      );

      if (typeof order.branchId !== 'string') {
        invalid('Order must have a branch before applying a promotion');
      }

      await this.catalog.assertPromotionBranch(promotion, order.branchId, transaction);

      promotionAmount = this.catalog.promotionDiscount(promotion, net.minus(manual));
      Object.assign(promotionData, {
        promotionCode: promotion.code,
        promotionDiscountType: promotion.discountType,
        promotionDiscountValue: promotion.discountValue,
      });
    }

    const finalNet = net.minus(manual).minus(promotionAmount);
    const taxAmount = net.isZero()
      ? decimal(0)
      : lines
          .reduce((total, line) => total.plus(line.taxAmount), decimal(0))
          .mul(finalNet)
          .div(net)
          .toDecimalPlaces(4);

    return this.core.model('Order', transaction).update({
      where: { id },
      data: {
        ...promotionData,
        subtotal,
        discountAmount: lineDiscount.plus(manual),
        promotionDiscountAmount: promotionAmount,
        taxAmount,
        totalAmount: finalNet.plus(taxAmount),
        version: { increment: 1 },
      },
    });
  }

  async postStock(order: Row, principal: Principal, transaction: Transaction) {
    if (order.stockPostedAt) {
      return;
    }

    const warehouseId = uuid(order.warehouseId, 'warehouseId');

    await this.location(order, principal, transaction);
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
          principal,
          warehouseId,
          component.productId,
          transaction,
        );

        cost = cost.plus(inventory.averageCost.mul(component.quantityPerItem));
        await transaction.orderItemComponent.update({
          where: { id: component.id },
          data: { unitCost: inventory.averageCost },
        });
        await this.core.move(
          principal,
          transaction,
          warehouseId,
          component.productId,
          line.quantity.mul(component.quantityPerItem).negated(),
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

      const lines = await transaction.orderItem.findMany({
        where: { businessId: principal.businessId, orderId: id },
        include: { orderItemComponents: true },
      });

      for (const line of lines) {
        for (const component of line.orderItemComponents) {
          await this.core.move(
            principal,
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
  ) {
    const { principal, body } = context;
    const input = { ...body };

    delete input.items;
    const data = validate('Order', input, [
      'code',
      'branchId',
      'warehouseId',
      'customerId',
      'note',
      'channel',
      'discountType',
      'discountValue',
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

    if (data.warehouseId === undefined && settings.defaultWarehouseId) {
      const warehouse = await transaction.warehouse.findUniqueOrThrow({
        where: { id: settings.defaultWarehouseId },
      });

      if (!warehouse.branchId || warehouse.branchId === data.branchId) {
        data.warehouseId = warehouse.id;
      }
    }

    data.channel = channel === 'POS' ? 'POS' : (data.channel ?? 'DELIVERY');
    data.currency = settings.currency;
    data.code ??= `${settings.orderPrefix}_${randomUUID().slice(0, 8).toUpperCase()}`;
    await this.location(data, principal, transaction);
    await this.core.references('Order', data, principal, transaction);
    const order = await this.core
      .model('Order', transaction)
      .create({ data: { ...data, businessId: principal.businessId, createdBy: principal.userId } });

    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length > 200) {
        invalid('items must be an array of at most 200 lines');
      }

      for (const line of body.items as unknown[]) {
        await this.line(order, object(line), principal, transaction);
      }
    }

    await this.calculate(text(order, 'id'), principal, transaction);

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
    const unitPrice = decimal(combined.unitPrice ?? product.sellingPrice);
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
      priceOverridden: input.unitPrice !== undefined || old.priceOverridden === true,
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

  async reserve(id: string, principal: Principal, transaction: Transaction) {
    const order = await this.core.get('Order', id, principal, transaction);
    const warehouseId = uuid(order.warehouseId, 'warehouseId');

    await this.location(order, principal, transaction);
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
          principal,
          warehouseId,
          component.productId,
          transaction,
        );
        const quantity = component.quantityPerItem.mul(line.quantity);

        if (
          !settings.allowNegativeStock &&
          inventory.quantity.minus(inventory.reservedQuantity).lt(quantity)
        ) {
          throw conflict('INSUFFICIENT_STOCK', 'Insufficient stock to reserve this order');
        }

        await transaction.stockReservation.create({
          data: {
            businessId: principal.businessId,
            orderId: id,
            orderItemId: line.id,
            warehouseId,
            productId: component.productId,
            quantity,
          },
        });
        await transaction.inventory.update({
          where: { id: inventory.id },
          data: { reservedQuantity: { increment: quantity } },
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
        text(order, 'branchId'),
      );
    }
  }
}
