# Copilot instructions

- Read `docs/ARCHITECTURE.md` before every task.
- Preserve the modular-monolith boundaries and do not create business modules unless requested functionality requires them.
- Follow Controller -> Service -> Repository -> Mongoose model for data features. Keep HTTP logic out of services and repositories, and never let controllers access Mongoose models.
- Use `AppConfigModule`, ConfigService, and typed configuration namespaces. Never read `process.env` in business or infrastructure services.
- Reuse `DatabaseModule`; register future models with `MongooseModule.forFeature()`. Do not create additional MongoDB connections.
- Reuse `StorageService` and `StorageProvider` abstractions. Do not expose AWS SDK types or R2 credentials to business modules.
- Keep strict validation, Helmet, CORS, global prefix, and centralized error handling intact.
- Any subsequent change to `AuthModule` or `UsersModule` must update authentication documentation in the same task.
- Do not add auth, users, devices, queues, Redis, WebSockets, or other unrequested business infrastructure.
- Update `docs/ARCHITECTURE.md` in the same change for any functional or infrastructure module addition, removal, or significant change.
