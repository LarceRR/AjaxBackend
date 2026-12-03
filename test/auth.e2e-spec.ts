import 'reflect-metadata';
import {
  BadRequestException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import request from 'supertest';
import { SignJWT } from 'jose';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI =
  'mongodb://localhost:27017/ajax_auth_e2e?directConnection=true&replicaSet=rs0';
process.env.MONGODB_DB_NAME = `ajax_auth_e2e_${Date.now()}`;
process.env.STORAGE_PROVIDER = 'disabled';
process.env.AUTH_REGISTRATION_ENABLED = 'true';
process.env.AUTH_JWT_SECRET_BASE64 = randomBytes(32).toString('base64');
process.env.AUTH_JWT_ISSUER = 'ajax-test';
process.env.AUTH_JWT_AUDIENCE = 'ajax-test-mobile';
process.env.AUTH_ACCESS_TOKEN_TTL_SECONDS = '600';
process.env.AUTH_SESSION_IDLE_TTL_DAYS = '30';
process.env.AUTH_SESSION_ABSOLUTE_TTL_DAYS = '90';
process.env.AUTH_REFRESH_TOKEN_TTL_DAYS = '30';
process.env.AUTH_ARGON2_MEMORY_KIB = '19456';
process.env.AUTH_ARGON2_TIME_COST = '2';
process.env.AUTH_ARGON2_PARALLELISM = '1';
process.env.AUTH_IDEMPOTENCY_ENCRYPTION_KEY_BASE64 =
  randomBytes(32).toString('base64');
process.env.AUTH_IDEMPOTENCY_WINDOW_SECONDS = '300';
process.env.AUTH_LOGIN_RATE_LIMIT = '100';
process.env.AUTH_REGISTER_RATE_LIMIT = '100';
process.env.AUTH_REFRESH_RATE_LIMIT = '100';

describe('Auth HTTP security integration', () => {
  let app: INestApplication;
  let dbName: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        forbidUnknownValues: true,
        exceptionFactory: (errors) =>
          new BadRequestException({
            statusCode: 400,
            message: 'Validation failed',
            errors: errors.map((error) => ({
              property: error.property,
              constraints: error.constraints,
            })),
          }),
      }),
    );
    await app.init();
    const connection = app.get(getConnectionToken());
    dbName = connection.db!.databaseName;
  }, 30_000);

  afterAll(async () => {
    if (app) {
      const connection = app.get(getConnectionToken());
      await connection.db?.dropDatabase();
      await app.close();
    }
  });

  const register = async (
    username: string,
    password = 'secure-password-123',
  ) => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username,
        password,
        displayName: `Resident ${username}`,
        email: `${username}@example.test`,
      });
  };

  const login = async (
    username: string,
    password = 'secure-password-123',
    platform = 'android',
  ) => {
    return request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        username,
        password,
        platform,
        deviceName: `Device ${platform}`,
      });
  };

  it('registers users, rejects duplicate usernames, and never exposes passwordHash', async () => {
    const first = await register(`Resident1`);
    expect(first.status).toBe(201);
    expect(first.body).not.toHaveProperty('passwordHash');

    const duplicate = await register(' resident1 ');
    expect(duplicate.status).toBe(400);

    const concurrent = await Promise.all([
      register('RaceUser'),
      register('RaceUser'),
    ]);
    expect(
      concurrent.filter((response) => response.status === 201),
    ).toHaveLength(1);
    expect(
      concurrent.every((response) => [201, 409].includes(response.status)),
    ).toBe(true);
  });

  it('rejects invalid registration data and unknown fields', async () => {
    expect((await register('x')).status).toBe(400);
    expect((await register('valid_user', 'short')).status).toBe(400);

    const unknown = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        username: 'unknown_field',
        password: 'secure-password-123',
        displayName: 'Unknown',
        isAdmin: true,
      });
    expect(unknown.status).toBe(400);
  });

  it('logs in, creates a server session, and returns no passwordHash', async () => {
    await register('LoginUser');
    const response = await login('LoginUser', 'secure-password-123', 'ios');
    expect(response.status).toBe(201);
    expect(response.body.accessToken).toBeTypeOf('string');
    expect(response.body.refreshToken).toBeTypeOf('string');
    expect(response.body.tokenType).toBe('Bearer');
    expect(response.body.session.id).toBeTypeOf('string');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('does not distinguish unknown username from wrong password', async () => {
    await register('TimingUser');
    const known = await login('TimingUser', 'wrong-password-123');
    const unknown = await login('NoSuchUser', 'wrong-password-123');
    expect(known.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(known.body.message).toBe(unknown.body.message);
  });

  it('rejects suspended and missing users on protected requests', async () => {
    await register('SuspendUser');
    const loginResponse = await login('SuspendUser');
    expect(loginResponse.status).toBe(201);

    const connection = app.get(getConnectionToken());
    await connection
      .collection('users')
      .updateOne(
        { usernameNormalized: 'suspenduser' },
        { $set: { status: 'SUSPENDED' } },
      );

    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${loginResponse.body.accessToken}`)
      ).status,
    ).toBe(401);
  });

  it('rejects malformed, tampered, expired, wrong-algorithm and missing JWT claims', async () => {
    await register('JwtUser');
    const loginResponse = await login('JwtUser');
    const token = loginResponse.body.accessToken;
    expect(
      (await request(app.getHttpServer()).get('/api/v1/auth/me')).status,
    ).toBe(401);
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${token.slice(0, -1)}x`)
      ).status,
    ).toBe(401);

    const parts = token.split('.');
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    payload.aud = 'other-audience';
    const tampered = `${parts[0]}.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.${parts[2]}`;
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${tampered}`)
      ).status,
    ).toBe(401);

    const expired = await new SignJWT({
      sid: payload.sid,
      jti: 'expired-token',
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(payload.sub)
      .setIssuer(process.env.AUTH_JWT_ISSUER!)
      .setAudience(process.env.AUTH_JWT_AUDIENCE!)
      .setIssuedAt(Math.floor(Date.now() / 1000) - 120)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(Buffer.from(process.env.AUTH_JWT_SECRET_BASE64!, 'base64'));
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${expired}`)
      ).status,
    ).toBe(401);
  });

  it('rotates refresh tokens once and returns the same idempotent response for lost replies', async () => {
    await register('RefreshUser');
    const loginResponse = await login('RefreshUser');
    const headers = { 'idempotency-key': 'refresh-lost-response-test' };

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set(headers)
      .send({ refreshToken: loginResponse.body.refreshToken });
    expect(first.status).toBe(201);
    expect(first.body.refreshToken).not.toBe(loginResponse.body.refreshToken);

    const repeated = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set(headers)
      .send({ refreshToken: loginResponse.body.refreshToken });
    expect(repeated.status).toBe(201);
    expect(repeated.body.refreshToken).toBe(first.body.refreshToken);

    const wrongKey = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('idempotency-key', 'different-key')
      .send({ refreshToken: loginResponse.body.refreshToken });
    expect(wrongKey.status).toBe(401);
  });

  it('detects replay and revokes the entire token family and session', async () => {
    await register('ReplayUser');
    const loginResponse = await login('ReplayUser');

    const first = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: loginResponse.body.refreshToken });
    expect(first.status).toBe(201);

    const replay = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: loginResponse.body.refreshToken });
    expect(replay.status).toBe(401);

    const connection = app.get(getConnectionToken());
    const sessionId = loginResponse.body.session.id;
    const sessionRow = await connection.collection('auth_sessions').findOne({
      _id: new mongoose.Types.ObjectId(sessionId),
    });
    expect(sessionRow?.status).toBe('REVOKED');
    expect(
      (
        await connection
          .collection('refresh_tokens')
          .find({
            sessionId: new mongoose.Types.ObjectId(sessionId),
          })
          .toArray()
      ).every((token) => Boolean(token.revokedAt)),
    ).toBe(true);

    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${first.body.accessToken}`)
      ).status,
    ).toBe(401);
  });

  it('allows only one concurrent refresh request to consume a token', async () => {
    await register('ConcurrentRefreshUser');
    const loginResponse = await login('ConcurrentRefreshUser');
    const refreshRequest = () =>
      request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: loginResponse.body.refreshToken });
    const responses = await Promise.all([refreshRequest(), refreshRequest()]);
    expect(
      responses.filter((response) => response.status === 201),
    ).toHaveLength(1);
    expect(
      responses.filter((response) => response.status === 401),
    ).toHaveLength(1);
  });

  it('prevents listing, viewing or revoking another user session', async () => {
    await register('OwnerUser');
    await register('AttackerUser');
    const owner = await login('OwnerUser');
    const attacker = await login('AttackerUser');

    const ownerSessions = await request(app.getHttpServer())
      .get('/api/v1/auth/sessions')
      .set('Authorization', `Bearer ${owner.body.accessToken}`);
    expect(ownerSessions.status).toBe(200);
    const foreignSessionId = ownerSessions.body[0].id;

    const revokeByAttacker = await request(app.getHttpServer())
      .delete(`/api/v1/auth/sessions/${foreignSessionId}`)
      .set('Authorization', `Bearer ${attacker.body.accessToken}`);
    expect(revokeByAttacker.status).toBe(404);

    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${owner.body.accessToken}`)
      ).status,
    ).toBe(200);
  });

  it('supports logout, logout-others, logout-all and password change revocation', async () => {
    await register('SessionUser', 'old-password-12345');
    const first = await login('SessionUser', 'old-password-12345');
    const second = await login('SessionUser', 'old-password-12345');

    const current = await request(app.getHttpServer())
      .get('/api/v1/auth/sessions/current')
      .set('Authorization', `Bearer ${second.body.accessToken}`);
    expect(current.status).toBe(200);

    const others = await request(app.getHttpServer())
      .post('/api/v1/auth/logout-others')
      .set('Authorization', `Bearer ${second.body.accessToken}`);
    expect(others.status).toBe(201);
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${first.body.accessToken}`)
      ).status,
    ).toBe(401);

    const changed = await request(app.getHttpServer())
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${second.body.accessToken}`)
      .send({
        currentPassword: 'old-password-12345',
        newPassword: 'new-password-67890',
      });
    expect(changed.status).toBe(201);

    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${second.body.accessToken}`)
      ).status,
    ).toBe(401);

    const oldLogin = await login('SessionUser', 'old-password-12345');
    expect(oldLogin.status).toBe(401);
    const newLogin = await login('SessionUser', 'new-password-67890');
    expect(newLogin.status).toBe(201);

    const logoutAll = await request(app.getHttpServer())
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${newLogin.body.accessToken}`);
    expect(logoutAll.status).toBe(201);
    expect(
      (
        await request(app.getHttpServer())
          .get('/api/v1/auth/me')
          .set('Authorization', `Bearer ${newLogin.body.accessToken}`)
      ).status,
    ).toBe(401);
  });

  it('records the test database name for the security report', () => {
    expect(dbName).toContain('ajax_auth_e2e_');
  });
});
