import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import {
  BadRequestException,
  Controller,
  Get,
  INestApplication,
  Post,
  ValidationPipe,
  Body,
  Module,
} from '@nestjs/common';
import { IsString } from 'class-validator';

class TestDto {
  @IsString()
  name!: string;
}

@Controller()
class TestController {
  @Get()
  root(): string {
    return 'Hello World!';
  }

  @Post()
  create(@Body() body: TestDto): TestDto {
    return body;
  }
}

@Module({ controllers: [TestController] })
class TestModule {}

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [TestModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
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
            errors,
          }),
      }),
    );
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/')
      .expect(200)
      .expect('Hello World!');
  });

  it('rejects unknown DTO fields', async () => {
    await request(app.getHttpServer())
      .post('/api/v1')
      .send({ name: 'test', unknown: true })
      .expect(400);
  });

  afterEach(async () => {
    await app.close();
  });
});
