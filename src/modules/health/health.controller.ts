import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  MongooseHealthIndicator,
  HealthCheckResult,
} from '@nestjs/terminus';
import {
  ApiOkResponse,
  ApiInternalServerErrorResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiErrorResponse } from '../auth/auth.responses.js';
import { Public } from '../rbac/rbac.decorator.js';

@Controller('health')
@ApiTags('Health')
@ApiInternalServerErrorResponse({
  description: 'Unexpected server error.',
  type: ApiErrorResponse,
})
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: MongooseHealthIndicator,
  ) {}

  @Get('live')
  @Public()
  @HealthCheck()
  @ApiOperation({
    summary: 'Check whether the process is alive',
    description:
      'Reports application process liveness only; it does not check database availability.',
  })
  @ApiOkResponse({
    description: 'The application process is up.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['ok', 'error'], example: 'ok' },
        info: {
          type: 'object',
          properties: { app: { type: 'object', example: { status: 'up' } } },
        },
        error: { type: 'object', example: {} },
        details: {
          type: 'object',
          properties: { app: { type: 'object', example: { status: 'up' } } },
        },
      },
    },
  })
  live(): Promise<HealthCheckResult> {
    return this.health.check([() => ({ app: { status: 'up' } })]);
  }

  @Get('ready')
  @Public()
  @HealthCheck()
  @ApiOperation({
    summary: 'Check whether the service is ready',
    description: 'Pings MongoDB. A failed database check returns HTTP 503.',
  })
  @ApiOkResponse({
    description: 'The application and MongoDB are ready.',
    schema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['ok', 'error'], example: 'ok' },
        info: {
          type: 'object',
          properties: {
            mongodb: { type: 'object', example: { status: 'up' } },
          },
        },
        error: { type: 'object', example: {} },
        details: {
          type: 'object',
          properties: {
            mongodb: { type: 'object', example: { status: 'up' } },
          },
        },
      },
    },
  })
  @ApiServiceUnavailableResponse({
    description: 'MongoDB is unavailable or the health check failed.',
  })
  ready(): Promise<HealthCheckResult> {
    return this.health.check([() => this.database.pingCheck('mongodb')]);
  }
}
