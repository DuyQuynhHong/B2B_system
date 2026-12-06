import { ApiPropertyOptional } from '@nestjs/swagger';
import { ApiProperty } from '@nestjs/swagger';
import { HolidaySource } from '../../../generated/prisma/client.js';

export type JsonValue =
  string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export class BranchRecordResponse {
  @ApiProperty({ type: 'string', nullable: true })
  email!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  defaultDamagedWarehouseId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  address!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  phone!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class BrandRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class BusinessSettingRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  defaultTaxRate!: string;

  @ApiProperty({ type: 'boolean' })
  allowNegativeStock!: boolean;

  @ApiProperty({ type: 'string' })
  invoicePrefix!: string;

  @ApiProperty({ type: 'string' })
  orderPrefix!: string;

  @ApiProperty({ type: 'string' })
  currency!: string;

  @ApiProperty({ type: 'string' })
  timezone!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  defaultWarehouseId!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class BusinessRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  taxCode!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class CashSettlementRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  branchId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  userId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string', format: 'date' })
  settlementDate!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  periodStart!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  periodEnd!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  openingCash!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  systemCash!: string;

  @ApiProperty({
    type: 'string',
    nullable: true,
    description: 'Exact decimal encoded as a JSON string',
  })
  actualCash!: string | null;

  @ApiProperty({
    type: 'string',
    nullable: true,
    description: 'Exact decimal encoded as a JSON string',
  })
  difference!: string | null;

  @ApiProperty({ type: 'string', enum: ['OPEN', 'CLOSED'] })
  status!: 'OPEN' | 'CLOSED';

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  closedAt!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class CashbookEntryRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  branchId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  warehouseId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string', enum: ['INCOME', 'EXPENSE'] })
  type!: 'INCOME' | 'EXPENSE';

  @ApiProperty({ type: 'string' })
  category!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  amount!: string;

  @ApiProperty({ type: 'string', enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'] })
  method!: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'E_WALLET' | 'OTHER';

  @ApiProperty({ type: 'string', enum: ['DRAFT', 'POSTED', 'CANCELLED'] })
  status!: 'DRAFT' | 'POSTED' | 'CANCELLED';

  @ApiProperty({ type: 'string', nullable: true })
  referenceType!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  referenceId!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  occurredAt!: string;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'string' })
  idempotencyKey!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class ProductCategoryRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class ComboItemRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  comboId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', nullable: true })
  receivedQuantity!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class ComboRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  categoryId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  brandId!: string | null;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  barcode!: string | null;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  purchasePrice!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  sellingPrice!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxRate!: string;

  @ApiProperty({ type: 'integer' })
  warrantyMonths!: number;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  imageUrl!: string | null;

  @ApiPropertyOptional({ type: 'object', nullable: true, additionalProperties: true })
  attributes?: unknown;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class CustomerRecordResponse {
  @ApiProperty({ format: 'uuid', nullable: true, type: 'string' })
  homeBranchId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, enum: ['MALE', 'FEMALE', 'OTHER'] })
  gender!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date' })
  birthDate!: string | null;

  @ApiPropertyOptional({ type: 'number' })
  totalSpent?: number;

  @ApiPropertyOptional({ type: 'number' })
  orderCount?: number;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  phone!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  email!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  address!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class DeliveryRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  assignedTo!: string | null;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  recipientName!: string;

  @ApiProperty({ type: 'string' })
  recipientPhone!: string;

  @ApiProperty({ type: 'string' })
  deliveryAddress!: string;

  @ApiProperty({
    type: 'string',
    enum: ['PENDING', 'ASSIGNED', 'DELIVERING', 'DELIVERED', 'FAILED', 'CANCELLED'],
  })
  status!: 'PENDING' | 'ASSIGNED' | 'DELIVERING' | 'DELIVERED' | 'FAILED' | 'CANCELLED';

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  assignedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  startedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  deliveredAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  failureReason!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class EmployeeScheduleRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  userId!: string;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  branchId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  warehouseId!: string | null;

  @ApiProperty({ type: 'string', format: 'date' })
  workDate!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  startsAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  endsAt!: string;

  @ApiProperty({ type: 'string', enum: ['SCHEDULED', 'COMPLETED', 'CANCELLED'] })
  status!: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class HolidayRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', format: 'date' })
  holidayDate!: string;

  @ApiProperty({ enum: HolidaySource })
  source!: HolidaySource;

  @ApiProperty({ type: 'boolean' })
  isActive!: boolean;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class InventoryRecordResponse {
  @ApiPropertyOptional({ type: 'string', nullable: true })
  productCode?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  productName?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  warehouseName?: string | null;

  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal; requires data.cost.read' })
  averageCost?: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  warehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  reservedQuantity!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  reorderLevel!: string;

  @ApiProperty({ type: 'integer' })
  version!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class InventoryTransactionRecordResponse {
  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal; requires data.cost.read' })
  unitCost?: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  warehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({
    type: 'string',
    enum: [
      'PURCHASE_IN',
      'SALE_OUT',
      'TRANSFER_OUT',
      'TRANSFER_IN',
      'RETURN_IN',
      'ADJUSTMENT_IN',
      'ADJUSTMENT_OUT',
      'REVERSAL_IN',
      'REVERSAL_OUT',
    ],
  })
  type!:
    | 'PURCHASE_IN'
    | 'SALE_OUT'
    | 'TRANSFER_OUT'
    | 'TRANSFER_IN'
    | 'RETURN_IN'
    | 'ADJUSTMENT_IN'
    | 'ADJUSTMENT_OUT'
    | 'REVERSAL_IN'
    | 'REVERSAL_OUT';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string' })
  referenceType!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  referenceId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  referenceItemId!: string | null;

  @ApiProperty({ type: 'string' })
  operationKey!: string;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;
}

export class InvoiceRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string' })
  invoiceNo!: string;

  @ApiProperty({ type: 'string', format: 'date' })
  invoiceDate!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  subtotal!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  totalAmount!: string;

  @ApiProperty({ type: 'string', enum: ['DRAFT', 'ISSUED', 'CANCELLED'] })
  status!: 'DRAFT' | 'ISSUED' | 'CANCELLED';

  @ApiProperty({ type: 'object', additionalProperties: true })
  sellerSnapshot!: JsonValue;

  @ApiProperty({ type: 'object', additionalProperties: true })
  buyerSnapshot!: JsonValue;

  @ApiProperty({ type: 'array', items: { type: 'object', additionalProperties: true } })
  itemsSnapshot!: JsonValue[];

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  issuedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class OrderItemComponentRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderItemId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantityPerItem!: string;

  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal; requires data.cost.read' })
  unitCost?: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;
}

