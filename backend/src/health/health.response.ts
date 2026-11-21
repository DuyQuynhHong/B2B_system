import { ApiProperty } from '@nestjs/swagger';
import type { SuccessResponse } from '../common/responses/api-response.types.js';

export class HealthResponse {
  @ApiProperty({ enum: ['ok'] })
  status!: 'ok';
}

export type HealthOutput = SuccessResponse<HealthResponse>;
