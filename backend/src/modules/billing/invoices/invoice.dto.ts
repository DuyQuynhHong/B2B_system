import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID, ValidateIf } from 'class-validator';
import { invoice_status } from '../../../../generated/prisma/enums.js';
import { IsCalendarDate, PageQueryDto } from '../../../common/request-validation.js';

export class CreateInvoiceDto {
  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  invoiceDate!: string;

  @ApiProperty({ format: 'date' })
  @IsCalendarDate()
  dueDate!: string;
}

export class UpdateInvoiceDto {
  @ApiPropertyOptional({ format: 'date' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsCalendarDate()
  invoiceDate?: string;

  @ApiPropertyOptional({ format: 'date' })
  @ValidateIf((_o, value) => value !== undefined)
  @IsCalendarDate()
  dueDate?: string;
}

export class InvoicesQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  customerId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  deliveryId?: string;

  @ApiPropertyOptional({ enum: invoice_status })
  @IsOptional()
  @IsEnum(invoice_status)
  status?: invoice_status;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  fromDate?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsCalendarDate()
  toDate?: string;
}