export class OrderItemRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', enum: ['PRODUCT', 'COMBO'] })
  itemType!: 'PRODUCT' | 'COMBO';

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  productId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  comboId!: string | null;

  @ApiProperty({ type: 'string' })
  itemCode!: string;

  @ApiProperty({ type: 'string' })
  itemName!: string;

  @ApiProperty({ type: 'string' })
  unit!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  unitPrice!: string;

  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal; requires data.cost.read' })
  costPrice?: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxRate!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  lineTotal!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class OrderRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  responsibleId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  sellerId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  stockPostedAt!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  branchId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  warehouseId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  customerId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  promotionId!: string | null;

  @ApiProperty({ type: 'string', enum: ['DELIVERY', 'PICKUP'] })
  fulfillmentType!: 'DELIVERY' | 'PICKUP';

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  scheduledAt!: string | null;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string', enum: ['POS', 'DELIVERY'] })
  channel!: 'POS' | 'DELIVERY';

  @ApiProperty({ type: 'string', format: 'date-time' })
  orderDate!: string;

  @ApiProperty({
    type: 'string',
    enum: [
      'DRAFT',
      'CONFIRMED',
      'PACKING',
      'READY_TO_DELIVER',
      'DELIVERING',
      'COMPLETED',
      'CANCELLED',
    ],
  })
  status!:
    | 'DRAFT'
    | 'CONFIRMED'
    | 'PACKING'
    | 'READY_TO_DELIVER'
    | 'DELIVERING'
    | 'COMPLETED'
    | 'CANCELLED';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  subtotal!: string;

  @ApiProperty({ type: 'string', nullable: true, enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  discountType!: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountValue!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  shippingFee!: string;

  @ApiProperty({ type: 'string', nullable: true })
  promotionCode!: string | null;

  @ApiProperty({ type: 'string', nullable: true, enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  promotionDiscountType!: 'PERCENTAGE' | 'FIXED_AMOUNT' | null;

  @ApiProperty({
    type: 'string',
    nullable: true,
    description: 'Exact decimal encoded as a JSON string',
  })
  promotionDiscountValue!: string | null;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  promotionDiscountAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  totalAmount!: string;

  @ApiProperty({ type: 'string' })
  currency!: string;

  @ApiProperty({
    type: 'string',
    enum: ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'],
  })
  paymentStatus!: 'UNPAID' | 'PARTIALLY_PAID' | 'PAID' | 'PARTIALLY_REFUNDED' | 'REFUNDED';

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  completedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'integer' })
  version!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class PaymentRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  branchId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string', enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'] })
  method!: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'E_WALLET' | 'OTHER';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  amount!: string;

  @ApiProperty({
    type: 'string',
    nullable: true,
    description: 'Exact decimal encoded as a JSON string',
  })
  receivedAmount!: string | null;

  @ApiProperty({
    type: 'string',
    nullable: true,
    description: 'Exact decimal encoded as a JSON string',
  })
  changeAmount!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  referenceNo!: string | null;

  @ApiProperty({ type: 'string', enum: ['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED'] })
  status!: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

  @ApiProperty({ type: 'string', format: 'date-time' })
  paymentDate!: string;

  @ApiProperty({ type: 'string' })
  idempotencyKey!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  cancellationReason!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class PermissionRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;
}

