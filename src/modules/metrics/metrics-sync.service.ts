import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import type { ClientSession } from 'mongoose';
import type { MetricsSyncOperationDto } from './dto/metrics-sync.dto.js';
import { MetricsRepository } from './metrics.repository.js';
import type { SyncEntityType, SyncRecord } from './metrics.repository.js';

type SyncResult = {
  operationId: string;
  entityType: SyncEntityType;
  entityId: string;
  status: 'accepted' | 'duplicate' | 'conflict' | 'rejected';
  revision?: number;
  changeSequence?: number;
  current?: Record<string, unknown> | null;
  message?: string;
};

function recordObject(document: SyncRecord | Record<string, unknown> | null): Record<string, unknown> | null {
  if (!document) return null;
  const value = 'toObject' in document && typeof document.toObject === 'function'
    ? document.toObject()
    : { ...document };
  delete value._id;
  delete value.ownerUserId;
  delete value.__v;
  return value;
}

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return '[' + value.map(stableSerialize).join(',') + ']';
  }
  const record = value as Record<string, unknown>;
  return '{' + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ':' + stableSerialize(record[key]),
  ).join(',') + '}';
}

export function metricsOperationHash(operation: MetricsSyncOperationDto): string {
  const request = {
    entityType: operation.entityType,
    entityId: operation.entityId,
    action: operation.action,
    baseRevision: operation.baseRevision,
    payload: operation.action === 'upsert' ? operation.payload ?? null : null,
  };
  return createHash('sha256').update(stableSerialize(request)).digest('hex');
}

function objectPayload(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequestException('An upsert operation requires an object payload');
  }
  return value as Record<string, unknown>;
}

function stringField(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
    throw new BadRequestException('Invalid ' + field);
  }
  return value.trim();
}

function nullableString(value: unknown, field: string, maxLength: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new BadRequestException('Invalid ' + field);
  }
  return value.trim() || null;
}

function dateField(value: unknown, field: string, nullable = false): Date | null {
  if ((value === null || value === undefined || value === '') && nullable) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (!Number.isFinite(date.getTime())) throw new BadRequestException('Invalid ' + field);
  return date;
}

function enumField<T extends string>(value: unknown, field: string, options: readonly T[]): T {
  if (typeof value !== 'string' || !options.includes(value as T)) {
    throw new BadRequestException('Invalid ' + field);
  }
  return value as T;
}

