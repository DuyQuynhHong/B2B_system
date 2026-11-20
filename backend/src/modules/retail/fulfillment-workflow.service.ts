import { Injectable } from '@nestjs/common';
import { conflict } from '../../common/http-errors.js';
import { RetailCore } from './retail-core.service.js';
import type { Input, Principal, Row, Transaction } from './retail.types.js';
import { decimal, positive, sum, text, validate } from './retail.validation.js';

@Injectable()
export class FulfillmentWorkflow {
  constructor(private readonly core: RetailCore) {}

  async returnDetail(id: string, principal: Principal, transaction: Transaction) {
    const returned = await this.core.get('SaleReturn', id, principal, transaction);
    const items = await transaction.returnItem.findMany({
      where: { businessId: principal.businessId, returnId: id },
    });
    const refunds = await transaction.refund.findMany({
      where: { businessId: principal.businessId, returnId: id },
    });

    return { ...returned, items, refunds };
  }

  async calculateReturn(id: string, principal: Principal, transaction: Transaction) {
    const lines = await transaction.returnItem.findMany({
      where: { businessId: principal.businessId, returnId: id },
    });

    return transaction.saleReturn.update({
      where: { id },
      data: { refundAmount: sum(lines, 'refundAmount') },
    });
  }

  async returnLine(
    returned: Row,
    input: Input,
    principal: Principal,
    transaction: Transaction,
    itemId?: string,
  ) {
    const old = itemId ? await this.core.get('ReturnItem', itemId, principal, transaction) : {};
    const data = validate(
      'ReturnItem',
      input,
      ['orderItemId', 'quantity', 'condition', 'note'],
      itemId ? [] : ['orderItemId', 'quantity', 'condition'],
    );
    const combined = { ...old, ...data };
    const original = await this.core.child(
      'OrderItem',
      text(combined, 'orderItemId'),
      'orderId',
      text(returned, 'orderId'),
      principal,
      transaction,
    );
    const quantity = positive(combined.quantity, 'quantity');
    const previous = await transaction.returnItem.findMany({
      where: {
        businessId: principal.businessId,
        orderItemId: text(original, 'id'),
        ...(itemId ? { id: { not: itemId } } : {}),
        OR: [
          { returnId: text(returned, 'id') },
          { returns: { status: { notIn: ['DRAFT', 'CANCELLED'] } } },
        ],
      },
    });
    const already = sum(previous, 'quantity');

    if (already.plus(quantity).gt(decimal(original.quantity))) {
      throw conflict(
        'RETURN_EXCEEDS_SALE',
        'Returned quantity exceeds the remaining quantity on the original line',
      );
    }

    const order = await this.core.get('Order', text(returned, 'orderId'), principal, transaction);
    const originalLines = await transaction.orderItem.findMany({
      where: { businessId: principal.businessId, orderId: text(order, 'id') },
    });
    const totalLines = sum(originalLines, 'lineTotal');
    const allocated = totalLines.isZero()
      ? decimal(0)
      : decimal(order.totalAmount)
          .mul(decimal(original.lineTotal))
          .div(totalLines)
          .toDecimalPlaces(4);
    const remainingValue = allocated.minus(sum(previous, 'refundAmount'));
    const calculated = allocated.mul(quantity).div(decimal(original.quantity)).toDecimalPlaces(4);
    const refundAmount =
      already.plus(quantity).eq(decimal(original.quantity)) || calculated.gt(remainingValue)
        ? remainingValue
        : calculated;

    if (refundAmount.lt(0)) {
      throw conflict('RETURN_VALUE_EXCEEDED', 'Previous returns exhausted this line value');
    }

    const saved = { ...data, quantity, refundAmount };

    return itemId
      ? this.core.model('ReturnItem', transaction).update({ where: { id: itemId }, data: saved })
      : this.core.model('ReturnItem', transaction).create({
          data: {
            ...saved,
            businessId: principal.businessId,
            returnId: returned.id,
            orderId: returned.orderId,
          },
        });
  }
}
