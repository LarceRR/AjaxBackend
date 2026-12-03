import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { normalizeMetricsPayload } from './metrics-sync.service.js';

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
