import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ROLES, type Role } from './auth.service.js';

export class LoginDto {
  @IsString()
  @MaxLength(64)
  username: string;

  @IsString()
  @MaxLength(200)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @MaxLength(200)
  currentPassword: string;

  @IsString()
  @MaxLength(200)
  newPassword: string;
}

export class CreateUserDto {
  @IsString()
  @MaxLength(32)
  username: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @IsIn(ROLES)
  role: Role;

  @IsString()
  @MaxLength(200)
  password: string;
}

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: Role;

  @IsOptional()
  @IsBoolean()
  disabled?: boolean;

  /** Admin reset: the user signs in with this next time. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  password?: string;
}
