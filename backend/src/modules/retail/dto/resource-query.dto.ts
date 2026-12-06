import { ApiPropertyOptional, IntersectionType, PickType } from '@nestjs/swagger';
import { IsEnum, IsIn, IsNumberString, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';
import { ListQueryDto, QueryFiltersDto } from '../../../common/dto/query.dto.js';

export class PermissionQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code'] as const),
) {}

export class RoleQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class UserQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'warehouseId', 'roleId', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class EmployeeScheduleQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'warehouseId', 'userId', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['SCHEDULED', 'COMPLETED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.ScheduleStatus)
  status?: Enums.ScheduleStatus;
}

export class HolidayQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['true', 'false'])
  isActive?: 'true' | 'false';
}

export class BranchQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code', 'branchId', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class WarehouseQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class InventoryQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['warehouseId', 'productId', 'branchId', 'from', 'to'] as const),
) {}

export class ProductCategoryQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class BrandQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class ProductQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'categoryId',
    'brandId',
    'code',
    'barcode',
    'sku',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class InventoryTransactionQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'warehouseId',
    'productId',
    'createdBy',
    'type',
    'branchId',
    'from',
    'to',
  ] as const),
) {}

export class ComboQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code', 'brandId', 'categoryId', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class SupplierQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class PurchaseQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'warehouseId',
    'supplierId',
    'createdBy',
    'code',
    'branchId',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({ enum: ['DRAFT', 'CONFIRMED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.PurchaseStatus)
  status?: Enums.PurchaseStatus;
}

export class CustomerQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'warehouseId', 'code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['true', 'false'] })
  @IsOptional()
  @IsIn(['true', 'false'])
  excludeWalkIn?: string;

  @ApiPropertyOptional({ enum: ['MALE', 'FEMALE', 'OTHER'] })
  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  gender?: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  minSpent?: string;

  @ApiPropertyOptional({ type: 'string' })
  @IsOptional()
  @IsNumberString({ no_symbols: true })
  maxSpent?: string;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class SaleReturnQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'warehouseId',
    'createdBy',
    'code',
    'branchId',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({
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
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.ReturnStatus)
  status?: Enums.ReturnStatus;

  @ApiPropertyOptional({ enum: ['REQUESTED', 'INSPECTING', 'PROCESSED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['REQUESTED', 'INSPECTING', 'PROCESSED', 'CANCELLED'])
  workflowStatus?: 'REQUESTED' | 'INSPECTING' | 'PROCESSED' | 'CANCELLED';
}

export class OrderQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'branchId',
    'warehouseId',
    'customerId',
    'createdBy',
    'code',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({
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
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.OrderStatus)
  status?: Enums.OrderStatus;
}

export class PromotionQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;

  @ApiPropertyOptional({ enum: ['RUNNING', 'UPCOMING', 'EXPIRED', 'INACTIVE'] })
  @IsOptional()
  @IsIn(['RUNNING', 'UPCOMING', 'EXPIRED', 'INACTIVE'])
  state?: 'RUNNING' | 'UPCOMING' | 'EXPIRED' | 'INACTIVE';
}

export class StockTransferQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'createdBy',
    'code',
    'branchId',
    'warehouseId',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({
    enum: ['DRAFT', 'PREPARING', 'CONFIRMED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'],
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.TransferStatus)
  status?: Enums.TransferStatus;
}

export class StockAdjustmentQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'warehouseId',
    'createdBy',
    'code',
    'branchId',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({ enum: ['DRAFT', 'CONFIRMED', 'POSTED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.AdjustmentStatus)
  status?: Enums.AdjustmentStatus;

  @ApiPropertyOptional({ enum: ['PENDING'] })
  @IsOptional()
  @IsIn(['PENDING'])
  statusGroup?: 'PENDING';

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @IsOptional()
  @IsUUID()
  locationWarehouseId?: string;

  @ApiPropertyOptional({ format: 'uuid', type: 'string' })
  @IsOptional()
  @IsUUID()
  locationBranchId?: string;
}

export class PaymentQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'createdBy', 'method', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.PaymentStatus)
  status?: Enums.PaymentStatus;
}

export class DeliveryQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'assignedTo',
    'code',
    'branchId',
    'warehouseId',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({
    enum: ['PENDING', 'ASSIGNED', 'DELIVERING', 'DELIVERED', 'FAILED', 'CANCELLED'],
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.DeliveryStatus)
  status?: Enums.DeliveryStatus;
}

export class InvoiceQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'warehouseId', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['DRAFT', 'ISSUED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.InvoiceStatus)
  status?: Enums.InvoiceStatus;

  @ApiPropertyOptional({ enum: ['CASH', 'BANK_TRANSFER'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['CASH', 'BANK_TRANSFER'])
  paymentMethod?: 'CASH' | 'BANK_TRANSFER';

  @ApiPropertyOptional({ enum: ['DELIVERY', 'PICKUP', 'TAKEAWAY'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(['DELIVERY', 'PICKUP', 'TAKEAWAY'])
  fulfillmentType?: 'DELIVERY' | 'PICKUP' | 'TAKEAWAY';
}

export class CashbookEntryQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, [
    'branchId',
    'createdBy',
    'method',
    'type',
    'code',
    'from',
    'to',
  ] as const),
) {
  @ApiPropertyOptional({ enum: ['DRAFT', 'POSTED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.CashbookStatus)
  status?: Enums.CashbookStatus;
}

export class CashSettlementQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['branchId', 'userId', 'code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['OPEN', 'CLOSED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.SettlementStatus)
  status?: Enums.SettlementStatus;
}

export class SubscriptionPlanQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}

export class SubscriptionQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['TRIAL', 'ACTIVE', 'EXPIRED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.SubscriptionStatus)
  status?: Enums.SubscriptionStatus;
}

export class SubscriptionPaymentQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['method', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['PENDING', 'COMPLETED', 'FAILED', 'CANCELLED'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.PaymentStatus)
  status?: Enums.PaymentStatus;
}

export class BusinessQueryDto extends IntersectionType(
  ListQueryDto,
  PickType(QueryFiltersDto, ['code', 'from', 'to'] as const),
) {
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.EntityStatus)
  status?: Enums.EntityStatus;
}
