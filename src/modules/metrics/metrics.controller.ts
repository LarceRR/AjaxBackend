import {
  Body,
  Controller,
  DefaultValuePipe,
  Get,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Authenticated, CurrentAuth } from '../auth/auth.decorator.js';
import type { AuthContext } from '../auth/auth.decorator.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { PermissionsGuard } from '../rbac/permissions.guard.js';
import { PushMetricsSyncDto } from './dto/metrics-sync.dto.js';
import { MetricsSyncService } from './metrics-sync.service.js';

@Controller('metrics/sync')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Authenticated()
@ApiTags('Metrics synchronization')
@ApiBearerAuth('access-token')
export class MetricsController {
  constructor(private readonly sync: MetricsSyncService) {}

  @Post('push')
  @ApiOperation({
    summary: 'Push offline metric changes',
    description: 'Applies up to 100 ordered, revision-checked, idempotent local operations. Individual conflicts are returned without overwriting server data.',
  })
  @ApiOkResponse({ description: 'Per-operation acknowledgements, conflicts, and validation rejections.' })
  @ApiBadRequestResponse({ description: 'The request shape is invalid.' })
  @ApiUnauthorizedResponse({ description: 'A valid access token is required.' })
  push(@CurrentAuth() auth: AuthContext, @Body() dto: PushMetricsSyncDto) {
    return this.sync.push(auth.userId, dto.operations);
  }

  @Get('pull')
  @ApiOperation({
    summary: 'Pull remote metric changes',
    description: 'Returns ordered metric, period, and entry snapshots after the supplied per-account sequence cursor. Tombstones are included so other devices can apply deletions.',
  })
  @ApiOkResponse({ description: 'Ordered changes, the next cursor, and whether another page exists.' })
  @ApiBadRequestResponse({ description: 'The cursor or page limit is invalid.' })
  @ApiUnauthorizedResponse({ description: 'A valid access token is required.' })
  pull(
    @CurrentAuth() auth: AuthContext,
    @Query('cursor', new DefaultValuePipe(0), ParseIntPipe) cursor: number,
    @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit: number,
  ) {
    return this.sync.pull(auth.userId, cursor, limit);
  }
}
