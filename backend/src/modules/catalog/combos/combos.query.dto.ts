import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ComboAvailabilityQueryDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  warehouseId!: string;
}

export { ComboQueryDto } from '../../retail/dto/resource-query.dto.js';
