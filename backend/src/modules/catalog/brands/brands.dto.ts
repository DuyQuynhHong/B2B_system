import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateBrandDto {
  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;
}

export class UpdateBrandDto extends PartialType(
  PickType(CreateBrandDto, ['name', 'description'] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateBrandStatusDto } from '../../../common/dto/action.dto.js';
