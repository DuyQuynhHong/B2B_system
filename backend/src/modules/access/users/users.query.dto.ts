import { IsOptional, IsString, MaxLength } from 'class-validator';

export { UserQueryDto } from '../../retail/dto/resource-query.dto.js';

export class LocationManagerQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  keyword?: string;
}
