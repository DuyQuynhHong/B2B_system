import { ApiProperty } from '@nestjs/swagger';

export const productSummarySelect = { id: true, code: true, name: true, unit: true } as const;

export class ProductSummaryModel {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  code!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  unit!: string;
}
