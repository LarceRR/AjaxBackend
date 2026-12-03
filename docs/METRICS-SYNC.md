# Metrics storage and synchronization

## Data ownership

Metrics are private to the authenticated account. Every record is scoped by the immutable user ID from the validated access token; the client never supplies an owner ID. A future shared-household feature must introduce an explicit household/workspace membership model rather than reusing RBAC role groups.

The server stores metrics, periods, and entries in separate MongoDB collections. Client-generated IDs remain stable across devices and are unique within an account. Server revisions and sequence numbers are authoritative; clients cannot choose them.

## Local-first contract

SQLite remains the source read by the UI. A local mutation is committed to SQLite before synchronization is attempted. The mobile outbox records the matching operation in the same SQLite transaction. It contains a stable operation ID, entity type and ID, action, expected server revision, and a complete entity snapshot for upserts.

Operations are delivered in local creation order. The server stores operation outcomes under a unique owner and operation ID. It also stores a SHA-256 request fingerprint over entity type, entity ID, action, base revision, and canonical payload. Reusing an operation ID with different content is rejected; an identical retry replays the original outcome. A lost response can therefore be retried without applying a mutation twice. Accepted and conflicting operations are idempotently recorded. Resolving a conflict creates a new operation ID with a rebased revision.

## Optimistic concurrency

Each server entity has a monotonically increasing revision. A mutation declares the revision it was based on. A matching revision is accepted and increments the entity revision. A stale revision is returned as a conflict with the current server snapshot; the server never silently overwrites a concurrent edit.

A per-account monotonic change sequence is assigned to every accepted change. Pull requests use that cursor, so updates with identical timestamps cannot be skipped. Pull responses are ordered by sequence and include tombstones.

## API

All endpoints require a valid Bearer access token.

- POST /api/v1/metrics/sync/push: 1–100 ordered operations.
- GET /api/v1/metrics/sync/pull?cursor=0&limit=100: ordered delta page; limit is clamped to 1–250.

An operation contains operationId, entityType (metric, period, entry), entityId, action (upsert, delete), baseRevision, and payload for upserts. The push result contains per-operation accepted, duplicate, conflict, or rejected statuses. Conflicts and rejected operations do not mutate server data. Clients must retain unresolved local changes rather than discard them.

## Deletion

Deleting a metric creates a tombstone for the metric and permanently removes its periods and entries in the same transaction. Deleting a period similarly removes its entries. Deleting an entry creates an entry tombstone. Other devices receive parent tombstones and remove the corresponding local SQLite graph.

## Acceptance criteria

1. A local mutation remains visible and available with airplane mode enabled.
2. Every SQLite mutation has an outbox operation committed in the same SQLite transaction.
3. Replaying the same operation ID never applies the mutation twice.
4. A stale base revision returns the server snapshot and never overwrites it.
5. Pulling from a cursor returns every later sequence across pages, including deletes.
6. One account cannot read or mutate another account's records by changing request IDs or payload owner fields.
7. Metric and period deletion remove dependent server records transactionally and propagate a tombstone to every other device.
8. Failed or rejected operations remain inspectable and are not marked as synchronized.
9. The UI reads SQLite only; network latency does not block a local save.
10. iOS and Android use the same domain and synchronization contract. Native row interactions remain presentation details.

## Operational requirements

Run the metrics migration before deploying the API version that accepts metric changes. MongoDB must run as a replica set or sharded cluster because each pushed operation and its idempotency record are committed in one transaction. The operation-id TTL is 90 days; clients should not remain offline longer than the documented retention window without a full rebase.
