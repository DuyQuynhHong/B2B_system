import { ApiProperty } from '@nestjs/swagger';
import type { PageMeta } from '../../../../common/paginated-result.js';

export class PageMetaResponse implements PageMeta {
  @ApiProperty()
  page!: number;

  @ApiProperty()
  limit!: number;

  @ApiProperty()
  total!: number;

  @ApiProperty()
  totalPages!: number;
}
