import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { ClientSession, Connection, Model } from 'mongoose';
import {
  MetricEntryRecord,
  MetricPeriodRecord,
  MetricRecord,
  MetricsSyncCursor,
  MetricsSyncOperation,
} from './schemas/metrics.schemas.js';

export interface SyncRecord {
  [key: string]: unknown;
  id: string;
  ownerUserId: Types.ObjectId;
  revision: number;
  changeSequence: number;
  deletedAt: Date | null;
  mode?: string;
  archivedAt?: Date | null;
  metricId?: string;
  status?: string;
  valueScaled?: number;
  occurredAt?: Date;
  createdAt?: Date;
  toObject(): Record<string, unknown>;
}

export type SyncEntityType = 'metric' | 'period' | 'entry';

@Injectable()
export class MetricsRepository {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(MetricRecord.name) private readonly metrics: Model<SyncRecord>,
    @InjectModel(MetricPeriodRecord.name) private readonly periods: Model<SyncRecord>,
    @InjectModel(MetricEntryRecord.name) private readonly entries: Model<SyncRecord>,
    @InjectModel(MetricsSyncCursor.name) private readonly cursors: Model<MetricsSyncCursor>,
    @InjectModel(MetricsSyncOperation.name) private readonly operations: Model<MetricsSyncOperation>,
  ) {}

  get sessionConnection(): Connection {
    return this.connection;
  }

  private model(type: SyncEntityType): Model<SyncRecord> {
    if (type === 'metric') return this.metrics;
    if (type === 'period') return this.periods;
    return this.entries;
  }

  findEntity(
    type: SyncEntityType,
    ownerUserId: Types.ObjectId,
    id: string,
    session?: ClientSession,
  ): Promise<SyncRecord | null> {
    const query = this.model(type).findOne({ ownerUserId, id });
    if (session) query.session(session);
    return query.exec();
  }

  findMetric(ownerUserId: Types.ObjectId, id: string, session: ClientSession) {
    return this.metrics.findOne({ ownerUserId, id, deletedAt: null, archivedAt: null }).session(session).exec();
  }

  findPeriod(ownerUserId: Types.ObjectId, id: string, session: ClientSession) {
    return this.periods.findOne({ ownerUserId, id, deletedAt: null }).session(session).exec();
  }

  findActivePeriod(
    ownerUserId: Types.ObjectId,
    metricId: string,
    exceptId: string,
    session: ClientSession,
  ) {
    return this.periods.findOne({
      ownerUserId,
      metricId,
      status: 'active',
      deletedAt: null,
      id: { $ne: exceptId },
    }).session(session).exec();
  }

  findCounterEntries(
    ownerUserId: Types.ObjectId,
    metricId: string,
    periodId: string,
    exceptId: string,
    session: ClientSession,
  ) {
    return this.entries.find({
      ownerUserId,
      metricId,
      periodId,
      id: { $ne: exceptId },
      deletedAt: null,
      kind: { $ne: 'closing' },
    }).sort({ occurredAt: 1, createdAt: 1 }).session(session).lean().exec();
  }

  findKindEntry(
    ownerUserId: Types.ObjectId,
    periodId: string,
    kind: string,
    exceptId: string,
    session: ClientSession,
  ) {
    return this.entries.findOne({
      ownerUserId,
      periodId,
      kind,
      id: { $ne: exceptId },
      deletedAt: null,
    }).session(session).exec();
  }

  nextSequence(ownerUserId: Types.ObjectId, session: ClientSession) {
    return this.cursors.findOneAndUpdate(
      { ownerUserId },
      { $inc: { sequence: 1 }, $setOnInsert: { ownerUserId } },
      { upsert: true, returnDocument: 'after', session, setDefaultsOnInsert: true },
    ).exec();
  }

  upsertEntity(
    type: SyncEntityType,
    ownerUserId: Types.ObjectId,
    id: string,
    baseRevision: number,
    payload: Record<string, unknown>,
    revision: number,
    changeSequence: number,
    now: Date,
    session: ClientSession,
  ) {
    return this.model(type).findOneAndUpdate(
      { ownerUserId, id, revision: baseRevision },
      {
        $set: {
          ...payload,
          revision,
          changeSequence,
          deletedAt: null,
          updatedAt: now,
        },
        $setOnInsert: { ownerUserId },
      },
      {
        upsert: baseRevision === 0,
        returnDocument: 'after',
        runValidators: true,
        session,
        setDefaultsOnInsert: true,
      },
    ).exec();
  }

  tombstoneEntity(
    type: SyncEntityType,
    ownerUserId: Types.ObjectId,
    id: string,
    baseRevision: number,
    revision: number,
    changeSequence: number,
    now: Date,
    session: ClientSession,
  ) {
    return this.model(type).findOneAndUpdate(
      { ownerUserId, id, revision: baseRevision, deletedAt: null },
      { $set: { deletedAt: now, updatedAt: now, revision, changeSequence } },
      { returnDocument: 'after', session },
    ).exec();
  }

  async deleteChildren(
    type: SyncEntityType,
    ownerUserId: Types.ObjectId,
    id: string,
    session: ClientSession,
  ): Promise<void> {
    if (type === 'metric') {
      await this.periods.deleteMany({ ownerUserId, metricId: id }, { session }).exec();
      await this.entries.deleteMany({ ownerUserId, metricId: id }, { session }).exec();
    } else if (type === 'period') {
      await this.entries.deleteMany({ ownerUserId, periodId: id }, { session }).exec();
    }
  }

  findOperation(ownerUserId: Types.ObjectId, operationId: string, session?: ClientSession) {
    const query = this.operations.findOne({ ownerUserId, operationId });
    if (session) query.session(session);
    return query.lean().exec();
  }

  async storeOperation(
    ownerUserId: Types.ObjectId,
    operation: {
      operationId: string;
      entityType: SyncEntityType;
      entityId: string;
      action: 'upsert' | 'delete';
      baseRevision: number;
      requestHash: string;
    },
    outcome: Record<string, unknown>,
    session: ClientSession,
  ) {
    await this.operations.create([{
      ownerUserId,
      operationId: operation.operationId,
      entityType: operation.entityType,
      entityId: operation.entityId,
      action: operation.action,
      baseRevision: operation.baseRevision,
      requestHash: operation.requestHash,
      outcome,
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    }], { session });
  }

  async pull(ownerUserId: Types.ObjectId, cursor: number, limit: number) {
    const filter = { ownerUserId, changeSequence: { $gt: cursor } };
    const [metricRows, periodRows, entryRows] = await Promise.all([
      this.metrics.find(filter).sort({ changeSequence: 1 }).limit(limit).lean().exec(),
      this.periods.find(filter).sort({ changeSequence: 1 }).limit(limit).lean().exec(),
      this.entries.find(filter).sort({ changeSequence: 1 }).limit(limit).lean().exec(),
    ]);
    const changes = [
      ...metricRows.map((row) => this.toChange('metric', row as unknown as Record<string, unknown>)),
      ...periodRows.map((row) => this.toChange('period', row as unknown as Record<string, unknown>)),
      ...entryRows.map((row) => this.toChange('entry', row as unknown as Record<string, unknown>)),
    ].sort((a, b) => a.changeSequence - b.changeSequence).slice(0, limit);

    const nextCursor = changes.length ? changes[changes.length - 1].changeSequence : cursor;
    const hasMore = await Promise.all([
      this.metrics.exists({ ownerUserId, changeSequence: { $gt: nextCursor } }),
      this.periods.exists({ ownerUserId, changeSequence: { $gt: nextCursor } }),
      this.entries.exists({ ownerUserId, changeSequence: { $gt: nextCursor } }),
    ]).then((values) => values.some(Boolean));

    return { changes, nextCursor, hasMore };
  }

  private toChange(type: SyncEntityType, row: Record<string, unknown>) {
    const { _id, ownerUserId, __v, ...data } = row;
    void _id;
    void ownerUserId;
    void __v;
    return {
      entityType: type,
      entityId: String(data.id),
      revision: Number(data.revision),
      changeSequence: Number(data.changeSequence),
      deletedAt: data.deletedAt ?? null,
      data,
    };
  }
}
