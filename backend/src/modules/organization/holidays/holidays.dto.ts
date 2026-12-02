import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateHolidayDto {
  @ApiProperty({ maxLength: 200, type: 'string' })
  @IsString()
  @MaxLength(200)
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ format: 'date', type: 'string' })
  @IsDateString({ strict: true })
  holidayDate!: string;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiPropertyOptional({ type: 'boolean', default: true })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateHolidayDto extends PartialType(
  PickType(CreateHolidayDto, ['name', 'holidayDate', 'description', 'isActive'] as const),
  { skipNullProperties: false },
) {}

export { EmptyActionDto as DeleteHolidayDto } from '../../../common/dto/action.dto.js';
