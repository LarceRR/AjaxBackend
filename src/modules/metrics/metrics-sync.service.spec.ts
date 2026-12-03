import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MetricsSyncService, metricsOperationHash, normalizeMetricsPayload } from './metrics-sync.service.js';
import type { MetricsRepository } from './metrics.repository.js';

const metric = {
  id: 'metric-01',
  name: 'Water',
  mode: 'counter',
  categoryId: 'utilities',
  unit: 'm3',
  precision: 3,
  icon: 'droplets',
  color: 'info',
  aggregation: 'latest',
  createdAt: '2026-12-03T10:00:00.000Z',
  archivedAt: null,
};

describe('normalizeMetricsPayload', () => {
  it('accepts a complete counter metric snapshot and normalizes dates', () => {
    const result = normalizeMetricsPayload('metric', metric.id, metric);
    expect(result.id).toBe(metric.id);
    expect(result.createdAt).toBeInstanceOf(Date);
    expect(result.precision).toBe(3);
  });

  it('rejects a payload whose entity ID differs from the operation ID', () => {
    expect(() => normalizeMetricsPayload('metric', 'metric-02', metric))
      .toThrow(BadRequestException);
  });

  it('rejects aggregation rules that do not match the metric type', () => {
    expect(() => normalizeMetricsPayload('metric', metric.id, {
      ...metric,
      aggregation: 'sum',
    })).toThrow(BadRequestException);
  });

  it('rejects unsafe integer entry values', () => {
    expect(() => normalizeMetricsPayload('entry', 'entry-01', {
      id: 'entry-01',
      metricId: 'metric-01',
      periodId: 'period-01',
      valueScaled: Number.MAX_SAFE_INTEGER + 1,
      occurredAt: '2026-12-03T10:00:00.000Z',
      kind: 'regular',
      direction: null,
      createdAt: '2026-12-03T10:00:00.000Z',
    })).toThrow(BadRequestException);
  });

  it('rejects malformed or missing timestamps', () => {
    expect(() => normalizeMetricsPayload('metric', metric.id, {
      ...metric,
      createdAt: 'not-a-date',
    })).toThrow(BadRequestException);
  });
});


describe('MetricsSyncService idempotency', () => {
  const operation = {
    operationId: 'operation-0001',
    entityType: 'metric' as const,
    entityId: 'metric-01',
    action: 'upsert' as const,
    baseRevision: 0,
    payload: metric,
  };

  it('replays a stored conflict as a conflict, not as a successful duplicate', async () => {
    const repository = {
      sessionConnection: {
        transaction: async (callback: (session: object) => unknown) => callback({}),
      },
      findOperation: vi.fn().mockResolvedValue({
        outcome: {
          operationId: operation.operationId,
          entityType: operation.entityType,
          entityId: operation.entityId,
          status: 'conflict',
          entityType: operation.entityType,
          entityId: operation.entityId,
          requestHash: metricsOperationHash(operation),
          current: { id: operation.entityId, revision: 1 },
        },
      }),
    } as unknown as MetricsRepository;

    const service = new MetricsSyncService(repository);
    const response = await service.push('507f1f77bcf86cd799439011', [operation]);

    expect(response.results[0]).toMatchObject({
      operationId: operation.operationId,
      status: 'conflict',
      current: { revision: 1 },
    });
  });

  it('marks a previously accepted operation as duplicate on replay', async () => {
    const repository = {
      sessionConnection: {
        transaction: async (callback: (session: object) => unknown) => callback({}),
      },
      findOperation: vi.fn().mockResolvedValue({
        outcome: {
          operationId: operation.operationId,
          entityType: operation.entityType,
          entityId: operation.entityId,
          status: 'accepted',
          entityType: operation.entityType,
          entityId: operation.entityId,
          requestHash: metricsOperationHash(operation),
          revision: 1,
          changeSequence: 4,
        },
      }),
    } as unknown as MetricsRepository;

    const service = new MetricsSyncService(repository);
    const response = await service.push('507f1f77bcf86cd799439011', [operation]);

    expect(response.results[0]).toMatchObject({
      operationId: operation.operationId,
      status: 'duplicate',
      revision: 1,
      changeSequence: 4,
    });
  });

  it('preserves a stored conflict after a concurrent duplicate-key retry', async () => {
    const duplicateKey = Object.assign(new Error('duplicate key'), { code: 11000 });
    const repository = {
      sessionConnection: {
        transaction: async () => { throw duplicateKey; },
      },
      findOperation: vi.fn().mockResolvedValue({
        outcome: {
          operationId: operation.operationId,
          entityType: operation.entityType,
          entityId: operation.entityId,
          status: 'conflict',
          entityType: operation.entityType,
          entityId: operation.entityId,
          requestHash: metricsOperationHash(operation),
          current: { id: operation.entityId, revision: 2 },
        },
      }),
    } as unknown as MetricsRepository;

    const service = new MetricsSyncService(repository);
    const response = await service.push('507f1f77bcf86cd799439011', [operation]);

    expect(response.results[0]).toMatchObject({
      operationId: operation.operationId,
      status: 'conflict',
      current: { revision: 2 },
    });
  });
  it('rejects reusing an idempotency key with a different payload', async () => {
    const differentOperation = {
      ...operation,
      payload: { ...metric, name: 'Different payload' },
    };
    const repository = {
      sessionConnection: {
        transaction: async (callback: (session: object) => unknown) => callback({}),
      },
      findOperation: vi.fn().mockResolvedValue({
        entityType: operation.entityType,
        entityId: operation.entityId,
        requestHash: metricsOperationHash(differentOperation),
        outcome: {
          operationId: operation.operationId,
          entityType: operation.entityType,
          entityId: operation.entityId,
          status: 'accepted',
          revision: 1,
          changeSequence: 4,
        },
      }),
    } as unknown as MetricsRepository;

    const service = new MetricsSyncService(repository);
    const response = await service.push('507f1f77bcf86cd799439011', [operation]);

    expect(response.results[0]).toMatchObject({
      operationId: operation.operationId,
      status: 'rejected',
      message: 'operationId has already been used for a different request',
    });
  });

});
