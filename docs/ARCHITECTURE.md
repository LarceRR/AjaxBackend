# Architecture

## Purpose
NestJS backend infrastructure for a smart-home mobile application. This stage provides configuration, MongoDB, object storage, HTTP infrastructure, health checks, and deployment support; it does not implement business features.

## Stack
- NestJS 12, TypeScript, Node.js 24
- MongoDB 8 with Mongoose
- Cloudflare R2 through AWS SDK v3 S3-compatible API
- Zod environment validation and NestJS class-validator/class-transformer
- Vitest, Docker, and Docker Compose

## Structure
- `src/config/`: environment validation and typed configuration spaces
- `src/common/`: shared filters and interceptors
- `src/infrastructure/database/`: one shared Mongoose connection
- `src/infrastructure/storage/`: storage provider abstraction and R2 implementation
- `src/modules/health/`: liveness and database readiness endpoints
- `migrations/`: versioned MongoDB migrations
- `docs/` and `.github/copilot-instructions.md`: architecture guidance

## Modules
- `DatabaseModule`: owns the single Mongoose connection, pool settings, and connection event logging.
- `StorageModule`: exposes avatar upload/delete/signed-read operations through `StorageProvider`; R2 and disabled providers are selected by configuration.
- `HealthModule`: serves liveness and MongoDB readiness checks.
- `UsersModule`: owns users and username/password data through `UsersService` and `UsersRepository`.
- `AuthModule`: owns registration, Argon2id password verification, JWT access tokens, refresh rotation, sessions, rate limiting, security events, and password changes.

## Data and storage rules
Future feature modules follow Controller -> Service -> Repository -> Mongoose model. Controllers never access Mongoose directly. Mongoose models are registered with `forFeature()` and share the `DatabaseModule` connection. MongoDB production must use a replica set or sharded cluster. Production disables Mongoose automatic indexes.

R2 remains private. The server generates `avatars/<uuid>.<ext>` keys, validates JPEG/PNG/WebP signatures, and limits avatars to 5 MB. Future application modules store keys and metadata, not signed URLs.

## Authentication
Auth is implemented in `AuthModule` and `UsersModule`. Auth business code never accesses the User Mongoose model directly; it uses `UsersService`. Protected requests are validated by `JwtAuthGuard`, which also checks the MongoDB session and active user on every request. Critical operations use MongoDB replica-set transactions.

Forgot-password/reset-password flows are intentionally absent. Password recovery in this private deployment requires a trusted administrative procedure.

Changes to `AuthModule` or `UsersModule` must be accompanied by documentation updates in the same change.

## Configuration
Copy `.env.example` to `.env`. Required variables include `NODE_ENV`, `PORT`, `API_PREFIX`, `CORS_ORIGINS`, `LOG_LEVEL`, `MONGODB_URI`, `MONGODB_DB_NAME`, and `STORAGE_PROVIDER`. R2 credentials are required only when `STORAGE_PROVIDER=r2`. Production rejects disabled storage and wildcard CORS origins.

The API prefix is `api/v1` and health routes are `/api/v1/health/live` and `/api/v1/health/ready`.

## Commands
- Install: `npm ci`
- Development: `npm run start:dev`
- Build: `npm run build`
- Tests: `npm test`
- E2E: `npm run test:e2e`
- MongoDB: `docker compose up -d mongodb mongodb-init`
- Migration status/up/down: `npm run migration:status`, `npm run migration:up`, `npm run migration:down`
