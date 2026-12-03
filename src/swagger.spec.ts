import { INestApplication } from '@nestjs/common';
import { HealthCheckService, MongooseHealthIndicator } from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { JwtAuthGuard } from './modules/auth/auth.guard.js';
import { AuthService } from './modules/auth/auth.service.js';
import { HealthController } from './modules/health/health.controller.js';
import { configureSwagger } from './swagger.js';
import { PermissionsGuard } from './modules/rbac/permissions.guard.js';
import { RbacService } from './modules/rbac/rbac.service.js';

describe('Swagger API documentation', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AppController, AuthController, HealthController],
      providers: [
        { provide: AppService, useValue: { getHello: vi.fn() } },
        { provide: AuthService, useValue: {} },
        { provide: JwtAuthGuard, useValue: { canActivate: vi.fn(() => true) } },
        { provide: PermissionsGuard, useValue: { canActivate: vi.fn(() => true) } },
        { provide: RbacService, useValue: { resolveUserPermissionCodes: vi.fn(() => []) } },
        { provide: HealthCheckService, useValue: { check: vi.fn() } },
        { provide: MongooseHealthIndicator, useValue: { pingCheck: vi.fn() } },
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    configureSwagger(app, 'api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves OpenAPI documentation for every controller route', async () => {
    const response = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    const { paths, components } = response.body;

    expect(Object.keys(paths)).toEqual(
      expect.arrayContaining([
        '/api/v1',
        '/api/v1/health/live',
        '/api/v1/health/ready',
        '/api/v1/auth/register',
        '/api/v1/auth/login',
        '/api/v1/auth/refresh',
        '/api/v1/auth/logout',
        '/api/v1/auth/logout-all',
        '/api/v1/auth/logout-others',
        '/api/v1/auth/me',
        '/api/v1/auth/sessions',
        '/api/v1/auth/sessions/current',
        '/api/v1/auth/sessions/{sessionId}',
        '/api/v1/auth/password/change',
      ]),
    );
    expect(components.securitySchemes['access-token']).toMatchObject({
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
    });
  });

  it('documents input constraints, public access, and configured login limits', async () => {
    const { paths, components } = (
      await request(app.getHttpServer()).get('/docs-json').expect(200)
    ).body;
    const register = paths['/api/v1/auth/register'].post;
    const login = paths['/api/v1/auth/login'].post;

    expect(register.security).toEqual([]);
    expect(register.requestBody.content['application/json'].schema.$ref).toBe(
      '#/components/schemas/RegisterDto',
    );
    expect(components.schemas.RegisterDto.properties.password).toMatchObject({
      minLength: 5,
      maxLength: 128,
      writeOnly: true,
    });
    expect(components.schemas.LoginDto.properties.password.minLength).toBe(5);
    expect(components.schemas.ChangePasswordDto.properties.currentPassword.minLength).toBe(5);
    expect(components.schemas.ChangePasswordDto.properties.newPassword.minLength).toBe(5);
    expect(login.description).toContain('AUTH_LOGIN_RATE_LIMIT');
    expect(login.description).toContain('60 seconds');
    expect(paths['/api/v1/auth/me'].get.security).toEqual([
      { 'access-token': [] },
    ]);
  });
});