export function normalizeMetricsPayload(
  entityType: SyncEntityType,
  entityId: string,
  value: unknown,
): Record<string, unknown> {
  const payload = objectPayload(value);
  if (payload.id !== entityId) throw new BadRequestException('Payload id must match entityId');

  if (entityType === 'metric') {
    const precision = payload.precision;
    if (typeof precision !== 'number' || !Number.isInteger(precision) || precision < 0 || precision > 6) {
      throw new BadRequestException('precision must be an integer between 0 and 6');
    }
    const mode = enumField(payload.mode, 'mode', ['counter', 'event', 'measurement'] as const);
    const aggregation = enumField(payload.aggregation, 'aggregation', ['sum', 'latest', 'average', 'min', 'max'] as const);
    const expectedAggregation = mode === 'event' ? 'sum' : mode === 'counter' ? 'latest' : 'average';
    if (aggregation !== expectedAggregation) {
      throw new BadRequestException('Aggregation does not match the metric mode');
    }
    return {
      id: entityId,
      name: stringField(payload.name, 'name', 120),
      mode,
      categoryId: stringField(payload.categoryId, 'categoryId', 80),
      unit: stringField(payload.unit, 'unit', 24),
      precision,
      icon: stringField(payload.icon, 'icon', 64),
      color: stringField(payload.color, 'color', 32),
      aggregation,
      archivedAt: dateField(payload.archivedAt, 'archivedAt', true),
      createdAt: dateField(payload.createdAt, 'createdAt')!,
    };
  }

  if (entityType === 'period') {
    const status = enumField(payload.status, 'status', ['active', 'closed'] as const);
    const reason = enumField(payload.reason, 'reason', ['initial', 'relocation', 'meter_replacement', 'reset', 'other'] as const);
    const startedAt = dateField(payload.startedAt, 'startedAt')!;
    const endedAt = dateField(payload.endedAt, 'endedAt', true);
    if (status === 'active' && endedAt !== null) throw new BadRequestException('An active period cannot have endedAt');
    if (status === 'closed' && endedAt === null) throw new BadRequestException('A closed period must have endedAt');
    return {
      id: entityId,
      metricId: stringField(payload.metricId, 'metricId', 80),
      title: stringField(payload.title, 'title', 100),
      reason,
      status,
      startedAt,
      endedAt,
      locationLabel: nullableString(payload.locationLabel, 'locationLabel', 180),
      meterSerialNumber: nullableString(payload.meterSerialNumber, 'meterSerialNumber', 80),
      transitionGroupId: nullableString(payload.transitionGroupId, 'transitionGroupId', 80),
      note: nullableString(payload.note, 'note', 1000),
    };
  }

  const valueScaled = payload.valueScaled;
  if (typeof valueScaled !== 'number' || !Number.isSafeInteger(valueScaled)) {
    throw new BadRequestException('valueScaled must be a safe integer');
  }
  const direction = payload.direction === null || payload.direction === undefined
    ? null
    : enumField(payload.direction, 'direction', ['expense', 'income'] as const);
  return {
    id: entityId,
    metricId: stringField(payload.metricId, 'metricId', 80),
    periodId: stringField(payload.periodId, 'periodId', 80),
    valueScaled,
    occurredAt: dateField(payload.occurredAt, 'occurredAt')!,
    note: nullableString(payload.note, 'note', 1000),
    categoryId: nullableString(payload.categoryId, 'categoryId', 80),
    direction,
    kind: enumField(payload.kind, 'kind', ['opening', 'regular', 'closing'] as const),
    createdAt: dateField(payload.createdAt, 'createdAt')!,
  };
}

@Injectable()
export class MetricsSyncService {
  constructor(private readonly repository: MetricsRepository) {}

  async push(userId: string, operations: MetricsSyncOperationDto[]) {
    const ownerUserId = this.ownerId(userId);
    const results: SyncResult[] = [];

    for (const operation of operations) {
      try {
        const result = await this.repository.sessionConnection.transaction(
          async (session) => this.applyOperation(ownerUserId, operation, session),
        );
        results.push(result);
      } catch (error) {
        const previous = await this.repository.findOperation(ownerUserId, operation.operationId);
        if (previous) {
          results.push(this.replayResult(previous, operation));
          continue;
        }
        if (this.isDuplicateKey(error)) {
          const current = await this.repository.findEntity(
            operation.entityType,
            ownerUserId,
            operation.entityId,
          );
          results.push({
            operationId: operation.operationId,
            entityType: operation.entityType,
            entityId: operation.entityId,
            status: current ? 'conflict' : 'rejected',
            current: recordObject(current),
            ...(!current && operation.entityType === 'period'
              ? { message: 'Metric already has an active period. Close the current period before creating another one.' }
              : {}),
          });
          continue;
        }
        if (error instanceof BadRequestException || error instanceof NotFoundException) {
          const current = await this.repository.findEntity(
            operation.entityType,
            ownerUserId,
            operation.entityId,
          );
          results.push({
            operationId: operation.operationId,
            entityType: operation.entityType,
            entityId: operation.entityId,
            status: 'rejected',
            current: recordObject(current),
            message: error.message,
          });
          continue;
        }
        throw error;
      }
    }

    return { results, serverTime: new Date().toISOString() };
  }

  async pull(userId: string, cursor: number, requestedLimit: number) {
    if (!Number.isSafeInteger(cursor) || cursor < 0) {
      throw new BadRequestException('cursor must be a non-negative safe integer');
    }
    const limit = Math.max(1, Math.min(250, requestedLimit));
    const result = await this.repository.pull(this.ownerId(userId), cursor, limit);
    return { ...result, serverTime: new Date().toISOString() };
  }

