import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsUUID, ValidateNested } from 'class-validator';
import * as Lines from '../../../common/dto/document-lines.dto.js';

export class CheckAvailabilityDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  warehouseId!: string;

  @ApiProperty({ type: () => Lines.TransferLineDto, isArray: true })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => Lines.TransferLineDto)
  items!: Lines.TransferLineDto[];
}
