import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import {
  ChangePasswordDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
} from './dto/auth.dto.js';
import { AuthService } from './auth.service.js';
import { Authenticated, CurrentAuth, Public } from './auth.decorator.js';
import type { AuthContext } from './auth.decorator.js';
import { JwtAuthGuard } from './auth.guard.js';
import { PermissionsGuard } from '../rbac/permissions.guard.js';
import {
  ApiErrorResponse,
  AuthSessionResponse,
  CurrentUserResponse,
  PasswordChangedResponse,
  RegistrationResponse,
  RevokedCountResponse,
  RevokedResponse,
  TokenPairResponse,
} from './auth.responses.js';

@Controller('auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiTags('Authentication')
@ApiBearerAuth('access-token')
@ApiInternalServerErrorResponse({
  description: 'Unexpected server error.',
  type: ApiErrorResponse,
})
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({
    summary: 'Register a user account',
    description:
      'Creates an account and returns its public profile. Registration can be disabled by the server with AUTH_REGISTRATION_ENABLED. Rate limit: 5 requests per client IP per 60 seconds by default (AUTH_REGISTER_RATE_LIMIT); the window is fixed at 60 seconds. No pagination or other endpoint-specific quota applies.',
    security: [],
  })
  @ApiCreatedResponse({
    description: 'Account created.',
    type: RegistrationResponse,
  })
  @ApiBadRequestResponse({
    description:
      'Request validation failed. Unknown properties are rejected; username must match the documented pattern.',
    type: ApiErrorResponse,
  })
  @ApiForbiddenResponse({
    description: 'Registration is disabled on this server.',
    type: ApiErrorResponse,
  })
  @ApiConflictResponse({
    description: 'Username is already in use.',
    type: ApiErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description:
      'Registration limit exceeded for the client IP address during the current 60-second window.',
    type: ApiErrorResponse,
  })
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.auth.register(dto, this.requestInfo(req));
  }
  @Public()
  @Post('login')
  @ApiOperation({
    summary: 'Log in and create a session',
    description:
      'Validates credentials and creates a mobile session. Rate limit: 10 requests per client IP and separately 10 per normalized username per 60 seconds by default (AUTH_LOGIN_RATE_LIMIT); both counters must allow the request. The 60-second window is fixed. No other endpoint-specific quota applies.',
    security: [],
  })
  @ApiCreatedResponse({
    description: 'Authenticated; token pair and session returned.',
    type: TokenPairResponse,
  })
  @ApiBadRequestResponse({
    description: 'Request validation failed. Unknown properties are rejected.',
    type: ApiErrorResponse,
  })
  @ApiUnauthorizedResponse({
    description: 'Credentials are invalid or the account is unavailable.',
    type: ApiErrorResponse,
  })
  @ApiConflictResponse({
    description: 'Account data changed concurrently while logging in.',
    type: ApiErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description:
      'The client IP or normalized username exceeded its login limit during the current 60-second window.',
    type: ApiErrorResponse,
  })
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, {
      ...this.requestInfo(req),
      platform: dto.platform,
      deviceName: dto.deviceName,
    });
  }
  @Public()
  @Post('refresh')
  @ApiOperation({
    summary: 'Rotate a refresh token',
    description:
      'Consumes the supplied refresh token and returns a replacement token pair. Reuse of a refresh token is rejected and may revoke its token family and session. Rate limit: 20 requests per client IP per 60 seconds by default (AUTH_REFRESH_RATE_LIMIT); the window is fixed at 60 seconds.',
    security: [],
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Optional key for safely retrying a refresh after a lost response. Reuse the same key with the same refresh token. The result is retained for AUTH_IDEMPOTENCY_WINDOW_SECONDS (300 seconds by default). No application-level maximum length is enforced.',
    schema: { type: 'string' },
  })
  @ApiCreatedResponse({
    description: 'Refresh token rotated; new token pair and session returned.',
    type: TokenPairResponse,
  })
  @ApiBadRequestResponse({
    description: 'Request validation failed.',
    type: ApiErrorResponse,
  })
  @ApiUnauthorizedResponse({
    description:
      'Refresh token is invalid, expired, already used, or belongs to an invalid session.',
    type: ApiErrorResponse,
  })
  @ApiTooManyRequestsResponse({
    description:
      'Refresh limit exceeded for the client IP address during the current 60-second window.',
    type: ApiErrorResponse,
  })
  refresh(
    @Body() dto: RefreshDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    return this.auth.refresh(dto.refreshToken, key, this.requestInfo(req));
  }
  @Authenticated()
  @Post('logout')
  @ApiOperation({
    summary: 'Log out the current session',
    description:
      'Revokes the session represented by the access token. Repeating the request is safe and still returns revoked=true. No endpoint-specific rate limit is configured.',
  })
  @ApiCreatedResponse({ type: RevokedResponse })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  logout(@CurrentAuth() auth: AuthContext) {
    return this.auth.logout(auth.userId, auth.sessionId);
  }
  @Authenticated()
  @Post('logout-all')
  @ApiOperation({
    summary: 'Log out all sessions',
    description:
      'Revokes every active session belonging to the authenticated user, including the current session. No endpoint-specific rate limit is configured.',
  })
  @ApiCreatedResponse({ type: RevokedCountResponse })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  logoutAll(@CurrentAuth() auth: AuthContext) {
    return this.auth.logoutAll(auth.userId);
  }
  @Authenticated()
  @Post('logout-others')
  @ApiOperation({
    summary: 'Log out other sessions',
    description:
      'Revokes every active session belonging to the authenticated user except the current session. No endpoint-specific rate limit is configured.',
  })
  @ApiCreatedResponse({ type: RevokedCountResponse })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  logoutOthers(@CurrentAuth() auth: AuthContext) {
    return this.auth.logoutOthers(auth.userId, auth.sessionId);
  }
  @Authenticated()
  @Get('me')
  @ApiOperation({
    summary: 'Get the authenticated user profile',
    description:
      'Returns the account profile for the subject of the access token. No endpoint-specific rate limit applies.',
  })
  @ApiOkResponse({ type: CurrentUserResponse })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  @ApiNotFoundResponse({
    description: 'User does not exist.',
    type: ApiErrorResponse,
  })
  me(@CurrentAuth() auth: AuthContext) {
    return this.auth.me(auth.userId);
  }
  @Authenticated()
  @Get('sessions')
  @ApiOperation({
    summary: 'List the user sessions',
    description:
      'Returns all sessions for the authenticated user, newest first. This endpoint is not paginated and has no endpoint-specific rate limit.',
  })
  @ApiOkResponse({ type: [AuthSessionResponse] })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  sessions(@CurrentAuth() auth: AuthContext) {
    return this.auth.listSessions(auth.userId);
  }
  @Authenticated()
  @Get('sessions/current')
  @ApiOperation({
    summary: 'Get the current session',
    description:
      'Returns the session associated with the presented access token. No endpoint-specific rate limit applies.',
  })
  @ApiOkResponse({ type: AuthSessionResponse })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  @ApiNotFoundResponse({
    description: 'Current session was not found.',
    type: ApiErrorResponse,
  })
  currentSession(@CurrentAuth() auth: AuthContext) {
    return this.auth.getSession(auth.userId, auth.sessionId);
  }
  @Authenticated()
  @Delete('sessions/:sessionId')
  @ApiOperation({
    summary: 'Revoke a session',
    description:
      'Revokes the specified session if it belongs to the authenticated user. Session revocation is irreversible. No endpoint-specific rate limit applies.',
  })
  @ApiParam({
    name: 'sessionId',
    description: 'Session ID (MongoDB ObjectId).',
    example: '665f1a2b3c4d5e6f708192a3',
    schema: { type: 'string', pattern: '^[a-fA-F0-9]{24}$' },
  })
  @ApiOkResponse({ type: RevokedResponse })
  @ApiUnauthorizedResponse({
    description: 'A valid access token is required.',
    type: ApiErrorResponse,
  })
  @ApiNotFoundResponse({
    description: 'Session does not exist or is not owned by the user.',
    type: ApiErrorResponse,
  })
  revokeSession(
    @CurrentAuth() auth: AuthContext,
    @Param('sessionId') sessionId: string,
  ) {
    return this.auth.revokeSession(auth.userId, sessionId);
  }
  @Authenticated()
  @Post('password/change')
  @ApiOperation({
    summary: 'Change the account password',
    description:
      'Changes the password after verifying the current password and revokes every active session, including the session used for this request. The client must authenticate again. No endpoint-specific rate limit is configured.',
  })
  @ApiCreatedResponse({ type: PasswordChangedResponse })
  @ApiBadRequestResponse({
    description: 'Request validation failed.',
    type: ApiErrorResponse,
  })
  @ApiUnauthorizedResponse({
    description: 'Access token or current password is invalid.',
    type: ApiErrorResponse,
  })
  @ApiConflictResponse({
    description: 'Password changed concurrently by another request.',
    type: ApiErrorResponse,
  })
  changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentAuth() auth: AuthContext,
  ) {
    return this.auth.changePassword(auth.userId, auth.sessionId, dto);
  }
  private requestInfo(req: Request) {
    return {
      ipAddress: typeof req.ip === 'string' ? req.ip.slice(0, 45) : undefined,
      userAgent:
        typeof req.headers['user-agent'] === 'string'
          ? req.headers['user-agent']
          : undefined,
    };
  }
}