export class ProductImageRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string' })
  url!: string;

  @ApiProperty({ type: 'string', nullable: true })
  storageKey!: string | null;

  @ApiProperty({ type: 'integer' })
  sortOrder!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;
}

export class ProductRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  categoryId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  brandId!: string | null;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string', nullable: true })
  sku!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  barcode!: string | null;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string' })
  unit!: string;

  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal; requires data.cost.read' })
  purchasePrice?: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  sellingPrice!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxRate!: string;

  @ApiProperty({ type: 'integer' })
  warrantyMonths!: number;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  imageUrl!: string | null;

  @ApiPropertyOptional({ type: 'object', nullable: true, additionalProperties: true })
  attributes?: unknown;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class PromotionRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', enum: ['PERCENTAGE', 'FIXED_AMOUNT'] })
  discountType!: 'PERCENTAGE' | 'FIXED_AMOUNT';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountValue!: string;

  @ApiProperty({ type: 'string', nullable: true })
  maxDiscountAmount!: string | null;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  minOrderAmount!: string;

  @ApiProperty({ type: 'string', enum: ['ALL', 'CATEGORY', 'PRODUCT'] })
  scope!: 'ALL' | 'CATEGORY' | 'PRODUCT';

  @ApiProperty({ type: [String] })
  categoryIds!: string[];

  @ApiProperty({ type: [String] })
  productIds!: string[];

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  branchId!: string | null;

  @ApiProperty({ items: { format: 'uuid', type: 'string' }, type: 'array' })
  branchIds!: string[];

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  categoryId!: string | null;

  @ApiProperty({ type: 'boolean' })
  allowStacking!: boolean;

  @ApiProperty({ type: 'integer', nullable: true })
  usageLimit!: number | null;

  @ApiProperty({ type: 'integer', nullable: true })
  perCustomerLimit!: number | null;

  @ApiProperty({ type: 'integer' })
  usageCount!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  startAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  endAt!: string;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class PurchaseItemRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  purchaseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', nullable: true })
  code!: string | null;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', nullable: true })
  receivedQuantity!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  unitPrice!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxRate!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  lineTotal!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class PurchaseRecordResponse {
  @ApiProperty({ type: 'string', nullable: true, description: 'Giá trị hàng đã thực nhận' })
  receivedAmount!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  supplierId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  warehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  createdByName?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  createdByPhone?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  createdByUsername?: string | null;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string', format: 'date' })
  purchaseDate!: string;

  @ApiProperty({
    type: 'string',
    enum: ['DRAFT', 'CONFIRMED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'],
  })
  status!: 'DRAFT' | 'CONFIRMED' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  subtotal!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  discountAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  taxAmount!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  totalAmount!: string;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  completedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'integer' })
  version!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class RefundRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  returnId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  paymentId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string', enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'] })
  method!: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'E_WALLET' | 'OTHER';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  amount!: string;

  @ApiProperty({ type: 'string', enum: ['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED'] })
  status!: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

  @ApiProperty({ type: 'string', nullable: true })
  referenceNo!: string | null;

  @ApiProperty({ type: 'string' })
  reason!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  refundedAt!: string | null;

  @ApiProperty({ type: 'string' })
  idempotencyKey!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class ReturnItemRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  returnId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderItemId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', enum: ['RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER'] })
  condition!: 'RESALABLE' | 'DAMAGED' | 'DEFECTIVE' | 'OTHER';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  refundAmount!: string;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class SaleReturnRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  warehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  reason!: string;

  @ApiProperty({ nullable: true, type: 'string' })
  note!: string | null;

  @ApiProperty({
    type: 'string',
    enum: [
      'DRAFT',
      'CONFIRMED',
      'RECEIVED',
      'PARTIALLY_REFUNDED',
      'REFUNDED',
      'COMPLETED',
      'CANCELLED',
    ],
  })
  status!:
    | 'DRAFT'
    | 'CONFIRMED'
    | 'RECEIVED'
    | 'PARTIALLY_REFUNDED'
    | 'REFUNDED'
    | 'COMPLETED'
    | 'CANCELLED';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  refundAmount!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  receivedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  completedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'integer' })
  version!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class RolePermissionRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  roleId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  permissionId!: string;
}

