import { Injectable } from '@nestjs/common';
import { conflict } from '../../common/http-errors.js';
import { RetailCore } from './retail-core.service.js';
import type { Input, Principal, Row, Transaction } from './retail.types.js';
import { decimal, invalid, positive, text, validate } from './retail.validation.js';
import { STOCK_DOCUMENTS } from './stock-documents.config.js';

@Injectable()
export class StockDocuments {
  constructor(private readonly core: RetailCore) {}

  async locations(
    model: string,
    data: Input,
    principal: Principal,
    transaction: Transaction,
    requestingInbound = false,
  ) {
    if (model === 'StockTransfer') {
      if (data.sourceWarehouseId === data.targetWarehouseId) {
        invalid('Nơi gửi và nơi nhận phải khác nhau.');
      }

      const { sourceWarehouseId, targetWarehouseId } = data;
      const localId = requestingInbound ? targetWarehouseId : sourceWarehouseId;
      const otherId = requestingInbound ? sourceWarehouseId : targetWarehouseId;

      await this.core.reference('Warehouse', localId, principal, transaction);
      await this.core.referenceTransferTarget(otherId, principal, transaction);
    } else {
      await this.core.reference('Warehouse', data.warehouseId, principal, transaction);

      if (model === 'Purchase') {
        await this.core.reference('Supplier', data.supplierId, principal, transaction);
      }
    }
  }

  items(
    config: (typeof STOCK_DOCUMENTS)[string],
    id: string,
    principal: Principal,
    transaction: Transaction,
  ) {
    return this.core.rows(config.item, principal, { [config.parent]: id }, transaction);
  }

  async detail(
    config: (typeof STOCK_DOCUMENTS)[string],
    id: string,
    principal: Principal,
    transaction: Transaction,
  ) {
    const document = await this.core.get(config.model, id, principal, transaction);

    return { ...document, items: await this.items(config, id, principal, transaction) };
  }

