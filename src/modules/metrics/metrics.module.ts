import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from '../auth/auth.module.js';
import { RbacModule } from '../rbac/rbac.module.js';
import {
  MetricEntryRecord,
  MetricEntryRecordSchema,
  MetricPeriodRecord,
  MetricPeriodRecordSchema,
  MetricRecord,
  MetricRecordSchema,
  MetricsSyncCursor,
  MetricsSyncCursorSchema,
  MetricsSyncOperation,
  MetricsSyncOperationSchema,
} from './schemas/metrics.schemas.js';
import { MetricsController } from './metrics.controller.js';
import { MetricsRepository } from './metrics.repository.js';
import { MetricsSyncService } from './metrics-sync.service.js';

@Module({
  imports: [
    AuthModule,
    RbacModule,
    MongooseModule.forFeature([
      { name: MetricRecord.name, schema: MetricRecordSchema },
      { name: MetricPeriodRecord.name, schema: MetricPeriodRecordSchema },
      { name: MetricEntryRecord.name, schema: MetricEntryRecordSchema },
      { name: MetricsSyncCursor.name, schema: MetricsSyncCursorSchema },
      { name: MetricsSyncOperation.name, schema: MetricsSyncOperationSchema },
    ]),
  ],
  controllers: [MetricsController],
  providers: [MetricsRepository, MetricsSyncService],
})
export class MetricsModule {}
