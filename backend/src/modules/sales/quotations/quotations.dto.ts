import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { QuotationStatus } from '../../../../generated/prisma/enums.js';
import { ListQueryDto } from '../../../common/dto/query.dto.js';
import { trimInput } from '../../../common/request-validation.js';

export class QuotationQueryDto extends ListQueryDto {
  @IsOptional()
  @IsEnum(QuotationStatus)
  status?: QuotationStatus;

  @IsOptional()
  @IsUUID()
  branchId?: string;
}

class QuotationLineDto {
  @IsUUID()
  productId!: string;

  @Matches(/^\d{1,9}(\.\d{1,3})?$/)
  quantity!: string;

  @ValidateIf((_object, value) => value !== undefined)
  @Matches(/^\d{1,12}(\.\d{1,4})?$/)
  unitPrice?: string;
}

export class QuotationDto {
  @IsUUID()
  branchId!: string;

  @IsUUID()
  customerId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  validUntil!: string;

  @Transform(trimInput)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string | null;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => QuotationLineDto)
  items!: QuotationLineDto[];
}

export class EditQuotationDto extends QuotationDto {
  @IsInt()
  @Min(0)
  version!: number;
}

export class ChangeQuotationStatusDto {
  @IsEnum(QuotationStatus)
  status!: QuotationStatus;

  @IsInt()
  @Min(0)
  version!: number;
}
