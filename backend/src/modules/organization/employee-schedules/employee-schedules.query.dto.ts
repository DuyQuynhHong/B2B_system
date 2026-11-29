import { PickType } from '@nestjs/swagger';
import { EmployeeScheduleQueryDto } from '../../retail/dto/resource-query.dto.js';

export { EmployeeScheduleQueryDto };

export class MyEmployeeScheduleQueryDto extends PickType(EmployeeScheduleQueryDto, [
  'page',
  'limit',
  'sort',
  'direction',
  'from',
  'to',
  'status',
] as const) {}
