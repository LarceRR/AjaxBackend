export async function up(db) {
  await db.collection('rbac_permissions').createIndex({ code: 1 }, { unique: true, name: 'uniq_permission_code' });
  await db.collection('rbac_permissions').createIndex({ isActive: 1 }, { name: 'permission_isActive' });
  await db.collection('rbac_groups').createIndex({ code: 1 }, { unique: true, name: 'uniq_group_code' });
  await db.collection('rbac_groups').createIndex({ isActive: 1 }, { name: 'group_isActive' });
  await db.collection('rbac_groups').createIndex({ permissionIds: 1 }, { name: 'group_permissionIds' });
  await db.collection('rbac_groups').createIndex({ parentGroupIds: 1 }, { name: 'group_parentGroupIds' });
  await db.collection('rbac_audit').createIndex({ createdAt: -1 }, { name: 'audit_createdAt' });
  await db.collection('rbac_audit').createIndex({ actorUserId: 1, createdAt: -1 }, { name: 'audit_actor_createdAt' });
  await db.collection('users').createIndex({ groupIds: 1 }, { name: 'user_groupIds' });
  await db.collection('users').createIndex({ 'permissionOverrides.permissionId': 1 }, { name: 'user_permissionOverrides_permissionId' });
}

export async function down(db) {
  for (const [collection, names] of [
    ['rbac_permissions', ['uniq_permission_code', 'permission_isActive']],
    ['rbac_groups', ['uniq_group_code', 'group_isActive', 'group_permissionIds', 'group_parentGroupIds']],
    ['rbac_audit', ['audit_createdAt', 'audit_actor_createdAt']],
    ['users', ['user_groupIds', 'user_permissionOverrides_permissionId']],
  ]) {
    for (const name of names) await db.collection(collection).dropIndex(name).catch(() => undefined);
  }
}
