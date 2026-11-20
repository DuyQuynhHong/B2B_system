import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCategoryDto {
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

export class UpdateCategoryDto extends PartialType(
  PickType(CreateCategoryDto, ['name', 'description'] as const),
  { skipNullProperties: false },
) {}

export { EntityStatusUpdateDto as UpdateCategoryStatusDto } from '../../../common/dto/action.dto.js';
