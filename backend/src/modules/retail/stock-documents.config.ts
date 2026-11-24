export const STOCK_DOCUMENTS: Record<
  string,
  {
    model: string;
    item: string;
    parent: string;
    fields: string[];
    required: string[];
    reference: string;
  }
> = {
  Purchase: {
    model: 'Purchase',
    item: 'PurchaseItem',
    parent: 'purchaseId',
    fields: ['code', 'supplierId', 'warehouseId', 'purchaseDate', 'note'],
    required: ['supplierId', 'warehouseId'],
    reference: 'PURCHASE',
  },
  StockTransfer: {
    model: 'StockTransfer',
    item: 'StockTransferItem',
    parent: 'transferId',
    fields: ['code', 'sourceWarehouseId', 'targetWarehouseId', 'transferDate', 'note'],
    required: ['sourceWarehouseId', 'targetWarehouseId'],
    reference: 'STOCK_TRANSFER',
  },
  StockAdjustment: {
    model: 'StockAdjustment',
    item: 'StockAdjustmentItem',
    parent: 'adjustmentId',
    fields: ['code', 'warehouseId', 'adjustmentBranchId', 'reason'],
    required: ['warehouseId'],
    reference: 'STOCK_ADJUSTMENT',
  },
};