  async line(
    config: (typeof STOCK_DOCUMENTS)[string],
    document: Row,
    input: Input,
    principal: Principal,
    transaction: Transaction,
    itemId?: string,
  ) {
    const old = itemId ? await this.core.get(config.item, itemId, principal, transaction) : {};
    const lineInput = { ...input };
    const transferPrice = config.model === 'StockTransfer' ? lineInput.unitPrice : undefined;

    if (config.model === 'StockTransfer') {
      delete lineInput.unitPrice;
    }

    const fields =
      config.model === 'Purchase'
        ? ['productId', 'quantity', 'unitPrice', 'discountAmount', 'taxRate', 'note']
        : config.model === 'StockTransfer'
          ? ['productId', 'quantity', 'note']
          : ['productId', 'actualQuantity', 'note'];
    const data = validate(
      config.item,
      lineInput,
      fields,
      itemId
        ? []
        : config.model === 'StockAdjustment'
          ? ['productId', 'actualQuantity']
          : ['productId', 'quantity'],
    );
    const combined = { ...old, ...data };
    const product = await this.core.reference(
      'Product',
      combined.productId,
      principal,
      transaction,
    );

    if (config.model === 'Purchase') {
      const quantity = positive(combined.quantity, 'quantity');
      const unitPrice = decimal(combined.unitPrice ?? product.purchasePrice);
      const discountAmount = decimal(combined.discountAmount ?? 0);
      const net = quantity.mul(unitPrice).toDecimalPlaces(4).minus(discountAmount);

      if (net.lt(0)) {
        invalid('Line discount exceeds its value');
      }

      const taxRate = decimal(combined.taxRate ?? product.taxRate);
      const taxAmount = net.mul(taxRate).div(100).toDecimalPlaces(4);

      Object.assign(data, {
        quantity,
        unitPrice,
        discountAmount,
        taxRate,
        taxAmount,
        lineTotal: net.plus(taxAmount),
      });
    } else if (config.model === 'StockTransfer') {
      const quantity = decimal(combined.quantity);
      const requestingInbound = document.kind === 'INBOUND' && document.status === 'DRAFT';

      if (!quantity.isInteger() || quantity.lte(0)) {
        invalid('Số lượng chuyển phải là số nguyên lớn hơn 0.');
      }

      if (requestingInbound && transferPrice !== undefined) {
        invalid('Nơi gửi sẽ xác định giá chuyển khi soạn phiếu nhận hàng.');
      }

      if (requestingInbound || !itemId) {
        const inventory = await transaction.inventory.findFirst({
          where: {
            businessId: principal.businessId,
            warehouseId: text(document, 'sourceWarehouseId'),
            productId: text(product, 'id'),
          },
          select: { quantity: true, reservedQuantity: true, averageCost: true },
        });

        if (requestingInbound) {
          const available = inventory
            ? inventory.quantity.minus(inventory.reservedQuantity)
            : decimal(0);

          if (quantity.gt(available)) {
            throw conflict(
              'INSUFFICIENT_STOCK',
              `${product.name}: số lượng yêu cầu vượt tồn khả dụng tại nơi gửi.`,
            );
          }
        } else {
          data.unitCost = inventory?.averageCost ?? decimal(0);
        }
      }

      if (transferPrice != null) {
        const price = decimal(transferPrice);
        const sellingPrice = decimal(product.sellingPrice ?? 0);

        if (!price.isInteger() || price.lte(0)) {
          invalid('Giá chuyển phải là số nguyên lớn hơn 0.');
        }

        if (sellingPrice.gt(0) && price.gt(sellingPrice)) {
          invalid('Giá chuyển không được cao hơn giá bán.');
        }

        data.requestedUnitCost = price;
        data.unitCost = price;
      }
    } else {
      if (
        data.actualQuantity !== undefined &&
        !positive(data.actualQuantity, 'actualQuantity').isInteger()
      ) {
        invalid('actualQuantity must be a positive integer');
      }

      const inventory = await this.core.stock(
        principal,
        text(document, 'warehouseId'),
        text(combined, 'productId'),
        transaction,
      );

      Object.assign(data, {
        systemQuantity: inventory.quantity,
        inventoryVersion: inventory.version,
      });
    }

    if (itemId) {
      return this.core.model(config.item, transaction).update({ where: { id: itemId }, data });
    }

    return this.core.model(config.item, transaction).create({
      data: { ...data, [config.parent]: document.id, businessId: principal.businessId },
    });
  }

  async recalculatePurchaseTotals(id: string, principal: Principal, transaction: Transaction) {
    const purchase = await transaction.purchase.findFirstOrThrow({
      where: { id, businessId: principal.businessId },
    });
    const lines = await transaction.purchaseItem.findMany({
      where: { businessId: principal.businessId, purchaseId: id },
    });
    const subtotal = lines.reduce(
      (total, line) => total.plus(line.quantity.mul(line.unitPrice).toDecimalPlaces(4)),
      decimal(0),
    );
    const lineDiscount = lines.reduce((total, line) => total.plus(line.discountAmount), decimal(0));
    const net = subtotal.minus(lineDiscount);

    if (purchase.documentDiscountAmount.gt(net)) {
      invalid('Document discount exceeds the remaining line value');
    }

    const taxAmount = net.isZero()
      ? decimal(0)
      : lines
          .reduce((total, line) => total.plus(line.taxAmount), decimal(0))
          .mul(net.minus(purchase.documentDiscountAmount))
          .div(net)
          .toDecimalPlaces(4);
    const discountAmount = lineDiscount.plus(purchase.documentDiscountAmount);

    return transaction.purchase.update({
      where: { id },
      data: {
        subtotal,
        discountAmount,
        taxAmount,
        totalAmount: subtotal.minus(discountAmount).plus(taxAmount),
      },
    });
  }
}
