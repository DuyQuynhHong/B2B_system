import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { SupplierStatus } from '../supplier-status.enum.js';

export class SupplierStatusDto {
  @ApiProperty({ enum: SupplierStatus })
  @IsEnum(SupplierStatus)
  status!: SupplierStatus;
}
