import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, IsUUID, Matches, ValidateNested } from 'class-validator';

const QUANTITY_PATTERN = /^(?:0*[1-9]\d{0,14})(?:\.\d{1,3})?$|^0+\.(?=\d{1,3}$)\d*[1-9]\d*$/;

export class PricingResolveItemDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') productId!: string;
  @ApiProperty({ type: String, example: '10.000' }) @IsString() @Matches(QUANTITY_PATTERN) quantity!: string;
}

export class PricingResolveDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') customerId!: string;
  @ApiProperty({ type: () => [PricingResolveItemDto], minItems: 1, maxItems: 500 })
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => PricingResolveItemDto)
  items!: PricingResolveItemDto[];
}
