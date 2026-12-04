import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const day = /^\d{4}-\d{2}-\d{2}$/;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;

export const workRequestKinds = ['AVAILABILITY', 'LEAVE', 'LATE', 'SWAP'] as const;

export type WorkRequestKind = (typeof workRequestKinds)[number];

export class WeekDto {
  @IsDateString({ strict: true })
  @Matches(day)
  week!: string;
}

export class LocationDto {
  @IsIn(['branches', 'warehouses'])
  kind!: 'branches' | 'warehouses';

  @IsUUID()
  locationId!: string;
}

export class ShiftTemplateScopeDto {
  @IsIn(['branches', 'warehouses', 'company'])
  kind!: LocationDto['kind'] | 'company';

  @ValidateIf((value: ShiftTemplateScopeDto) => value.kind !== 'company')
  @IsUUID()
  locationId?: string;
}

export class SaveShiftTemplateDto extends ShiftTemplateScopeDto {
  @IsString()
  @MaxLength(100)
  name!: string;

  @Matches(time)
  startTime!: string;

  @Matches(time)
  endTime!: string;
}

export class LocationWeekDto extends LocationDto {
  @IsDateString({ strict: true })
  @Matches(day)
  week!: string;
}

export class MonthlyReportDto extends LocationDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  month!: string;
}

export class WorkWindowDto {
  @IsDateString({ strict: true })
  @Matches(day)
  workDate!: string;

  @Matches(time)
  startTime!: string;

  @Matches(time)
  endTime!: string;
}

export class AssignmentDto extends WorkWindowDto {
  @IsUUID()
  userId!: string;
}

export class RegisterAvailabilityDto extends WeekDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => WorkWindowDto)
  windows!: WorkWindowDto[];
}

export class CoverageDto extends WorkWindowDto {
  @IsInt()
  @Min(1)
  @Max(300)
  minimum!: number;
}

export class TargetDto {
  @IsUUID()
  userId!: string;

  @IsInt()
  @Min(0)
  @Max(10_080)
  minutes!: number;
}

export class PublishPlanDto extends LocationWeekDto {
  @IsInt()
  @Min(0)
  version!: number;
}

export class SavePlanDto extends PublishPlanDto {
  @IsArray()
  @ArrayMaxSize(1200)
  @ValidateNested({ each: true })
  @Type(() => AssignmentDto)
  assignments!: AssignmentDto[];

  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => CoverageDto)
  coverage!: CoverageDto[];

  @IsArray()
  @ArrayMaxSize(600)
  @ValidateNested({ each: true })
  @Type(() => TargetDto)
  targets!: TargetDto[];
}

export class CreateWorkRequestDto {
  @IsIn(workRequestKinds)
  kind!: WorkRequestKind;

  @IsDateString({ strict: true })
  @Matches(day)
  workDate!: string;

  @IsOptional()
  @Matches(time)
  startTime?: string;

  @IsOptional()
  @Matches(time)
  endTime?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsOptional()
  @IsUUID()
  scheduleId?: string;

  @IsOptional()
  @IsUUID()
  otherScheduleId?: string;
}

export class ReviewWorkRequestDto extends LocationDto {
  @IsIn(['APPROVED', 'REJECTED'])
  status!: 'APPROVED' | 'REJECTED';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @IsOptional()
  @IsUUID()
  replacementUserId?: string;
}

export class AssignReplacementDto extends LocationDto {
  @IsUUID()
  replacementUserId!: string;
}
