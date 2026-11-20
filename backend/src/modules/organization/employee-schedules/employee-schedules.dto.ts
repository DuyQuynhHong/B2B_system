import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import * as Enums from '../../../../generated/prisma/enums.js';

export class CreateEmployeeScheduleDto {
  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ format: 'uuid', type: 'string' })
  @IsUUID()
  branchId!: string;

  @ApiProperty({ format: 'date', type: 'string' })
  @IsDateString({ strict: true })
  workDate!: string;

  @ApiProperty({ format: 'date-time', type: 'string' })
  @IsDateString({ strict: true })
  startsAt!: string;

  @ApiProperty({ format: 'date-time', type: 'string' })
  @IsDateString({ strict: true })
  endsAt!: string;

  @ApiPropertyOptional({ enum: ['SCHEDULED', 'COMPLETED', 'CANCELLED'], type: 'string' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsEnum(Enums.ScheduleStatus)
  status?: Enums.ScheduleStatus;

  @ApiPropertyOptional({ nullable: true, type: 'string' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;
}

export class UpdateEmployeeScheduleDto extends PartialType(
  PickType(CreateEmployeeScheduleDto, [
    'userId',
    'branchId',
    'workDate',
    'startsAt',
    'endsAt',
    'status',
    'note',
  ] as const),
  { skipNullProperties: false },
) {}

export { EmptyActionDto as DeleteEmployeeScheduleDto } from '../../../common/dto/action.dto.js';
