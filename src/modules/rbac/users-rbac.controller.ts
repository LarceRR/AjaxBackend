import { Body, Controller, Delete, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { CurrentAuth } from '../auth/auth.decorator.js';
import type { AuthContext } from '../auth/auth.decorator.js';
import { OverridePermissionDto, ReplaceUserGroupsDto } from './dto/rbac.dto.js';
import { PermissionsGuard } from './permissions.guard.js';
import { RequirePermissions } from './rbac.decorator.js';
import { RbacService } from './rbac.service.js';

@Controller('users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersRbacController {
  constructor(private readonly rbac: RbacService) {}

  @RequirePermissions('users.list')
  @Get()
  listUsers(@Query() query: { page?: number; limit?: number; search?: string; status?: string }) {
    return this.rbac.listUsers(query);
  }
  @RequirePermissions('users.read')
  @Get(':id')
  getUser(@Param('id') id: string) {
    return this.rbac.getUser(id);
  }
  @RequirePermissions('users.groups.manage')
  @Put(':id/groups')
  replaceGroups(@Param('id') id: string, @Body() dto: ReplaceUserGroupsDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.replaceUserGroups(id, dto.groupIds, auth.userId);
  }
  @RequirePermissions('users.permissions.read')
  @Get(':id/permissions')
  getPermissions(@Param('id') id: string) {
    return this.rbac.findPermissionSources(id);
  }
  @RequirePermissions('users.permissions.manage')
  @Put(':id/permissions/:permissionId/override')
  setOverride(@Param('id') id: string, @Param('permissionId') permissionId: string, @Body() dto: OverridePermissionDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.setPermissionOverride(id, permissionId, dto.effect, dto.reason, auth.userId);
  }
  @RequirePermissions('users.permissions.manage')
  @Delete(':id/permissions/:permissionId/override')
  deleteOverride(@Param('id') id: string, @Param('permissionId') permissionId: string, @CurrentAuth() auth: AuthContext) {
    return this.rbac.deletePermissionOverride(id, permissionId, auth.userId);
  }
}
