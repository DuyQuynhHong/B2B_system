import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const day = /^\d{4}-\d{2}-\d{2}$/;
const time = /^([01]\d|2[0-3]):[0-5]\d$/;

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

export class AssignWeeklyShiftsDto extends LocationWeekDto {
  @IsUUID()
  templateId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(600)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  userIds!: string[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  weekdays!: number[];
}