export class RoleRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'boolean' })
  isSystem!: boolean;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class StockAdjustmentItemRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  adjustmentId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  systemQuantity!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  actualQuantity!: string;

  @ApiProperty({
    type: 'string',
    nullable: true,
    description: 'Exact decimal encoded as a JSON string',
  })
  difference!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiPropertyOptional({ type: 'object', nullable: true, additionalProperties: { type: 'string' } })
  product?: { id: string; name: string; sku: string | null; imageUrl: string | null } | null;

  @ApiProperty({ type: 'integer' })
  inventoryVersion!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class StockAdjustmentRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  warehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  reason!: string;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  warehouseName?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true, format: 'uuid' })
  adjustmentBranchId?: string | null;

  @ApiPropertyOptional({ enum: ['warehouse', 'branch'] })
  locationType?: 'warehouse' | 'branch';

  @ApiPropertyOptional({ type: 'string', nullable: true })
  locationName?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true, format: 'uuid' })
  branchId?: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  branchName?: string | null;

  @ApiPropertyOptional({ type: 'integer' })
  itemCount?: number;

  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  totalDifference?: string;

  @ApiProperty({ type: 'string', enum: ['DRAFT', 'CONFIRMED', 'POSTED', 'CANCELLED'] })
  status!: 'DRAFT' | 'CONFIRMED' | 'POSTED' | 'CANCELLED';

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  confirmedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  postedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'integer' })
  version!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class StockReservationRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  orderItemId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  warehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'CONSUMED', 'RELEASED', 'EXPIRED'] })
  status!: 'ACTIVE' | 'CONSUMED' | 'RELEASED' | 'EXPIRED';

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  expiresAt!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class StockTransferItemRecordResponse {
  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiPropertyOptional({ type: 'string', description: 'Exact decimal; requires data.cost.read' })
  unitCost?: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  transferId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  productId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  quantity!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class StockTransferRecordResponse {
  @ApiProperty({ enum: ['OUTBOUND', 'INBOUND', 'RETURN'] })
  kind!: 'OUTBOUND' | 'INBOUND' | 'RETURN';

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  returnOfId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  sourceWarehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  targetWarehouseId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  createdBy!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string', format: 'date' })
  transferDate!: string;

  @ApiProperty({
    type: 'string',
    enum: ['DRAFT', 'PREPARING', 'CONFIRMED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'],
  })
  status!: 'DRAFT' | 'PREPARING' | 'CONFIRMED' | 'IN_TRANSIT' | 'RECEIVED' | 'CANCELLED';

  @ApiProperty({ type: 'string', nullable: true })
  note!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  sentAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  receivedAt!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  cancelledAt!: string | null;

  @ApiProperty({ type: 'integer' })
  version!: number;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class SubscriptionPaymentRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  subscriptionId!: string;

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  amount!: string;

  @ApiProperty({ type: 'string' })
  currency!: string;

  @ApiProperty({ type: 'string', enum: ['CASH', 'BANK_TRANSFER', 'CARD', 'E_WALLET', 'OTHER'] })
  method!: 'CASH' | 'BANK_TRANSFER' | 'CARD' | 'E_WALLET' | 'OTHER';

  @ApiProperty({ type: 'string', format: 'date-time' })
  paymentDate!: string;

  @ApiProperty({ type: 'string', enum: ['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED'] })
  status!: 'PENDING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

  @ApiPropertyOptional({ type: 'string', format: 'date-time', nullable: true })
  expiresAt?: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  referenceNo!: string | null;

  @ApiProperty({ type: 'string' })
  idempotencyKey!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class SubscriptionPlanRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', enum: ['MONTHLY', 'YEARLY'] })
  billingCycle!: 'MONTHLY' | 'YEARLY';

  @ApiProperty({ type: 'string', description: 'Exact decimal encoded as a JSON string' })
  price!: string;

  @ApiProperty({ type: 'string' })
  currency!: string;

  @ApiProperty({ type: 'integer' })
  maxBranches!: number;

  @ApiProperty({ type: 'integer' })
  maxWarehouses!: number;

  @ApiProperty({ type: 'integer' })
  maxProducts!: number;

  @ApiProperty({ type: 'integer' })
  maxEmployees!: number;

  @ApiProperty({ type: 'array', items: { type: 'string' } })
  featureCodes!: string[];

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class SubscriptionRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  planId!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  startAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  endAt!: string;

  @ApiProperty({ type: 'string', enum: ['TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED'] })
  status!: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'CANCELLED';

  @ApiProperty({ type: 'boolean' })
  autoRenew!: boolean;

  @ApiProperty({ type: 'string', nullable: true, format: 'date-time' })
  trialEndsAt!: string | null;

  @ApiProperty({ type: 'object', additionalProperties: true })
  planSnapshot!: JsonValue;

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class SupplierRecordResponse {
  @ApiPropertyOptional({ type: 'string', description: 'Current supplier debt' })
  currentDebt?: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  taxCode!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  contactName!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  phone!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  email!: string | null;

  @ApiProperty({ type: 'string', nullable: true, example: '50000000' })
  creditLimit!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  address!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class UserProfileResponse {
  @ApiProperty({ type: 'string', nullable: true })
  firstName!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  lastName!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'date' })
  dob!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  address!: string | null;

  @ApiProperty({ type: 'string', nullable: true, enum: ['MALE', 'FEMALE', 'OTHER'] })
  gender!: 'MALE' | 'FEMALE' | 'OTHER' | null;
}

export class UserRecordResponse {
  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  branchId!: string | null;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  warehouseId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  roleId!: string;

  @ApiProperty({ type: 'string' })
  username!: string;

  @ApiProperty({ type: 'string' })
  fullName!: string;

  @ApiProperty({ type: 'string', nullable: true })
  firstName!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  lastName!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  email!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  phone!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  phoneNumber!: string | null;

  @ApiProperty({ type: 'string', format: 'date' })
  hireDate!: string;

  @ApiProperty({ type: UserProfileResponse })
  profile!: UserProfileResponse;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE', 'LOCKED'] })
  status!: 'ACTIVE' | 'INACTIVE' | 'LOCKED';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}

export class WarehouseRecordResponse {
  @ApiProperty({ type: 'string', nullable: true })
  phone!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  email!: string | null;

  @ApiProperty({ type: 'boolean' })
  isDamagedWarehouse!: boolean;

  @ApiProperty({ type: 'string', format: 'uuid', nullable: true })
  defaultDamagedWarehouseId!: string | null;

  @ApiProperty({ type: 'string', format: 'uuid' })
  id!: string;

  @ApiProperty({ type: 'string', format: 'uuid' })
  businessId!: string;

  @ApiProperty({ type: 'string', nullable: true, format: 'uuid' })
  branchId!: string | null;

  @ApiProperty({ type: 'string' })
  code!: string;

  @ApiProperty({ type: 'string' })
  name!: string;

  @ApiProperty({ type: 'string', nullable: true })
  address!: string | null;

  @ApiProperty({ type: 'string', enum: ['ACTIVE', 'INACTIVE'] })
  status!: 'ACTIVE' | 'INACTIVE';

  @ApiProperty({ type: 'string', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ type: 'string', format: 'date-time' })
  updatedAt!: string;
}
