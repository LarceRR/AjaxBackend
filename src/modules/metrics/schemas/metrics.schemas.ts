import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

@Schema({ collection: 'metrics', timestamps: true, versionKey: false })
export class MetricRecord {
  @Prop({ required: true, trim: true, maxlength: 80 }) id!: string;
  @Prop({ type: Types.ObjectId, required: true }) ownerUserId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 120 }) name!: string;
  @Prop({ required: true, enum: ['counter', 'event', 'measurement'] }) mode!: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) categoryId!: string;
  @Prop({ required: true, trim: true, maxlength: 24 }) unit!: string;
  @Prop({ required: true, min: 0, max: 6 }) precision!: number;
  @Prop({ required: true, trim: true, maxlength: 64 }) icon!: string;
  @Prop({ required: true, trim: true, maxlength: 32 }) color!: string;
  @Prop({ required: true, enum: ['sum', 'latest', 'average', 'min', 'max'] }) aggregation!: string;
  @Prop({ type: Date, default: null }) archivedAt!: Date | null;
  @Prop({ required: true, min: 1, default: 1 }) revision!: number;
  @Prop({ required: true, min: 1, default: 1 }) changeSequence!: number;
  @Prop({ type: Date, default: null }) deletedAt!: Date | null;
  createdAt!: Date;
  updatedAt!: Date;
}
export const MetricRecordSchema = SchemaFactory.createForClass(MetricRecord);

@Schema({ collection: 'metric_periods', timestamps: true, versionKey: false })
export class MetricPeriodRecord {
  @Prop({ required: true, trim: true, maxlength: 80 }) id!: string;
  @Prop({ type: Types.ObjectId, required: true }) ownerUserId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 80 }) metricId!: string;
  @Prop({ required: true, trim: true, maxlength: 100 }) title!: string;
  @Prop({ required: true, enum: ['initial', 'relocation', 'meter_replacement', 'reset', 'other'] }) reason!: string;
  @Prop({ required: true, enum: ['active', 'closed'] }) status!: string;
  @Prop({ required: true, type: Date }) startedAt!: Date;
  @Prop({ type: Date, default: null }) endedAt!: Date | null;
  @Prop({ trim: true, maxlength: 180, default: null }) locationLabel!: string | null;
  @Prop({ trim: true, maxlength: 80, default: null }) meterSerialNumber!: string | null;
  @Prop({ trim: true, maxlength: 80, default: null }) transitionGroupId!: string | null;
  @Prop({ trim: true, maxlength: 1000, default: null }) note!: string | null;
  @Prop({ required: true, min: 1, default: 1 }) revision!: number;
  @Prop({ required: true, min: 1, default: 1 }) changeSequence!: number;
  @Prop({ type: Date, default: null }) deletedAt!: Date | null;
  createdAt!: Date;
  updatedAt!: Date;
}
export const MetricPeriodRecordSchema = SchemaFactory.createForClass(MetricPeriodRecord);

@Schema({ collection: 'metric_entries', timestamps: true, versionKey: false })
export class MetricEntryRecord {
  @Prop({ required: true, trim: true, maxlength: 80 }) id!: string;
  @Prop({ type: Types.ObjectId, required: true }) ownerUserId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 80 }) metricId!: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) periodId!: string;
  @Prop({ required: true, type: Number, min: Number.MIN_SAFE_INTEGER, max: Number.MAX_SAFE_INTEGER }) valueScaled!: number;
  @Prop({ required: true, type: Date }) occurredAt!: Date;
  @Prop({ trim: true, maxlength: 1000, default: null }) note!: string | null;
  @Prop({ trim: true, maxlength: 80, default: null }) categoryId!: string | null;
  @Prop({ enum: ['expense', 'income', null], default: null }) direction!: string | null;
  @Prop({ required: true, enum: ['opening', 'regular', 'closing'] }) kind!: string;
  @Prop({ required: true, min: 1, default: 1 }) revision!: number;
  @Prop({ required: true, min: 1, default: 1 }) changeSequence!: number;
  @Prop({ type: Date, default: null }) deletedAt!: Date | null;
  createdAt!: Date;
  updatedAt!: Date;
}
export const MetricEntryRecordSchema = SchemaFactory.createForClass(MetricEntryRecord);

@Schema({ collection: 'metrics_sync_cursors', timestamps: true, versionKey: false })
export class MetricsSyncCursor {
  @Prop({ type: Types.ObjectId, required: true }) ownerUserId!: Types.ObjectId;
  @Prop({ required: true, min: 0, default: 0 }) sequence!: number;
  createdAt!: Date;
  updatedAt!: Date;
}
export const MetricsSyncCursorSchema = SchemaFactory.createForClass(MetricsSyncCursor);

@Schema({ collection: 'metrics_sync_operations', timestamps: true, versionKey: false })
export class MetricsSyncOperation {
  @Prop({ type: Types.ObjectId, required: true }) ownerUserId!: Types.ObjectId;
  @Prop({ required: true, trim: true, maxlength: 80 }) operationId!: string;
  @Prop({ required: true, enum: ['metric', 'period', 'entry'] }) entityType!: string;
  @Prop({ required: true, trim: true, maxlength: 80 }) entityId!: string;
  @Prop({ required: true, enum: ['upsert', 'delete'] }) action!: string;
  @Prop({ required: true, min: 0 }) baseRevision!: number;
  @Prop({ required: true, match: /^[a-f0-9]{64}$/ }) requestHash!: string;
  @Prop({ required: true, type: Object }) outcome!: Record<string, unknown>;
  @Prop({ required: true, type: Date }) expiresAt!: Date;
  createdAt!: Date;
  updatedAt!: Date;
}
export const MetricsSyncOperationSchema = SchemaFactory.createForClass(MetricsSyncOperation);
