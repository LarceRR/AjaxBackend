import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, Logger, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import type { ApplicationConfig } from './config/configuration.types.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { RequestContextInterceptor } from './common/interceptors/request-context.interceptor.js';
import { configureSwagger } from './swagger.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const application = config.getOrThrow<ApplicationConfig>('application');

  app.setGlobalPrefix(application.apiPrefix);
  configureSwagger(app, application.apiPrefix);
  app.enableShutdownHooks();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new RequestContextInterceptor());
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

  app.enableCors({
    origin:
      application.nodeEnv === 'production' &&
      application.corsOrigins.length === 0
        ? false
        : application.corsOrigins,
    credentials: false,
  });

  await app.listen(application.port);
  Logger.log(
    `Swagger UI: http://localhost:${application.port}/docs`,
    'Bootstrap',
  );
}
await bootstrap();
