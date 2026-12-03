# Architecture

## Purpose
NestJS backend infrastructure for a smart-home mobile application. It provides configuration, MongoDB, object storage, HTTP infrastructure, authentication, RBAC, health checks, and account-scoped metrics synchronization.

## Stack
- NestJS 12, TypeScript, Node.js 24
- MongoDB 8 with Mongoose
- Cloudflare R2 through AWS SDK v3 S3-compatible API
- Zod environment validation and NestJS class-validator/class-transformer
- Vitest, Docker, and Docker Compose

## Structure
- src/config/: environment validation and typed configuration spaces
- src/common/: shared filters and interceptors
- src/infrastructure/database/: one shared Mongoose connection
- src/infrastructure/storage/: storage provider abstraction and R2 implementation
- src/modules/health/: liveness and MongoDB readiness endpoints
- src/modules/users/: user ownership and identity
- src/modules/auth/: sessions, access and refresh tokens
- src/modules/rbac/: account roles and permissions
- src/modules/metrics/: account-scoped metric, period, entry and sync operations
- migrations/: versioned MongoDB migrations
- docs/: architecture and feature contracts

## Modules
- DatabaseModule owns the single Mongoose connection, pool settings, and connection event logging.
- StorageModule exposes avatar operations through StorageProvider; R2 and disabled providers are selected by configuration.
- HealthModule serves liveness and MongoDB readiness endpoints.
- UsersModule owns users and username/password data through UsersService and UsersRepository.
- AuthModule owns registration, Argon2id password verification, JWT access tokens, refresh rotation, sessions, rate limiting, security events, and password changes.
- RbacModule resolves group inheritance and per-user permission overrides.
- MetricsModule exposes authenticated delta-sync endpoints. MetricsRepository owns Mongoose access; MetricsSyncService validates domain invariants, revision checks, and operation idempotency.

## Data and storage rules
Feature modules follow Controller -> Service -> Repository -> Mongoose. Controllers never access Mongoose directly. Mongoose models are registered with forFeature() and share the DatabaseModule connection. MongoDB production must use a replica set or sharded cluster. Production disables Mongoose automatic indexes.

R2 remains private. The server generates avatar keys, validates media signatures, and stores object keys rather than signed URLs.

Metrics are owned by the authenticated user ID from the validated access token. The client cannot submit or override ownerUserId. A future shared-household capability must use a dedicated household/workspace membership model; RBAC groups are not data-sharing boundaries.

## Metrics synchronization
SQLite on mobile remains the local read model. Clients push ordered operations with a stable operation ID and expected entity revision. The backend applies each operation and its idempotency outcome in one MongoDB transaction. A monotonic per-user change sequence powers paged pulls. Stale revisions return conflicts; no last-write-wins overwrite is performed. Deletes retain tombstones for delta consumers, while dependent child records are removed transactionally.

See METRICS-SYNC.md for the sync contract, tombstone behavior, retention window, and acceptance criteria.

## Authentication
Auth business code never accesses the User Mongoose model directly; it uses UsersService. Protected requests validate JWT claims and recheck session and active user state. JwtAuthGuard is exported for feature modules to protect their own controllers. Critical operations use MongoDB replica-set transactions.

Forgot-password/reset-password flows are intentionally absent. Password recovery in this private deployment requires a trusted administrative procedure.

Changes to AuthModule or UsersModule must be accompanied by documentation updates in the same change.

## Configuration
Copy .env.example to .env. MongoDB URI and database name are required. R2 credentials are required only when STORAGE_PROVIDER=r2. Production rejects disabled storage and wildcard CORS origins.

The API prefix is api/v1. Health routes are /api/v1/health/live and /api/v1/health/ready.

## Commands
- Install: npm ci
- Development: npm run start:dev
- Build: npm run build
- Tests: npm test
- E2E: npm run test:e2e
- MongoDB: docker compose up -d mongodb mongodb-init
- Migration status/up/down: npm run migration:status, npm run migration:up, npm run migration:down
