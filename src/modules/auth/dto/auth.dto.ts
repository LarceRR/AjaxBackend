import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({
    description:
      'Unique username. Comparison is case-insensitive; the value must match the registration pattern.',
    minLength: 3,
    maxLength: 64,
    pattern: '^[A-Za-z0-9][A-Za-z0-9._-]*$',
    example: 'alex_01',
  })
  @IsString()
  @Length(3, 64)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)
  username!: string;
  @ApiProperty({
    description: 'Password.',
    minLength: 5,
    maxLength: 128,
    writeOnly: true,
    example: 'correct-horse-battery-123',
  })
  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;
  @ApiProperty({
    description: 'Public display name. Leading/trailing whitespace is trimmed.',
    minLength: 1,
    maxLength: 120,
    example: 'Alex Morgan',
  })
  @IsString()
  @Length(1, 120)
  displayName!: string;
  @ApiPropertyOptional({
    description:
      'Informational email address; it is not used for login or recovery.',
    maxLength: 254,
    format: 'email',
    example: 'alex@example.com',
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;
}
export class LoginDto {
  @ApiProperty({
    description:
      'Username; comparison is case-insensitive. Login validates length but does not apply the registration character pattern.',
    minLength: 3,
    maxLength: 64,
    example: 'alex_01',
  })
  @IsString()
  @Length(3, 64)
  username!: string;
  @ApiProperty({
    description: 'Password.',
    minLength: 5,
    maxLength: 128,
    writeOnly: true,
    example: 'correct-horse-battery-123',
  })
  @IsString()
  @MinLength(5)
  @MaxLength(128)
  password!: string;
  @ApiPropertyOptional({
    description: 'Client type. Only mobile clients are currently supported.',
    enum: ['mobile'],
    default: 'mobile',
  })
  @IsOptional()
  @IsIn(['mobile'])
  clientType?: 'mobile';
  @ApiPropertyOptional({
    description: 'Mobile platform. Defaults to unknown when omitted.',
    enum: ['ios', 'android', 'unknown'],
    default: 'unknown',
  })
  @IsOptional()
  @IsIn(['ios', 'android', 'unknown'])
  platform?: 'ios' | 'android' | 'unknown';
  @ApiPropertyOptional({
    description: 'Optional device label stored with the session.',
    maxLength: 120,
    example: 'Alex iPhone',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;
}
export class RefreshDto {
  @ApiProperty({
    description:
      'Opaque refresh token returned by login or a previous refresh. Minimum 43 characters; no application-level maximum length. Tokens are rotated on use.',
    minLength: 43,
    writeOnly: true,
    example: 'YQq4fZQf1dBsSMlGcjUGd8eUk9jytg_4jKj4eT6tD9o',
  })
  @IsString()
  @MinLength(43)
  refreshToken!: string;
}
export class ChangePasswordDto {
  @ApiProperty({
    description: 'The current account password.',
    minLength: 5,
    maxLength: 128,
    writeOnly: true,
  })
  @IsString()
  @MinLength(5)
  @MaxLength(128)
  currentPassword!: string;
  @ApiProperty({
    description:
      'The new account password. Changing it revokes all active sessions, including the current one.',
    minLength: 5,
    maxLength: 128,
    writeOnly: true,
  })
  @IsString()
  @MinLength(5)
  @MaxLength(128)
  newPassword!: string;
}
