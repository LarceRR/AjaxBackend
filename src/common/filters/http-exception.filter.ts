import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    if (!isHttpException) {
      this.logger.error('Unhandled request error', {
        requestId: request.headers['x-request-id'],
        method: request.method,
        path: request.url,
        errorName:
          exception instanceof Error ? exception.name : typeof exception,
        errorMessage:
          exception instanceof Error
            ? exception.message
            : 'A non-Error value was thrown',
        stack: exception instanceof Error ? exception.stack : undefined,
      });
    }

    const body = isHttpException
      ? exception.getResponse()
      : { statusCode: status, message: 'Internal server error' };

    if (typeof body === 'string') {
      response.status(status).json({ statusCode: status, message: body });
      return;
    }

    response.status(status).json(body);
  }
}
