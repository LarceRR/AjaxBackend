# Authentication

## Architecture
`UsersModule` owns user data and exposes `UsersService` to `AuthModule`. `AuthModule` owns HTTP endpoints, password verification, JWT issuance, refresh-token rotation, sessions, security events, and rate limiting. MongoDB is accessed through one existing `DatabaseModule` connection.

## User model
Users have a unique normalized username, Argon2id password hash, display name, optional email, status (`ACTIVE`, `SUSPENDED`, `DELETED`), password change time, and timestamps. Email is informational only; it is not used for login or recovery.

## Session model
Each login creates an independent `AuthSession` for a mobile client. Sessions track platform, optional device name and request metadata, creation and use times, expiry, and revoke reason. Every protected request verifies JWT claims and rechecks session and user state in MongoDB.

## Refresh token model
Refresh tokens are 256-bit opaque random Base64URL values. MongoDB stores only SHA-256 hashes. Tokens belong to a session and family and track creation, expiry, consumption, revocation, and replacement.

## Token lifecycle
Access JWTs use HS256, the configured issuer/audience, a subject, session ID, unique JWT ID, issued-at and expiry. Default access lifetime is 10 minutes. Refresh tokens rotate once per update. Default idle session lifetime is 30 days and absolute lifetime is 90 days.

On replay, the token family and its session are revoked and a security event is recorded. Concurrent refresh requests require one MongoDB transaction and one atomic consumed-token update.

Lost responses are handled with optional `Idempotency-Key` records. The key is hashed, and the same key must match the original token and session. A separate AES-256-GCM key encrypts the saved response for a short configured window. There is no grace period for reused refresh tokens.

## Passwords
Passwords use Argon2id with 19 MiB memory, time cost 2, and parallelism 1 by default. Registration, login, and password changes accept 5-128 characters. Existing hashes are rehashed after successful login if configured Argon2 parameters change.

Forgot/reset-password endpoints are not implemented. Email is unverified and not a recovery channel. Recovery requires a trusted administrative reset procedure.

## Endpoints
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/logout-all`
- `POST /api/v1/auth/logout-others`
- `GET /api/v1/auth/me`
- `GET /api/v1/auth/sessions`
- `GET /api/v1/auth/sessions/current`
- `DELETE /api/v1/auth/sessions/:sessionId`
- `POST /api/v1/auth/password/change`

Access tokens use `Authorization: Bearer <token>`. Refresh tokens are sent only in the request body. `POST /auth/refresh` optionally accepts `Idempotency-Key`.

## Environment
See `.env.example` for registration, JWT, session, refresh, Argon2, idempotency, and rate-limit variables. Production requires explicit registration setting, separate 32-byte JWT and idempotency Base64 secrets, and explicit R2 configuration.

## Mobile client requirements
Store access tokens only in memory and refresh tokens in Expo SecureStore. Implement single-flight refresh behavior and reuse the original refresh token plus the same idempotency key on retries. Reauthentication is required after session revocation or logout.

## Known limitation
MongoDB counters provide a small infrastructure-local rate limit. A production deployment with multiple instances should replace this interface with a shared distributed store before public exposure.
