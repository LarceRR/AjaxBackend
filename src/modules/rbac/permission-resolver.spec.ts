import { describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { resolvePermissionCodes } from './permission-resolver.js';
import type { RbacGroupDocument } from './schemas/group.schema.js';
import type { PermissionDocument } from './schemas/permission.schema.js';

function permission(id: string, code: string, isActive = true) {
  return {
    _id: new Types.ObjectId(id.padEnd(24, '0').slice(0, 24)),
    code,
    isActive,
  } as unknown as PermissionDocument;
}

function group(
  id: string,
  permissionIds: Types.ObjectId[],
  parentGroupIds: Types.ObjectId[] = [],
  isActive = true,
) {
  return {
    _id: new Types.ObjectId(id.padEnd(24, '0').slice(0, 24)),
    permissionIds,
    parentGroupIds,
    isActive,
  } as unknown as RbacGroupDocument;
}

describe('PermissionResolver', () => {
  it('merges inherited permissions and removes duplicates', () => {
    const read = permission('1', 'scenarios.read');
    const execute = permission('2', 'scenarios.execute.any');
    const guest = group('3', [read._id, execute._id]);
    const resident = group('4', [], [guest._id]);
    const administrator = group('5', [read._id], [resident._id]);
    expect(resolvePermissionCodes([guest, resident, administrator], [read, execute], [])).toEqual([
      'scenarios.execute.any',
      'scenarios.read',
    ]);
  });

  it('applies allow and deny overrides, with deny taking priority', () => {
    const read = permission('1', 'users.read');
    const execute = permission('2', 'scenarios.execute.any');
    const guest = group('3', [execute._id]);
    expect(
      resolvePermissionCodes([guest], [read, execute], [
        { permissionId: read._id.toString(), effect: 'allow' },
        { permissionId: execute._id.toString(), effect: 'deny' },
        { permissionId: execute._id.toString(), effect: 'allow' },
      ]),
    ).toEqual(['users.read']);
  });

  it('ignores inactive permissions', () => {
    const inactive = permission('1', 'users.manage', false);
    const guest = group('2', [inactive._id]);
    expect(resolvePermissionCodes([guest], [inactive], [])).toEqual([]);
  });
});
