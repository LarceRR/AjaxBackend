import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegistrationResponse {
  @ApiProperty({ description: 'User ID.', example: '665f1a2b3c4d5e6f708192a3' })
  id!: string;

  @ApiProperty({ description: 'Registered username.', example: 'alex_01' })
  username!: string;

  @ApiProperty({ description: 'Public display name.', example: 'Alex Morgan' })
  displayName!: string;

  @ApiProperty({ enum: ['ACTIVE'], example: 'ACTIVE' })
  status!: 'ACTIVE';
}

export class AuthSessionResponse {
  @ApiProperty({
    description: 'Session ID.',
    example: '665f1a2b3c4d5e6f708192a3',
  })
  id!: string;

  @ApiProperty({ enum: ['mobile'], example: 'mobile' })
  clientType!: 'mobile';

  @ApiProperty({ enum: ['ios', 'android', 'unknown'], example: 'ios' })
  platform!: 'ios' | 'android' | 'unknown';

  @ApiPropertyOptional({ description: 'Device label, if provided at login.' })
  deviceName?: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  lastUsedAt?: Date;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description:
      'Absolute session expiry. Default maximum lifetime is 90 days; idle lifetime defaults to 30 days.',
  })
  expiresAt!: Date;

  @ApiProperty({ enum: ['ACTIVE', 'REVOKED', 'EXPIRED'], example: 'ACTIVE' })
  status!: 'ACTIVE' | 'REVOKED' | 'EXPIRED';
}

export class TokenPairResponse {
  @ApiProperty({
    description:
      'Short-lived JWT access token; send as a Bearer token. Default lifetime is 600 seconds (AUTH_ACCESS_TOKEN_TTL_SECONDS).',
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  })
  accessToken!: string;

  @ApiProperty({
    description:
      'Opaque rotating refresh token, valid for 30 days by default (AUTH_REFRESH_TOKEN_TTL_DAYS). Store securely and send only in the refresh request body.',
    example: 'YQq4fZQf1dBsSMlGcjUGd8eUk9jytg_4jKj4eT6tD9o',
  })
  refreshToken!: string;

  @ApiProperty({ enum: ['Bearer'], example: 'Bearer' })
  tokenType!: 'Bearer';

  @ApiProperty({
    description:
      'Access-token lifetime in seconds; configurable by the server.',
    example: 600,
  })
  expiresIn!: number;

  @ApiProperty({ type: AuthSessionResponse })
  session!: AuthSessionResponse;
}

export class CurrentUserResponse {
  @ApiProperty({ description: 'User ID.', example: '665f1a2b3c4d5e6f708192a3' })
  id!: string;

  @ApiProperty({ example: 'alex_01' })
  username!: string;

  @ApiProperty({ example: 'Alex Morgan' })
  displayName!: string;

  @ApiPropertyOptional({ format: 'email', example: 'alex@example.com' })
  email?: string;

  @ApiProperty({ enum: ['ACTIVE', 'SUSPENDED', 'DELETED'], example: 'ACTIVE' })
  status!: 'ACTIVE' | 'SUSPENDED' | 'DELETED';

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;
}

export class RevokedResponse {
  @ApiProperty({
    description: 'Whether the session was revoked.',
    example: true,
  })
  revoked!: true;
}

export class RevokedCountResponse {
  @ApiProperty({
    description: 'Number of active sessions revoked.',
    minimum: 0,
    example: 2,
  })
  revoked!: number;
}

export class PasswordChangedResponse {
  @ApiProperty({ example: true })
  changed!: true;
}

export class ValidationErrorDetail {
  @ApiProperty({ description: 'Name of the invalid request property.' })
  property!: string;

  @ApiPropertyOptional({
    description: 'Validation constraint names and their messages.',
    type: 'object',
    additionalProperties: { type: 'string' },
    example: {
      minLength: 'password must be longer than or equal to 5 characters',
    },
  })
  constraints?: Record<string, string>;
}

export class ApiErrorResponse {
  @ApiProperty({ example: 400 })
  statusCode!: number;

  @ApiProperty({ example: 'Validation failed' })
  message!: string;

  @ApiPropertyOptional({ type: [ValidationErrorDetail] })
  errors?: ValidationErrorDetail[];
}
