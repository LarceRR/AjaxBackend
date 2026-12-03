export async function up(db) {
  await db.collection('users').createIndex({ usernameNormalized: 1 }, { unique: true, name: 'uniq_usernameNormalized' });
  await db.collection('users').createIndex({ status: 1 }, { name: 'status_1' });
  await db.collection('auth_sessions').createIndex({ userId: 1, status: 1 }, { name: 'userId_status_1' });
  await db.collection('auth_sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' });
  await db.collection('refresh_tokens').createIndex({ tokenHash: 1 }, { unique: true, name: 'uniq_tokenHash' });
  await db.collection('refresh_tokens').createIndex({ sessionId: 1, consumedAt: 1, revokedAt: 1 }, { name: 'session_state_1' });
  await db.collection('refresh_tokens').createIndex({ tokenFamilyId: 1 }, { name: 'tokenFamilyId_1' });
  await db.collection('refresh_tokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' });
  await db.collection('security_events').createIndex({ userId: 1, createdAt: -1 }, { name: 'user_created_1' });
  await db.collection('security_events').createIndex({ type: 1, createdAt: -1 }, { name: 'type_created_1' });
  await db.collection('security_events').createIndex({ createdAt: 1 }, { expireAfterSeconds: 31536000, name: 'createdAt_security_ttl' });
  await db.collection('auth_rate_limits').createIndex({ key: 1 }, { unique: true, name: 'uniq_key' });
  await db.collection('auth_rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' });
  await db.collection('refresh_idempotency').createIndex({ keyHash: 1 }, { unique: true, name: 'uniq_keyHash' });
  await db.collection('refresh_idempotency').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'expiresAt_ttl' });
}

export async function down(db) {
  for (const [collection, names] of [
    ['users', ['uniq_usernameNormalized', 'status_1']],
    ['auth_sessions', ['userId_status_1', 'expiresAt_ttl']],
    ['refresh_tokens', ['uniq_tokenHash', 'session_state_1', 'tokenFamilyId_1', 'expiresAt_ttl']],
    ['security_events', ['user_created_1', 'type_created_1', 'createdAt_security_ttl']],
    ['auth_rate_limits', ['uniq_key', 'expiresAt_ttl']],
    ['refresh_idempotency', ['uniq_keyHash', 'expiresAt_ttl']],
  ]) {
    for (const name of names) {
      await db.collection(collection).dropIndex(name).catch(() => undefined);
    }
  }
}
