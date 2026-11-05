import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';
import { reservation_status } from '../../../../generated/prisma/enums.js';
import { PageQueryDto } from '../../../common/request-validation.js';

export class ReservationsQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  salesOrderId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  saleOrderItemId?: string;

  @ApiPropertyOptional({ enum: reservation_status })
  @IsOptional()
  @IsEnum(reservation_status)
  status?: reservation_status;
}
