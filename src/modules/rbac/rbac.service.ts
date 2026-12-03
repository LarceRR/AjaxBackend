import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import type { ClientSession, Connection, Model } from 'mongoose';
import { User, UserStatus } from '../users/schemas/user.schema.js';
import { INITIAL_ACL } from './rbac.initial-acl.js';
import { resolvePermissionCodes } from './permission-resolver.js';
import { Permission } from './schemas/permission.schema.js';
import type { PermissionDocument } from './schemas/permission.schema.js';
import { RbacGroup } from './schemas/group.schema.js';
import type { RbacGroupDocument } from './schemas/group.schema.js';
import { RbacAudit } from './schemas/audit.schema.js';

@Injectable()
export class RbacService implements OnModuleInit {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(Permission.name)
    private readonly permissions: Model<Permission>,
    @InjectModel(RbacGroup.name)
    private readonly groups: Model<RbacGroup>,
    @InjectModel(RbacAudit.name)
    private readonly auditModel: Model<RbacAudit>,
    @InjectModel(User.name)
    private readonly users: Model<User>,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.syncInitialAcl();
  }

  async syncInitialAcl(): Promise<void> {
    await this.connection.transaction(async (session) => {
      const newlyCreatedCodes = new Set<string>();
      for (const seed of INITIAL_ACL.groups) {
        const exists = await this.groups.findOne({ code: seed.code }).session(session);
        if (!exists) newlyCreatedCodes.add(seed.code);
        await this.groups.findOneAndUpdate(
          { code: seed.code },
          {
            $setOnInsert: {
              code: seed.code,
              name: seed.name,
              description: '',
              permissionIds: [],
              parentGroupIds: [],
              isSystem: true,
              isActive: true,
            },
          },
          { upsert: true, returnDocument: 'after', session, setDefaultsOnInsert: true },
        );
      }
      for (const seed of INITIAL_ACL.groups) {
        if (!newlyCreatedCodes.has(seed.code)) continue;
        const group = await this.groups.findOne({ code: seed.code }).session(session);
        if (!group) continue;
        const parents = await this.groups
          .find({ code: { $in: seed.parentCodes } })
          .session(session);
        await this.groups.updateOne(
          { _id: group._id },
          { $set: { parentGroupIds: parents.map((parent) => parent._id) } },
          { session },
        );
      }
      const guest = await this.groups.findOne({ code: 'guest' }).session(session);
      await this.users.updateMany(
        { $or: [{ groupIds: { $exists: false } }, { groupIds: { $size: 0 } }] },
        { $set: { groupIds: guest ? [guest._id] : [] } },
        { session },
      );
    });
  }

  async resolveUserPermissionCodes(userId: string): Promise<string[]> {
    const user = await this.users.findById(userId).exec();
    if (!user || user.status !== UserStatus.ACTIVE) return [];
    const activeGroups = await this.groups
      .find({
        _id: { $in: (user.groupIds ?? []).map((id) => id.toString()) },
        isActive: true,
      })
      .exec();
    const allGroups = await this.groups.find({ isActive: true }).exec();
    const permissionIds = new Set<string>();
    for (const group of activeGroups)
      for (const id of group.permissionIds) permissionIds.add(id.toString());
    for (const override of user.permissionOverrides ?? []) {
      permissionIds.add(override.permissionId);
    }
    const allReferencedPermissions = await this.permissions
      .find({ _id: { $in: [...permissionIds] } })
      .exec();
    return resolvePermissionCodes(
      allGroups,
      allReferencedPermissions,
      user.permissionOverrides,
    );
  }

  async findPermissionSources(userId: string) {
    const codes = await this.resolveUserPermissionCodes(userId);
    const user = await this.users.findById(userId).exec();
    if (!user) throw new NotFoundException('User not found');
    const activeGroups = await this.groups
      .find({ _id: { $in: user.groupIds ?? [] }, isActive: true })
      .exec();
    const allGroups = await this.groups.find({ isActive: true }).exec();
    const permissions = await this.permissions.find({ isActive: true }).exec();
    const permissionByCode = new Map(
      permissions.map((permission) => [permission.code, permission]),
    );
    return codes.map((code) => {
      const permission = permissionByCode.get(code);
      const sources: string[] = [];
      if (permission) {
        for (const override of user.permissionOverrides ?? []) {
          if (override.permissionId === permission._id.toString())
            sources.push(`override:${override.effect}`);
        }
        const visited = new Set<string>();
        const stack = [...activeGroups];
        while (stack.length) {
          const group = stack.pop();
          if (!group) continue;
          const id = group._id.toString();
          if (visited.has(id)) continue;
          visited.add(id);
          if (
            group.permissionIds.some(
              (permissionId) =>
                permissionId.toString() === permission._id.toString(),
            )
          )
            sources.push(`group:${group.code}`);
          for (const parentId of group.parentGroupIds) {
            const parent = allGroups.find(
              (candidate) => candidate._id.toString() === parentId.toString(),
            );
            if (parent) stack.push(parent);
          }
        }
      }
      return { code, sources };
    });
  }

  async audit(
    actorUserId: string | undefined,
    action: string,
    objectType: string,
    objectId: string,
    previous: unknown,
    next: unknown,
    reason?: string,
    requestId?: string,
  ): Promise<void> {
    await this.auditModel.create({
      actorUserId: actorUserId ? new Types.ObjectId(actorUserId) : undefined,
      action,
      objectType,
      objectId,
      previous,
      next,
      reason,
      requestId,
    });
  }

  async bootstrapAdministrator(userId: string): Promise<{ success: true }> {
    if (!(await this.groups.countDocuments({ code: 'administrator' })))
      throw new ConflictException('Initial ACL has not been synchronized');
    return this.connection.transaction(async (session) => {
      const marker = await this.connection
        .collection('rbac_bootstrap')
        .findOne({}, { session });
      if (marker) throw new ConflictException('RBAC bootstrap has already been executed');
      const user = await this.users
        .findOne({ _id: new Types.ObjectId(userId), status: UserStatus.ACTIVE })
        .session(session);
      if (!user) throw new NotFoundException('Active user not found');

      const codes = [
        'rbac.permissions.read','rbac.permissions.manage',
        'rbac.groups.read','rbac.groups.manage','rbac.groups.permissions.manage','rbac.groups.inheritance.manage',
        'users.list','users.read','users.groups.manage','users.permissions.read','users.permissions.manage',
        'rbac.audit.read',
      ];
      const permissionIds: Types.ObjectId[] = [];
      for (const code of codes) {
        const permission = await this.permissions.findOneAndUpdate(
          { code },
          {
            $setOnInsert: {
              code,
              name: code,
              description: `Bootstrap permission ${code}`,
              isActive: true,
            },
          },
          { upsert: true, returnDocument: 'after', session, setDefaultsOnInsert: true },
        );
        permissionIds.push(permission._id);
      }
      const administrator = await this.groups
        .findOne({ code: 'administrator', isSystem: true })
        .session(session);
      if (!administrator) throw new NotFoundException('Administrator group not found');
      await this.groups.updateOne(
        { _id: administrator._id },
        { $set: { permissionIds } },
        { session },
      );
      await this.users.updateOne(
        { _id: user._id },
        { $addToSet: { groupIds: administrator._id } },
        { session },
      );
      await this.auditModel.create(
        [{
          actorUserId: user._id,
          action: 'rbac.bootstrap',
          objectType: 'system',
          objectId: 'rbac',
          previous: null,
          next: { bootstrapUserId: user._id.toString() },
        }],
        { session },
      );
      await this.connection
        .collection('rbac_bootstrap')
        .insertOne({ executedAt: new Date(), userId: user._id }, { session });
      return { success: true };
    });
  }

  async assertNoCycle(
    groupId: string,
    parentIds: string[],
    session: ClientSession,
  ): Promise<void> {
    const target = new Types.ObjectId(groupId);
    const parentObjectIds = [...new Set(parentIds)].map((id) => new Types.ObjectId(id));
    if (parentObjectIds.some((id) => id.equals(target)))
      throw new BadRequestException('A group cannot inherit from itself');
    const parents = await this.groups
      .find({ _id: { $in: parentObjectIds } })
      .session(session)
      .exec();
    if (parents.length !== parentObjectIds.length)
      throw new NotFoundException('One or more parent groups do not exist');

    const all = await this.groups.find({}).session(session).exec();
    const graph = new Map(all.map((group) => [group._id.toString(), group.parentGroupIds.map((id) => id.toString())]));
    graph.set(groupId, parentIds);
    const visited = new Set<string>();
    const stack: Array<{ id: string; path: Set<string> }> = [{ id: groupId, path: new Set([groupId]) }];
    while (stack.length) {
      const current = stack.pop();
      if (!current) continue;
      if (visited.has(current.id)) continue;
      visited.add(current.id);
      for (const parentId of graph.get(current.id) ?? []) {
        if (current.path.has(parentId))
          throw new BadRequestException('Changing parents would create a group inheritance cycle');
        const nextPath = new Set(current.path);
        nextPath.add(parentId);
        stack.push({ id: parentId, path: nextPath });
      }
    }
  }

  async replaceGroupParents(
    groupId: string,
    parentIds: string[],
    actorUserId?: string,
  ) {
    return this.connection.transaction(async (session) => {
      const group = await this.groups.findById(groupId).session(session);
      if (!group) throw new NotFoundException('Group not found');
      if (group.isSystem)
        throw new ConflictException('System group inheritance is managed by initial ACL');
      await this.assertNoCycle(groupId, parentIds, session);
      const previous = [...group.parentGroupIds];
      group.parentGroupIds = [...new Set(parentIds)].map((id) => new Types.ObjectId(id));
      await group.save({ session });
      await this.audit(actorUserId, 'rbac.groups.inheritance.update', 'group', groupId, previous.map(String), group.parentGroupIds.map(String));
      return this.serializeGroup(group);
    });
  }

  async listPermissions(query: { page?: number; limit?: number; search?: string }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const filter: Record<string, unknown> = {};
    if (query.search)
      filter.$or = [
        { code: { $regex: query.search, $options: 'i' } },
        { name: { $regex: query.search, $options: 'i' } },
      ];
    const [items, total] = await Promise.all([
      this.permissions.find(filter).sort({ code: 1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.permissions.countDocuments(filter),
    ]);
    return { items: items.map((item) => this.serializePermission(item)), total, page, limit };
  }

  async getPermission(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Permission not found');
    const permission = await this.permissions.findById(id).exec();
    if (!permission) throw new NotFoundException('Permission not found');
    return this.serializePermission(permission);
  }

  async createPermission(dto: { code: string; name: string; description: string; isActive?: boolean }, actorUserId?: string) {
    const existing = await this.permissions.findOne({ code: dto.code.toLowerCase() }).exec();
    if (existing) throw new ConflictException('Permission code already exists');
    const permission = await this.permissions.create({
      ...dto,
      code: dto.code.toLowerCase(),
      isActive: dto.isActive ?? true,
    });
    await this.audit(actorUserId, 'rbac.permissions.create', 'permission', permission._id.toString(), null, this.serializePermission(permission));
    return this.serializePermission(permission);
  }

  async updatePermission(id: string, dto: { name?: string; description?: string; isActive?: boolean }, actorUserId?: string) {
    const permission = await this.permissions.findById(id).exec();
    if (!permission) throw new NotFoundException('Permission not found');
    const previous = this.serializePermission(permission);
    Object.assign(permission, dto);
    await permission.save();
    await this.audit(actorUserId, 'rbac.permissions.update', 'permission', id, previous, this.serializePermission(permission));
    return this.serializePermission(permission);
  }

  async deletePermission(id: string, actorUserId?: string) {
    const permission = await this.permissions.findById(id).exec();
    if (!permission) throw new NotFoundException('Permission not found');
    const [groupCount, userCount] = await Promise.all([
      this.groups.countDocuments({ permissionIds: permission._id }),
      this.users.countDocuments({ 'permissionOverrides.permissionId': id }),
    ]);
    if (groupCount || userCount)
      throw new ConflictException('Permission is in use; deactivate it instead');
    const previous = this.serializePermission(permission);
    await this.permissions.deleteOne({ _id: permission._id });
    await this.audit(actorUserId, 'rbac.permissions.delete', 'permission', id, previous, null);
    return { deleted: true };
  }

  async listGroups(query: { page?: number; limit?: number; search?: string }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const filter: Record<string, unknown> = {};
    if (query.search)
      filter.$or = [
        { code: { $regex: query.search, $options: 'i' } },
        { name: { $regex: query.search, $options: 'i' } },
      ];
    const [items, total] = await Promise.all([
      this.groups.find(filter).sort({ code: 1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.groups.countDocuments(filter),
    ]);
    return { items: items.map((item) => this.serializeGroup(item)), total, page, limit };
  }

  async getGroup(id: string) {
    const group = await this.groups.findById(id).exec();
    if (!group) throw new NotFoundException('Group not found');
    return this.serializeGroup(group);
  }

  async createGroup(dto: { code: string; name: string; description?: string; isActive?: boolean; permissionIds?: string[]; parentGroupIds?: string[] }, actorUserId?: string) {
    if (await this.groups.findOne({ code: dto.code.toLowerCase() }).exec())
      throw new ConflictException('Group code already exists');
    const permissionIds = await this.validatePermissionIds(dto.permissionIds ?? []);
    await this.validateGroupIds(dto.parentGroupIds ?? []);
    const group = await this.groups.create({
      code: dto.code.toLowerCase(),
      name: dto.name,
      description: dto.description ?? '',
      permissionIds,
      parentGroupIds: (dto.parentGroupIds ?? []).map((id) => new Types.ObjectId(id)),
      isSystem: false,
      isActive: dto.isActive ?? true,
    });
    await this.audit(actorUserId, 'rbac.groups.create', 'group', group._id.toString(), null, this.serializeGroup(group));
    return this.serializeGroup(group);
  }

  async updateGroup(id: string, dto: { name?: string; description?: string; isActive?: boolean }, actorUserId?: string) {
    const group = await this.groups.findById(id).exec();
    if (!group) throw new NotFoundException('Group not found');
    if (group.isSystem && group.code === 'administrator' && dto.isActive === false) {
      throw new ConflictException('The system administrator group cannot be deactivated');
    }
    const previous = this.serializeGroup(group);
    Object.assign(group, dto);
    await group.save();
    await this.audit(actorUserId, 'rbac.groups.update', 'group', id, previous, this.serializeGroup(group));
    return this.serializeGroup(group);
  }

  async deleteGroup(id: string, actorUserId?: string) {
    const group = await this.groups.findById(id).exec();
    if (!group) throw new NotFoundException('Group not found');
    if (group.isSystem) throw new ConflictException('System groups cannot be deleted');
    const [userCount, childCount] = await Promise.all([
      this.users.countDocuments({ groupIds: group._id }),
      this.groups.countDocuments({ parentGroupIds: group._id }),
    ]);
    if (userCount || childCount)
      throw new ConflictException('Group is in use or has dependent groups');
    const previous = this.serializeGroup(group);
    await this.groups.deleteOne({ _id: group._id });
    await this.audit(actorUserId, 'rbac.groups.delete', 'group', id, previous, null);
    return { deleted: true };
  }

  async replaceGroupPermissions(groupId: string, ids: string[], actorUserId?: string) {
    const group = await this.groups.findById(groupId).exec();
    if (!group) throw new NotFoundException('Group not found');
    const previous = [...group.permissionIds];
    group.permissionIds = await this.validatePermissionIds(ids);
    await group.save();
    await this.audit(actorUserId, 'rbac.groups.permissions.update', 'group', groupId, previous.map(String), group.permissionIds.map(String));
    return this.serializeGroup(group);
  }

  async validatePermissionIds(ids: string[]) {
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Duplicate permission IDs are not allowed');
    const objectIds = ids.map((id) => {
      if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid permission ID');
      return new Types.ObjectId(id);
    });
    const permissions = await this.permissions.find({ _id: { $in: objectIds }, isActive: true }).exec();
    if (permissions.length !== objectIds.length)
      throw new BadRequestException('Every permission must exist and be active');
    return objectIds;
  }

  async validateGroupIds(ids: string[]) {
    if (new Set(ids).size !== ids.length) throw new BadRequestException('Duplicate group IDs are not allowed');
    const objectIds = ids.map((id) => {
      if (!Types.ObjectId.isValid(id)) throw new BadRequestException('Invalid group ID');
      return new Types.ObjectId(id);
    });
    const groups = await this.groups.find({ _id: { $in: objectIds }, isActive: true }).exec();
    if (groups.length !== objectIds.length)
      throw new BadRequestException('Every parent group must exist and be active');
    return objectIds;
  }

  async listUsers(query: { page?: number; limit?: number; search?: string; status?: string }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const filter: Record<string, unknown> = {};
    if (query.search)
      filter.$or = [
        { username: { $regex: query.search, $options: 'i' } },
        { displayName: { $regex: query.search, $options: 'i' } },
      ];
    if (query.status) filter.status = query.status;
    const [items, total] = await Promise.all([
      this.users.find(filter, { passwordHash: 0 }).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.users.countDocuments(filter),
    ]);
    return {
      items: items.map((user) => ({
        id: user._id.toString(),
        username: user.username,
        displayName: user.displayName,
        email: user.email,
        status: user.status,
        groupIds: (user.groupIds ?? []).map((id) => id.toString()),
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      })),
      total,
      page,
      limit,
    };
  }

  async getUser(id: string) {
    const user = await this.users.findById(id).exec();
    if (!user) throw new NotFoundException('User not found');
    return {
      id: user._id.toString(),
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      status: user.status,
      groupIds: (user.groupIds ?? []).map((groupId) => groupId.toString()),
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async getAuthenticatedMe(userId: string) {
    const user = await this.users.findById(userId).exec();
    if (!user) throw new NotFoundException('User not found');
    if (user.status !== UserStatus.ACTIVE)
      throw new NotFoundException('User is not active');
    const groups = await this.groups
      .find({ _id: { $in: user.groupIds ?? [] }, isActive: true })
      .sort({ code: 1 })
      .exec();
    const permissions = await this.resolveUserPermissionCodes(userId);
    return {
      id: user._id.toString(),
      username: user.username,
      displayName: user.displayName,
      email: user.email,
      status: user.status,
      createdAt: user.createdAt,
      groups: groups.map((group) => ({
        id: group._id.toString(),
        code: group.code,
        name: group.name,
      })),
      permissions,
    };
  }

  async assignGuestToNewUser(userId: string): Promise<void> {
    const guest = await this.groups.findOne({ code: 'guest', isActive: true }).exec();
    if (!guest) return;
    await this.users.updateOne(
      { _id: new Types.ObjectId(userId), $or: [{ groupIds: { $exists: false } }, { groupIds: { $size: 0 } }] },
      { $set: { groupIds: [guest._id] } },
    );
  }

  async replaceUserGroups(userId: string, groupIds: string[], actorUserId?: string) {
    if (actorUserId && actorUserId === userId)
      throw new ForbiddenException('Users cannot change their own group assignments');
    const user = await this.users.findById(userId).exec();
    if (!user) throw new NotFoundException('User not found');
    const objectIds = await this.validateGroupIds(groupIds);
    const administrator = await this.groups.findOne({ code: 'administrator', isSystem: true }).exec();
    if (
      administrator &&
      (user.groupIds ?? []).some((id) => id.toString() === administrator._id.toString()) &&
      !objectIds.some((id) => id.toString() === administrator._id.toString())
    ) {
      const activeAdministrators = await this.users.countDocuments({
        status: UserStatus.ACTIVE,
        groupIds: administrator._id,
        _id: { $ne: user._id },
      });
      if (activeAdministrators === 0)
        throw new ConflictException('Cannot remove the last active administrator');
    }
    const previous = (user.groupIds ?? []).map((id) => id.toString());
    await this.users.updateOne(
      { _id: user._id },
      { $set: { groupIds: objectIds } },
    );
    await this.audit(actorUserId, 'rbac.users.groups.update', 'user', userId, { groupIds: previous }, { groupIds: groupIds });
    return this.getUser(userId);
  }

  async setPermissionOverride(
    userId: string,
    permissionId: string,
    effect: 'allow' | 'deny',
    reason: string | undefined,
    actorUserId?: string,
  ) {
    if (actorUserId && actorUserId === userId && effect === 'allow')
      throw new ForbiddenException('Users cannot grant themselves a personal allow override');
    const user = await this.users.findById(userId).exec();
    if (!user) throw new NotFoundException('User not found');
    if (!Types.ObjectId.isValid(permissionId))
      throw new BadRequestException('Invalid permission ID');
    const permission = await this.permissions.findById(permissionId).exec();
    if (!permission) throw new NotFoundException('Permission not found');
    if (!permission.isActive) throw new BadRequestException('Permission is inactive');
    const now = new Date();
    const overrides = (user.permissionOverrides ?? []).filter(
      (override) => override.permissionId !== permissionId,
    );
    overrides.push({
      permissionId,
      effect,
      grantedBy: actorUserId ?? 'system',
      reason,
      createdAt: now,
      updatedAt: now,
    });
    await this.users.updateOne(
      { _id: user._id },
      { $set: { permissionOverrides: overrides } },
    );
    await this.audit(actorUserId, 'rbac.users.permissions.override.update', 'permissionOverride', `${userId}:${permissionId}`, null, { userId, permissionId, effect, reason });
    return { permissionId, effect, reason };
  }

  async deletePermissionOverride(userId: string, permissionId: string, actorUserId?: string) {
    const user = await this.users.findById(userId).exec();
    if (!user) throw new NotFoundException('User not found');
    const overrides = (user.permissionOverrides ?? []).filter(
      (override) => override.permissionId !== permissionId,
    );
    await this.users.updateOne(
      { _id: user._id },
      { $set: { permissionOverrides: overrides } },
    );
    await this.audit(actorUserId, 'rbac.users.permissions.override.delete', 'permissionOverride', `${userId}:${permissionId}`, { permissionId }, null);
    return { deleted: true };
  }

  async listAudit(query: { page?: number; limit?: number }) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const [items, total] = await Promise.all([
      this.auditModel.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.auditModel.countDocuments(),
    ]);
    return {
      items: items.map((item) => ({
        id: item._id.toString(),
        actorUserId: item.actorUserId?.toString(),
        action: item.action,
        objectType: item.objectType,
        objectId: item.objectId,
        previous: item.previous,
        next: item.next,
        reason: item.reason,
        requestId: item.requestId,
        createdAt: item.createdAt,
      })),
      total,
      page,
      limit,
    };
  }

  serializePermission(permission: PermissionDocument) {
    return {
      id: permission._id.toString(),
      code: permission.code,
      name: permission.name,
      description: permission.description,
      isActive: permission.isActive,
      createdAt: permission.createdAt,
      updatedAt: permission.updatedAt,
    };
  }

  serializeGroup(group: RbacGroupDocument) {
    return {
      id: group._id.toString(),
      code: group.code,
      name: group.name,
      description: group.description,
      permissionIds: group.permissionIds.map((id) => id.toString()),
      parentGroupIds: group.parentGroupIds.map((id) => id.toString()),
      isSystem: group.isSystem,
      isActive: group.isActive,
      createdAt: group.createdAt,
      updatedAt: group.updatedAt,
    };
  }
}