  private async applyOperation(
    ownerUserId: Types.ObjectId,
    operation: MetricsSyncOperationDto,
    session: ClientSession,
  ): Promise<SyncResult> {
    const previous = await this.repository.findOperation(ownerUserId, operation.operationId, session);
    if (previous) return this.replayResult(previous, operation);

    const current = await this.repository.findEntity(
      operation.entityType,
      ownerUserId,
      operation.entityId,
      session,
    );
    const currentRevision = current?.revision ?? 0;
    if (currentRevision !== operation.baseRevision) {
      const conflict: SyncResult = {
        operationId: operation.operationId,
        entityType: operation.entityType,
        entityId: operation.entityId,
        status: 'conflict',
        current: recordObject(current),
      };
      await this.repository.storeOperation(ownerUserId, { ...operation, requestHash: metricsOperationHash(operation) }, conflict, session);
      return conflict;
    }

    if (operation.action === 'delete') {
      if (!current) {
        const accepted: SyncResult = {
          operationId: operation.operationId,
          entityType: operation.entityType,
          entityId: operation.entityId,
          status: 'accepted',
          revision: 0,
          changeSequence: 0,
        };
        await this.repository.storeOperation(ownerUserId, { ...operation, requestHash: metricsOperationHash(operation) }, accepted, session);
        return accepted;
      }
      if (current.deletedAt) {
        const accepted: SyncResult = {
          operationId: operation.operationId,
          entityType: operation.entityType,
          entityId: operation.entityId,
          status: 'accepted',
          revision: current.revision,
          changeSequence: current.changeSequence,
        };
        await this.repository.storeOperation(ownerUserId, { ...operation, requestHash: metricsOperationHash(operation) }, accepted, session);
        return accepted;
      }
      const sequence = (await this.repository.nextSequence(ownerUserId, session))!.sequence;
      const now = new Date();
      const deleted = await this.repository.tombstoneEntity(
        operation.entityType,
        ownerUserId,
        operation.entityId,
        operation.baseRevision,
        current.revision + 1,
        sequence,
        now,
        session,
      );
      if (!deleted) throw new Error('Entity changed while it was being deleted');
      await this.repository.deleteChildren(operation.entityType, ownerUserId, operation.entityId, session);
      const accepted: SyncResult = {
        operationId: operation.operationId,
        entityType: operation.entityType,
        entityId: operation.entityId,
        status: 'accepted',
        revision: current.revision + 1,
        changeSequence: sequence,
      };
      await this.repository.storeOperation(ownerUserId, { ...operation, requestHash: metricsOperationHash(operation) }, accepted, session);
      return accepted;
    }

    if (current?.deletedAt) {
      throw new NotFoundException('Deleted records cannot be restored; create a new record');
    }
    const payload = normalizeMetricsPayload(operation.entityType, operation.entityId, operation.payload);
    await this.assertRelations(
      ownerUserId,
      operation.entityType,
      payload,
      session,
      Boolean(current && !current.deletedAt),
    );
    const sequence = (await this.repository.nextSequence(ownerUserId, session))!.sequence;
    const now = new Date();
    const saved = await this.repository.upsertEntity(
      operation.entityType,
      ownerUserId,
      operation.entityId,
      operation.baseRevision,
      payload,
      currentRevision + 1,
      sequence,
      now,
      session,
    );
    if (!saved) throw new Error('Entity revision changed during synchronization');

    const accepted: SyncResult = {
      operationId: operation.operationId,
      entityType: operation.entityType,
      entityId: operation.entityId,
      status: 'accepted',
      revision: currentRevision + 1,
      changeSequence: sequence,
    };
    await this.repository.storeOperation(ownerUserId, { ...operation, requestHash: metricsOperationHash(operation) }, accepted, session);
    return accepted;
  }

