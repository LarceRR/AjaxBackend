import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { UsersModule } from '../users/users.module.js';
import { RbacModule } from '../rbac/rbac.module.js';
import { AuthController } from './auth.controller.js';
import { JwtAuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { AuthRateLimitService } from './rate-limit.service.js';
import {
  AuthSession,
  AuthSessionSchema,
} from './schemas/auth-session.schema.js';
import {
  AuthRateLimit,
  AuthRateLimitSchema,
} from './schemas/auth-rate-limit.schema.js';
import {
  RefreshIdempotency,
  RefreshIdempotencySchema,
} from './schemas/refresh-idempotency.schema.js';
import {
  RefreshToken,
  RefreshTokenSchema,
} from './schemas/refresh-token.schema.js';
import {
  SecurityEvent,
  SecurityEventSchema,
} from './schemas/security-event.schema.js';

@Module({
  imports: [
    UsersModule,
    forwardRef(() => RbacModule),
    MongooseModule.forFeature([
      { name: AuthSession.name, schema: AuthSessionSchema },
      { name: RefreshToken.name, schema: RefreshTokenSchema },
      { name: RefreshIdempotency.name, schema: RefreshIdempotencySchema },
      { name: AuthRateLimit.name, schema: AuthRateLimitSchema },
      { name: SecurityEvent.name, schema: SecurityEventSchema },
    ]),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthRateLimitService, JwtAuthGuard],
  exports: [AuthService, JwtAuthGuard],
})
export class AuthModule {}
