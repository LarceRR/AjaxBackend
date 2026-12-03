import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as argon2 from 'argon2';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import { Types } from 'mongoose';
import type { ClientSession, Connection, Model } from 'mongoose';
import type { AuthConfig } from '../../config/configuration.types.js';
import { UserDocument, UserStatus } from '../users/schemas/user.schema.js';
import {
  UsersService,
  normalizeUsername,
  validateUsername,
} from '../users/users.service.js';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto.js';
import { AuthRateLimitService } from './rate-limit.service.js';
import {
  AuthSession,
  AuthSessionDocument,
  SessionStatus,
} from './schemas/auth-session.schema.js';
import { RefreshToken } from './schemas/refresh-token.schema.js';
import {
  RefreshIdempotency,
  RefreshIdempotencyDocument,
} from './schemas/refresh-idempotency.schema.js';
import { SecurityEvent } from './schemas/security-event.schema.js';
import { RbacService } from '../rbac/rbac.service.js';

interface RequestInfo {
  ipAddress?: string;
  userAgent?: string;
}
export interface AccessContext {
  userId: string;
  sessionId: string;
}

@Injectable()
export class AuthService {
  private readonly config: AuthConfig;
  private readonly fakeHash: Promise<string>;
  constructor(
    config: ConfigService,
    private readonly users: UsersService,
    private readonly rbac: RbacService,
    private readonly rateLimit: AuthRateLimitService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(AuthSession.name)
    private readonly sessions: Model<AuthSession>,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokens: Model<RefreshToken>,
    @InjectModel(RefreshIdempotency.name)
    private readonly idem: Model<RefreshIdempotency>,
    @InjectModel(SecurityEvent.name)
    private readonly events: Model<SecurityEvent>,
  ) {
    this.config = config.getOrThrow<AuthConfig>('auth');
    this.fakeHash = argon2.hash('not-a-real-password', this.argonOptions());
  }
  async register(dto: RegisterDto, info: RequestInfo) {
    if (!this.config.registrationEnabled)
      throw new ForbiddenException('Registration is disabled');
    const usernameNormalized = normalizeUsername(dto.username);
    if (!validateUsername(usernameNormalized))
      throw new ConflictException('Invalid registration data');
    await this.rateLimit.consume(
      `register:${info.ipAddress ?? 'unknown'}`,
      this.config.registerRateLimit,
    );
    const passwordHash = await argon2.hash(dto.password, this.argonOptions());
    try {
      const user = await this.users.create({
        username: dto.username.trim(),
        usernameNormalized,
        passwordHash,
        displayName: dto.displayName.trim(),
        email: dto.email?.trim() || undefined,
        status: UserStatus.ACTIVE,
        passwordChangedAt: new Date(),
      });
      await this.rbac.assignGuestToNewUser(user._id.toString());
      await this.events.create({
        userId: user._id,
        type: 'USER_REGISTERED',
        ipAddress: info.ipAddress,
        userAgent: info.userAgent,
        metadata: {},
      });
      return {
        id: user._id.toString(),
        username: user.username,
        displayName: user.displayName,
        status: user.status,
      };
    } catch (error) {
      if (this.users.duplicateUsernameError(error))
        throw new ConflictException('Username is already in use');
      throw error;
    }
  }
  async login(
    dto: LoginDto,
    info: RequestInfo & {
      platform?: 'ios' | 'android' | 'unknown';
      deviceName?: string;
    },
  ) {
    await this.rateLimit.consume(
      `login-ip:${info.ipAddress ?? 'unknown'}`,
      this.config.loginRateLimit,
    );
    const usernameNormalized = normalizeUsername(dto.username);
    await this.rateLimit.consume(
      `login-user:${usernameNormalized}`,
      this.config.loginRateLimit,
    );
    const user = await this.users.findByUsername(usernameNormalized);
    const passwordHash = user?.passwordHash ?? (await this.fakeHash);
    const valid = await argon2.verify(passwordHash, dto.password);
    if (!user || !valid || user.status !== UserStatus.ACTIVE) {
      await this.events.create({
        userId: user?._id,
        type: 'LOGIN_FAILED',
        ipAddress: info.ipAddress,
        userAgent: info.userAgent,
        metadata: { reason: 'invalid_credentials' },
      });
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.connection.transaction(async (session) => {
      const currentUser = await this.users.findById(user._id.toString());
      if (
        !currentUser ||
        currentUser.passwordHash !== user.passwordHash ||
        currentUser.status !== UserStatus.ACTIVE
      ) {
        throw new UnauthorizedException('Invalid credentials');
      }
      const currentPasswordValid = await argon2.verify(
        currentUser.passwordHash,
        dto.password,
      );
      if (!currentPasswordValid)
        throw new UnauthorizedException('Invalid credentials');
      if (argon2.needsRehash(currentUser.passwordHash, this.argonOptions())) {
        const hash = await argon2.hash(dto.password, this.argonOptions());
        const rehashed = await this.users.updatePassword(
          currentUser._id.toString(),
          hash,
          session,
          currentUser.passwordHash,
        );
        if (!rehashed)
          throw new ConflictException('Account changed concurrently');
      }
      const expiresAt = this.absoluteSessionExpiry();
      const [createdSession] = await this.sessions.create(
        [
          {
            userId: user._id,
            clientType: dto.clientType ?? 'mobile',
            platform: dto.platform ?? 'unknown',
            deviceName: dto.deviceName,
            userAgent: info.userAgent,
            ipAddress: info.ipAddress,
            status: SessionStatus.ACTIVE,
            expiresAt,
            lastUsedAt: new Date(),
          },
        ],
        { session },
      );
      const pair = await this.createRotationPair(
        user,
        createdSession,
        randomUUID(),
        session,
      );
      await this.events.create(
        [
          {
            userId: user._id,
            sessionId: createdSession._id,
            type: 'LOGIN_SUCCEEDED',
            ipAddress: info.ipAddress,
            userAgent: info.userAgent,
            metadata: {},
          },
        ],
        { session },
      );
      return this.externalPair(pair);
    });
  }
  async refresh(
    refreshToken: string,
    idempotencyKey: string | undefined,
    info: RequestInfo,
  ) {
    await this.rateLimit.consume(
      `refresh:${info.ipAddress ?? 'unknown'}`,
      this.config.refreshRateLimit,
    );
    const tokenHash = this.hashRefreshToken(refreshToken);
    const result = await this.connection.transaction(async (session) => {
      const current = await this.refreshTokens
        .findOne({ tokenHash })
        .session(session)
        .exec();
      if (!current) throw new UnauthorizedException('Invalid refresh token');
      if (idempotencyKey) {
        const keyHash = createHash('sha256')
          .update(idempotencyKey)
          .digest('hex');
        const saved = await this.idem
          .findOne({ keyHash })
          .session(session)
          .exec();
        if (saved) {
          if (
            !saved.originalTokenId.equals(current._id) ||
            !saved.sessionId.equals(current.sessionId)
          ) {
            throw new UnauthorizedException('Invalid refresh request');
          }
          if (saved.expiresAt > new Date()) {
            return {
              replayDetected: false as const,
              pair: this.decryptResult(saved) as {
                accessToken: string;
                refreshToken: string;
                tokenType: 'Bearer';
                expiresIn: number;
                session: unknown;
              },
            };
          }
        }
      }
      const authSession = await this.sessions
        .findOne({ _id: current.sessionId })
        .session(session)
        .exec();
      if (
        !authSession ||
        authSession.status !== SessionStatus.ACTIVE ||
        authSession.expiresAt <= new Date()
      )
        throw new UnauthorizedException('Session invalid');
      const idleDeadline = authSession.lastUsedAt
        ? authSession.lastUsedAt.getTime() +
          this.config.sessionIdleTtlDays * 24 * 60 * 60 * 1000
        : authSession.createdAt.getTime() +
          this.config.sessionIdleTtlDays * 24 * 60 * 60 * 1000;
      if (idleDeadline <= Date.now())
        throw new UnauthorizedException('Session invalid');
      const user = await this.users.findById(authSession.userId.toString());
      if (!user || user.status !== UserStatus.ACTIVE)
        throw new UnauthorizedException('Account unavailable');
      if (current.revokedAt || current.consumedAt) {
        await this.refreshTokens
          .updateMany(
            { tokenFamilyId: current.tokenFamilyId },
            { $set: { revokedAt: new Date() } },
            { session },
          )
          .exec();
        await this.sessions
          .updateOne(
            { _id: authSession._id },
            {
              $set: {
                status: SessionStatus.REVOKED,
                revokedAt: new Date(),
                revokeReason: 'refresh_token_replay',
              },
            },
            { session },
          )
          .exec();
        await this.events.create(
          [
            {
              userId: user._id,
              sessionId: authSession._id,
              type: 'REFRESH_TOKEN_REPLAY',
              ipAddress: info.ipAddress,
              userAgent: info.userAgent,
              metadata: { tokenFamilyId: current.tokenFamilyId },
            },
          ],
          { session },
        );
        return { replayDetected: true as const };
      }
      if (current.expiresAt <= new Date())
        throw new UnauthorizedException('Refresh token expired');
      const consumed = await this.refreshTokens
        .findOneAndUpdate(
          {
            _id: current._id,
            consumedAt: { $exists: false },
            revokedAt: { $exists: false },
          },
          { $set: { consumedAt: new Date() } },
          { returnDocument: 'after', session },
        )
        .exec();
      if (!consumed) {
        const replay = await this.refreshTokens
          .findOne({ tokenHash })
          .session(session)
          .exec();
        if (replay?.consumedAt || replay?.revokedAt) {
          await this.refreshTokens
            .updateMany(
              { tokenFamilyId: replay.tokenFamilyId },
              { $set: { revokedAt: new Date() } },
              { session },
            )
            .exec();
          await this.sessions
            .updateOne(
              { _id: replay.sessionId },
              {
                $set: {
                  status: SessionStatus.REVOKED,
                  revokedAt: new Date(),
                  revokeReason: 'refresh_token_replay',
                },
              },
              { session },
            )
            .exec();
          await this.events.create(
            [
              {
                userId: replay.userId,
                sessionId: replay.sessionId,
                type: 'REFRESH_TOKEN_REPLAY',
                ipAddress: info.ipAddress,
                userAgent: info.userAgent,
                metadata: { tokenFamilyId: replay.tokenFamilyId },
              },
            ],
            { session },
          );
          return { replayDetected: true as const };
        }
        throw new UnauthorizedException('Refresh token already used');
      }
      const pair = await this.createRotationPair(
        user,
        authSession,
        current.tokenFamilyId,
        session,
      );
      await this.refreshTokens
        .updateOne(
          { _id: consumed._id },
          { $set: { replacedByTokenId: pair.internalNewTokenId } },
          { session },
        )
        .exec();
      await this.sessions
        .updateOne(
          { _id: authSession._id },
          { $set: { lastUsedAt: new Date() } },
          { session },
        )
        .exec();
      await this.events.create(
        [
          {
            userId: user._id,
            sessionId: authSession._id,
            type: 'REFRESH_TOKEN_ROTATED',
            ipAddress: info.ipAddress,
            userAgent: info.userAgent,
            metadata: {},
          },
        ],
        { session },
      );
      const result = await this.externalPair(pair);
      if (idempotencyKey)
        await this.saveIdempotency(
          idempotencyKey,
          current._id,
          authSession._id,
          result,
          session,
        );
      return { replayDetected: false as const, pair: result };
    });
    if (result.replayDetected)
      throw new UnauthorizedException('Refresh token reuse detected');
    return result.pair;
  }
  async verifyAccessToken(token: string): Promise<AccessContext> {
    let payload;
    try {
      const secret = Buffer.from(this.config.jwtSecretBase64, 'base64');
      const verified = await jwtVerify(token, secret, {
        algorithms: ['HS256'],
        issuer: this.config.jwtIssuer,
        audience: this.config.jwtAudience,
      });
      payload = verified.payload;
    } catch {
      throw new UnauthorizedException('Unauthorized');
    }
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      typeof payload.jti !== 'string'
    ) {
      throw new UnauthorizedException('Unauthorized');
    }
    const authSession = await this.sessions.findById(payload.sid).exec();
    if (
      !authSession ||
      authSession.status !== SessionStatus.ACTIVE ||
      authSession.expiresAt <= new Date()
    )
      throw new UnauthorizedException('Unauthorized');
    const idleCutoff = authSession.lastUsedAt
      ? authSession.lastUsedAt.getTime() +
        this.config.sessionIdleTtlDays * 24 * 60 * 60 * 1000
      : authSession.createdAt.getTime() +
        this.config.sessionIdleTtlDays * 24 * 60 * 60 * 1000;
    if (idleCutoff <= Date.now())
      throw new UnauthorizedException('Unauthorized');
    if (authSession.userId.toString() !== payload.sub)
      throw new UnauthorizedException('Unauthorized');
    const user = await this.users.findById(payload.sub);
    if (!user || user.status !== UserStatus.ACTIVE)
      throw new UnauthorizedException('Unauthorized');
    const sinceLastUse = authSession.lastUsedAt
      ? Date.now() - authSession.lastUsedAt.getTime()
      : Number.POSITIVE_INFINITY;
    if (sinceLastUse >= 5 * 60 * 1000) {
      await this.sessions
        .updateOne(
          { _id: authSession._id, status: SessionStatus.ACTIVE },
          { $set: { lastUsedAt: new Date() } },
        )
        .exec();
    }
    return { userId: payload.sub, sessionId: payload.sid };
  }
  async me(userId: string) {
    return this.rbac.getAuthenticatedMe(userId);
  }
  async listSessions(userId: string) {
    const rows = await this.sessions
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .exec();
    return rows.map((row) => this.sessionResult(row));
  }
  async getSession(userId: string, sessionId: string) {
    const row = await this.sessions
      .findOne({ _id: sessionId, userId: new Types.ObjectId(userId) })
      .exec();
    if (!row) throw new NotFoundException('Session not found');
    return this.sessionResult(row);
  }
  async revokeSession(userId: string, sessionId: string) {
    return this.connection.transaction(async (session) => {
      const row = await this.sessions
        .findOne({ _id: sessionId, userId: new Types.ObjectId(userId) })
        .session(session)
        .exec();
      if (!row) throw new NotFoundException('Session not found');
      await this.revokeSessionDocuments(row, 'user_revoked', session);
      await this.events.create(
        [
          {
            userId: row.userId,
            sessionId: row._id,
            type: 'SESSION_REVOKED',
            metadata: {},
          },
        ],
        { session },
      );
      return { revoked: true };
    });
  }
  async logout(userId: string, sessionId: string) {
    return this.connection.transaction(async (session) => {
      const row = await this.sessions
        .findOne({ _id: sessionId, userId: new Types.ObjectId(userId) })
        .session(session)
        .exec();
      if (!row) return { revoked: true };
      await this.revokeSessionDocuments(row, 'logout', session);
      await this.events.create(
        [
          {
            userId: row.userId,
            sessionId: row._id,
            type: 'LOGOUT',
            metadata: {},
          },
        ],
        { session },
      );
      return { revoked: true };
    });
  }
  async logoutOthers(userId: string, currentSessionId: string) {
    return this.connection.transaction(async (session) => {
      const rows = await this.sessions
        .find({
          userId: new Types.ObjectId(userId),
          _id: { $ne: new Types.ObjectId(currentSessionId) },
          status: SessionStatus.ACTIVE,
        })
        .session(session)
        .exec();
      for (const row of rows)
        await this.revokeSessionDocuments(row, 'logout_others', session);
      await this.events.create(
        [
          {
            userId: new Types.ObjectId(userId),
            type: 'LOGOUT_OTHERS',
            metadata: { count: rows.length },
          },
        ],
        { session },
      );
      return { revoked: rows.length };
    });
  }
  async logoutAll(userId: string) {
    return this.connection.transaction(async (session) => {
      const rows = await this.sessions
        .find({
          userId: new Types.ObjectId(userId),
          status: SessionStatus.ACTIVE,
        })
        .session(session)
        .exec();
      for (const row of rows)
        await this.revokeSessionDocuments(row, 'logout_all', session);
      await this.events.create(
        [
          {
            userId: new Types.ObjectId(userId),
            type: 'LOGOUT_ALL',
            metadata: { count: rows.length },
          },
        ],
        { session },
      );
      return { revoked: rows.length };
    });
  }
  async changePassword(
    userId: string,
    sessionId: string,
    dto: ChangePasswordDto,
  ) {
    const user = await this.users.findById(userId);
    if (!user || !(await argon2.verify(user.passwordHash, dto.currentPassword)))
      throw new UnauthorizedException('Invalid credentials');
    const hash = await argon2.hash(dto.newPassword, this.argonOptions());
    return this.connection.transaction(async (session) => {
      const updated = await this.users.updatePassword(
        userId,
        hash,
        session,
        user.passwordHash,
      );
      if (!updated)
        throw new ConflictException('Password changed concurrently');
      const rows = await this.sessions
        .find({ userId: user._id, status: SessionStatus.ACTIVE })
        .session(session)
        .exec();
      for (const row of rows)
        await this.revokeSessionDocuments(row, 'password_changed', session);
      await this.events.create(
        [
          {
            userId: user._id,
            sessionId: new Types.ObjectId(sessionId),
            type: 'PASSWORD_CHANGED',
            metadata: {},
          },
        ],
        { session },
      );
      return { changed: true };
    });
  }
  private async revokeSessionDocuments(
    row: AuthSessionDocument,
    reason: string,
    session: ClientSession,
  ) {
    await this.sessions
      .updateOne(
        { _id: row._id },
        {
          $set: {
            status: SessionStatus.REVOKED,
            revokedAt: new Date(),
            revokeReason: reason,
          },
        },
        { session },
      )
      .exec();
    await this.refreshTokens
      .updateMany(
        { sessionId: row._id },
        { $set: { revokedAt: new Date() } },
        { session },
      )
      .exec();
  }
  private argonOptions() {
    return {
      type: argon2.argon2id as 2,
      memoryCost: this.config.argon2MemoryKiB,
      timeCost: this.config.argon2TimeCost,
      parallelism: this.config.argon2Parallelism,
      hashLength: 32,
    };
  }
  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token, 'utf8').digest('hex');
  }
  private absoluteSessionExpiry(): Date {
    return new Date(
      Date.now() + this.config.sessionAbsoluteTtlDays * 24 * 60 * 60 * 1000,
    );
  }
  private idleOrAbsoluteExpiryForNewSession(): Date {
    const idle = this.idleExpiry();
    const absolute = this.absoluteSessionExpiry();
    return idle < absolute ? idle : absolute;
  }
  private idleExpiry(): Date {
    return new Date(
      Date.now() + this.config.sessionIdleTtlDays * 24 * 60 * 60 * 1000,
    );
  }
  private idleOrAbsoluteExpiry(session: AuthSessionDocument): Date {
    const idle = this.idleExpiry();
    return idle < session.expiresAt ? idle : session.expiresAt;
  }
  private async createRotationPair(
    user: UserDocument,
    authSession: AuthSessionDocument,
    tokenFamilyId: string,
    session: ClientSession,
  ) {
    const refreshToken = randomBytes(32).toString('base64url');
    const tokenHash = this.hashRefreshToken(refreshToken);
    const refreshExpiresAt = new Date(
      Date.now() + this.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );
    const [created] = await this.refreshTokens.create(
      [
        {
          tokenHash,
          sessionId: authSession._id,
          userId: user._id,
          tokenFamilyId,
          expiresAt: refreshExpiresAt,
        },
      ],
      { session },
    );
    const accessToken = await new SignJWT({
      sid: authSession._id.toString(),
      jti: randomUUID(),
    })
      .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
      .setSubject(user._id.toString())
      .setIssuer(this.config.jwtIssuer)
      .setAudience(this.config.jwtAudience)
      .setIssuedAt()
      .setExpirationTime(
        Math.floor(Date.now() / 1000) + this.config.accessTokenTtlSeconds,
      )
      .sign(Buffer.from(this.config.jwtSecretBase64, 'base64'));
    return {
      refreshToken,
      accessToken,
      session: this.sessionResult(authSession),
      expiresIn: this.config.accessTokenTtlSeconds,
      tokenType: 'Bearer',
      internalNewTokenHash: tokenHash,
      internalNewTokenId: created._id,
    };
  }
  private async externalPair(
    pair: Awaited<ReturnType<AuthService['createRotationPair']>>,
  ) {
    return {
      accessToken: pair.accessToken,
      refreshToken: pair.refreshToken,
      tokenType: pair.tokenType,
      expiresIn: pair.expiresIn,
      session: pair.session,
    };
  }
  private sessionResult(row: AuthSessionDocument) {
    return {
      id: row._id.toString(),
      clientType: row.clientType,
      platform: row.platform,
      deviceName: row.deviceName,
      createdAt: row.createdAt,
      lastUsedAt: row.lastUsedAt,
      expiresAt: row.expiresAt,
      status: row.status,
    };
  }
  private encryptionKey(): Buffer {
    return Buffer.from(this.config.idempotencyEncryptionKeyBase64, 'base64');
  }
  private encryptResult(value: unknown): {
    ciphertext: string;
    iv: string;
    authTag: string;
  } {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv);
    const plaintext = Buffer.from(JSON.stringify(value), 'utf8');
    const ciphertext = Buffer.concat([
      cipher.update(plaintext),
      cipher.final(),
    ]);
    return {
      ciphertext: ciphertext.toString('base64'),
      iv: iv.toString('base64'),
      authTag: cipher.getAuthTag().toString('base64'),
    };
  }
  private decryptResult(row: RefreshIdempotencyDocument): unknown {
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey(),
      Buffer.from(row.iv, 'base64'),
    );
    decipher.setAuthTag(Buffer.from(row.authTag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(row.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(plaintext.toString('utf8'));
  }
  private async saveIdempotency(
    idempotencyKey: string,
    originalTokenId: Types.ObjectId,
    sessionId: Types.ObjectId,
    result: unknown,
    session: ClientSession,
  ) {
    const encrypted = this.encryptResult(result);
    await this.idem.create(
      [
        {
          keyHash: createHash('sha256').update(idempotencyKey).digest('hex'),
          originalTokenId,
          sessionId,
          ...encrypted,
          expiresAt: new Date(
            Date.now() + this.config.idempotencyWindowSeconds * 1000,
          ),
        },
      ],
      { session },
    );
  }
}
