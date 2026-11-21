import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ApiErrorResponse {
  @ApiProperty({ enum: [false] })
  success!: false;

  @ApiProperty({ type: 'integer' })
  statusCode!: number;

  @ApiProperty({ example: 'PERMISSION_DENIED' })
  code!: string;

  @ApiProperty()
  message!: string;

  @ApiPropertyOptional({ type: [String] })
  details?: string[];
}
