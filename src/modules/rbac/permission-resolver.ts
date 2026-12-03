import { Injectable } from '@nestjs/common';
import type { RbacGroupDocument } from './schemas/group.schema.js';
import type { PermissionDocument } from './schemas/permission.schema.js';

export interface EffectivePermissionSource {
  code: string;
  sources: string[];
}

export function resolvePermissionCodes(
  groups: RbacGroupDocument[],
  permissions: PermissionDocument[],
  overrides:
    | {
        permissionId: string;
        effect: 'allow' | 'deny';
      }[]
    | undefined,
): string[] {
  const activePermissionById = new Map(
    permissions
      .filter((permission) => permission.isActive)
      .map((permission) => [permission._id.toString(), permission.code]),
  );
  const permissionIds = new Set<string>();
  const visited = new Set<string>();
  const stack = [...groups];
  const groupById = new Map(groups.map((group) => [group._id.toString(), group]));

  while (stack.length) {
    const group = stack.pop();
    if (!group) continue;
    const groupId = group._id.toString();
    if (visited.has(groupId) || !group.isActive) continue;
    visited.add(groupId);
    for (const permissionId of group.permissionIds)
      permissionIds.add(permissionId.toString());
    for (const parentId of group.parentGroupIds) {
      const parent = groupById.get(parentId.toString());
      if (parent) stack.push(parent);
    }
  }

  const allowed = new Set<string>();
  for (const permissionId of permissionIds) {
    const code = activePermissionById.get(permissionId);
    if (code) allowed.add(code);
  }
  const denied = new Set<string>();
  for (const override of overrides ?? []) {
    const code = activePermissionById.get(override.permissionId);
    if (!code) continue;
    if (override.effect === 'allow') allowed.add(code);
    else denied.add(code);
  }
  for (const code of denied) allowed.delete(code);
  return [...allowed].sort();
}

@Injectable()
export class PermissionResolver {}
