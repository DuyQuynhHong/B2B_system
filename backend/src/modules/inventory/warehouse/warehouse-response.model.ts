import { ApiProperty } from '@nestjs/swagger';
import { entity_status } from '../../../../generated/prisma/enums.js';
import type { WarehouseResponse } from './warehouse-response.interface.js';

export class WarehouseResponseModel implements WarehouseResponse {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  address!: string;

  @ApiProperty({ enum: entity_status })
  status!: entity_status;
}

// Documents the envelope produced by ApiResponseInterceptor.
export class WarehouseDataResponseModel {
  @ApiProperty({ type: Boolean, enum: [true] })
  success!: true;

  @ApiProperty({ type: () => WarehouseResponseModel })
  data!: WarehouseResponseModel;
}