  private async assertRelations(
    ownerUserId: Types.ObjectId,
    entityType: SyncEntityType,
    payload: Record<string, unknown>,
    session: ClientSession,
    isExistingEntity: boolean,
  ) {
    if (entityType === 'period') {
      const metric = await this.repository.findMetric(ownerUserId, String(payload.metricId), session);
      if (!metric) throw new NotFoundException('Parent metric does not exist');
      if (payload.status === 'active') {
        const active = await this.repository.findActivePeriod(
          ownerUserId,
          String(payload.metricId),
          String(payload.id),
          session,
        );
        if (active) throw new BadRequestException('Metric already has an active period');
      }
      return;
    }

    if (entityType !== 'entry') return;
    const metric = await this.repository.findMetric(ownerUserId, String(payload.metricId), session);
    const period = await this.repository.findPeriod(ownerUserId, String(payload.periodId), session);
    if (!metric || !period || period.metricId !== payload.metricId) {
      throw new NotFoundException('Parent metric or period does not exist');
    }

    if (period.status === 'closed' && payload.kind !== 'closing' && !isExistingEntity) {
      throw new BadRequestException('Only a closing entry can belong to a closed period');
    }
    if (metric.mode === 'event') {
      if (payload.kind !== 'regular' || (payload.direction !== 'expense' && payload.direction !== 'income')) {
        throw new BadRequestException('Event records require a direction and regular entry kind');
      }
      if (Number(payload.valueScaled) < 0) throw new BadRequestException('Event values cannot be negative');
      return;
    }
    if (payload.direction !== null) {
      throw new BadRequestException('Direction is only supported by event metrics');
    }
    if (metric.mode === 'counter' && Number(payload.valueScaled) < 0) {
      throw new BadRequestException('Counter values cannot be negative');
    }

    const existing = await this.repository.findCounterEntries(
      ownerUserId,
      String(payload.metricId),
      String(payload.periodId),
      String(payload.id),
      session,
    ) as unknown as Array<{ id: string; occurredAt: Date; valueScaled: number }>;

    if (payload.kind === 'opening') {
      const duplicate = await this.repository.findKindEntry(
        ownerUserId,
        String(payload.periodId),
        'opening',
        String(payload.id),
        session,
      );
      if (duplicate) throw new BadRequestException('The period already has an opening entry');
    }
    if (payload.kind === 'closing') {
      const duplicate = await this.repository.findKindEntry(
        ownerUserId,
        String(payload.periodId),
        'closing',
        String(payload.id),
        session,
      );
      if (duplicate) throw new BadRequestException('The period already has a closing entry');
    }
    if (metric.mode === 'counter') {
      const occurredAt = new Date(payload.occurredAt as Date);
      const before = existing.filter((item) => new Date(item.occurredAt).getTime() <= occurredAt.getTime());
      const after = existing.filter((item) => new Date(item.occurredAt).getTime() > occurredAt.getTime());
      const previous = before[before.length - 1];
      const next = after[0];
      if (previous && Number(payload.valueScaled) < previous.valueScaled) {
        throw new BadRequestException('A counter value cannot be lower than the preceding value');
      }
      if (next && Number(payload.valueScaled) > next.valueScaled) {
        throw new BadRequestException('A counter value cannot exceed the following value');
      }
    }
  }

  private replayResult(
    previous: {
      entityType: string;
      entityId: string;
      requestHash: string;
      outcome: Record<string, unknown>;
    },
    operation: MetricsSyncOperationDto,
  ): SyncResult {
    if (
      previous.entityType !== operation.entityType ||
      previous.entityId !== operation.entityId ||
      previous.requestHash !== metricsOperationHash(operation)
    ) {
      return {
        operationId: operation.operationId,
        entityType: operation.entityType,
        entityId: operation.entityId,
        status: 'rejected',
        message: 'operationId has already been used for a different request',
      };
    }
    const outcome = previous.outcome as unknown as SyncResult;
    return outcome.status === 'accepted'
      ? { ...outcome, status: 'duplicate' }
      : outcome;
  }

  private ownerId(userId: string): Types.ObjectId {
    if (!Types.ObjectId.isValid(userId)) throw new BadRequestException('Invalid authenticated user id');
    return new Types.ObjectId(userId);
  }

  private isDuplicateKey(error: unknown): boolean {
    return typeof error === 'object' && error !== null && (error as { code?: number }).code === 11000;
  }
}
