export async function up(db) {
  await db.collection('metrics').createIndex(
    { ownerUserId: 1, id: 1 },
    { unique: true, name: 'uniq_metric_owner_id' },
  );
  await db.collection('metrics').createIndex(
    { ownerUserId: 1, changeSequence: 1 },
    { name: 'metric_sync_changes' },
  );

  await db.collection('metric_periods').createIndex(
    { ownerUserId: 1, id: 1 },
    { unique: true, name: 'uniq_metric_period_owner_id' },
  );
  await db.collection('metric_periods').createIndex(
    { ownerUserId: 1, changeSequence: 1 },
    { name: 'metric_period_sync_changes' },
  );
  await db.collection('metric_periods').createIndex(
    { ownerUserId: 1, metricId: 1 },
    {
      unique: true,
      name: 'uniq_active_metric_period',
      partialFilterExpression: { status: 'active', deletedAt: null },
    },
  );

  await db.collection('metric_entries').createIndex(
    { ownerUserId: 1, id: 1 },
    { unique: true, name: 'uniq_metric_entry_owner_id' },
  );
  await db.collection('metric_entries').createIndex(
    { ownerUserId: 1, changeSequence: 1 },
    { name: 'metric_entry_sync_changes' },
  );
  await db.collection('metric_entries').createIndex(
    { ownerUserId: 1, metricId: 1, periodId: 1, occurredAt: -1 },
    { name: 'metric_entry_history' },
  );

  await db.collection('metrics_sync_cursors').createIndex(
    { ownerUserId: 1 },
    { unique: true, name: 'uniq_metrics_sync_owner' },
  );
  await db.collection('metrics_sync_operations').createIndex(
    { ownerUserId: 1, operationId: 1 },
    { unique: true, name: 'uniq_metrics_sync_operation' },
  );
  await db.collection('metrics_sync_operations').createIndex(
    { expiresAt: 1 },
    { expireAfterSeconds: 0, name: 'metrics_sync_operation_ttl' },
  );
}

export async function down(db) {
  for (const [collection, name] of [
    ['metrics', 'uniq_metric_owner_id'],
    ['metrics', 'metric_sync_changes'],
    ['metric_periods', 'uniq_metric_period_owner_id'],
    ['metric_periods', 'metric_period_sync_changes'],
    ['metric_periods', 'uniq_active_metric_period'],
    ['metric_entries', 'uniq_metric_entry_owner_id'],
    ['metric_entries', 'metric_entry_sync_changes'],
    ['metric_entries', 'metric_entry_history'],
    ['metrics_sync_cursors', 'uniq_metrics_sync_owner'],
    ['metrics_sync_operations', 'uniq_metrics_sync_operation'],
    ['metrics_sync_operations', 'metrics_sync_operation_ttl'],
  ]) {
    await db.collection(collection).dropIndex(name).catch(() => undefined);
  }
}
