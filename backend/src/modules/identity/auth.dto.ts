import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
  IsDefined,
} from 'class-validator';
import { trimInput } from '../../common/request-validation.js';

export class BusinessCodeDto {
  @ApiProperty({ example: 'SHOP_DEMO', minLength: 3, maxLength: 50 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Matches(/^[A-Z0-9][A-Z0-9_-]{2,49}$/)
  businessCode!: string;
}

export class UpdateOwnProfileDto {
  @IsString()
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MaxLength(100)
  lastName!: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string | null;

  @IsOptional()
  @IsIn(['MALE', 'FEMALE', 'OTHER'])
  gender?: string | null;

  @IsOptional()
  @IsDateString()
  dob?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  address?: string | null;
}

export class DeleteOwnAccountDto {
  @IsString()
  @Length(1, 128)
  password!: string;
}

export class LoginDto {
  @ApiProperty({ example: 'owner', minLength: 3, maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{2,99}$/)
  username!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, format: 'password' })
  @IsString()
  @Length(12, 128)
  password!: string;
}

export class LoginOtpChallengeDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  challengeId!: string;
}

export class VerifyLoginOtpDto extends LoginOtpChallengeDto {
  @ApiProperty({ example: '123456', minLength: 6, maxLength: 6 })
  @IsString()
  @Matches(/^[0-9]{6}$/)
  code!: string;
}

export class RegisterBusinessDto {
  @ApiProperty({ example: 'owner', minLength: 3, maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Matches(/^[a-z0-9][a-z0-9._-]{2,99}$/)
  username!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, format: 'password' })
  @IsString()
  @Length(12, 128)
  password!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trimInput)
  @IsString()
  @Length(1, 200)
  businessName!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trimInput)
  @IsString()
  @Length(1, 200)
  fullName!: string;

  @ApiProperty({ maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ type: String, maxLength: 30 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @Length(1, 30)
  phone?: string;

  @ApiPropertyOptional({ type: String, maxLength: 50 })
  @IsOptional()
  @Transform(trimInput)
  @IsString()
  @Length(1, 50)
  taxCode?: string;
}

export class GoogleLoginDto {
  @ApiProperty()
  @IsString()
  @Matches(/^[\w-]+\.[\w-]+\.[\w-]+$/)
  @MaxLength(5000)
  credential!: string;
}

export class VerifyRegistrationOtpDto extends VerifyLoginOtpDto {
  @ApiProperty({ type: RegisterBusinessDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => RegisterBusinessDto)
  registration!: RegisterBusinessDto;
}

export class RefreshDto {
  @ApiProperty({ minLength: 43, maxLength: 43 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  refreshToken!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ minLength: 12, maxLength: 128, format: 'password' })
  @IsString()
  @Length(12, 128)
  currentPassword!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, format: 'password' })
  @IsString()
  @Length(12, 128)
  newPassword!: string;
}

export class ForgotPasswordDto extends BusinessCodeDto {
  @ApiProperty({ maxLength: 254 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ minLength: 43, maxLength: 43 })
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  token!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, format: 'password' })
  @IsString()
  @Length(12, 128)
  newPassword!: string;
}
