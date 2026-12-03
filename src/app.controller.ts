import { Controller, Get } from '@nestjs/common';
import {
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AppService } from './app.service.js';
import { ApiErrorResponse } from './modules/auth/auth.responses.js';
import { Public } from './modules/rbac/rbac.decorator.js';

@Controller()
@ApiTags('Service')
@ApiInternalServerErrorResponse({
  description: 'Unexpected server error.',
  type: ApiErrorResponse,
})
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  @Public()
  @ApiOperation({
    summary: 'Get the service greeting',
    description:
      'Returns a plain-text greeting. This endpoint has no authentication or application-level rate limit.',
  })
  @ApiOkResponse({
    description: 'Greeting returned successfully.',
    schema: { type: 'string', example: 'Hello World!' },
  })
  getHello(): string {
    return this.appService.getHello();
  }
}
