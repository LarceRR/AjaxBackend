import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function configureSwagger(
  app: INestApplication,
  apiPrefix: string,
): void {
  const config = new DocumentBuilder()
    .setTitle('Ajax Backend API')
    .setDescription(
      [
        `HTTP API. The default API prefix is /${apiPrefix}; it is configurable with API_PREFIX.`,
        'Swagger UI is available at /docs and the OpenAPI JSON document at /docs-json.',
        'Request DTOs reject unknown properties. Password fields and refresh tokens are sent in request bodies; access tokens use HTTP Bearer authentication.',
        'Rate limits are documented per operation. Unless an operation says otherwise, no endpoint-specific application rate limit is configured. Rate limits use fixed 60-second windows and are configurable through the AUTH_*_RATE_LIMIT environment variables.',
        'Default token and session lifetimes: access token 600 seconds, refresh token 30 days, session idle timeout 30 days, and absolute session lifetime 90 days. Each is configurable through its corresponding AUTH_* environment variable.',
        'Session listing is not paginated. Optional request properties and headers have no application-enforced maximum unless a maximum is explicitly documented.',
      ].join('\n\n'),
    )
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description:
          'Access token returned by login or refresh. Do not use a refresh token here.',
      },
      'access-token',
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    jsonDocumentUrl: 'docs-json',
  });
}
