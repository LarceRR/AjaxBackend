import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { CurrentAuth } from '../auth/auth.decorator.js';
import type { AuthContext } from '../auth/auth.decorator.js';
import {
  CreatePermissionDto,
  CreateGroupDto,
  ReplaceIdsDto,
  UpdatePermissionDto,
  UpdateGroupDto,
} from './dto/rbac.dto.js';
import { PermissionsGuard } from './permissions.guard.js';
import { RequirePermissions } from './rbac.decorator.js';
import { RbacService } from './rbac.service.js';

@Controller('rbac')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RbacController {
  constructor(private readonly rbac: RbacService) {}

  @RequirePermissions('rbac.permissions.read')
  @Get('permissions')
  listPermissions(@Query() query: { page?: number; limit?: number; search?: string }) {
    return this.rbac.listPermissions(query);
  }
  @RequirePermissions('rbac.permissions.manage')
  @Post('permissions')
  createPermission(@Body() dto: CreatePermissionDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.createPermission(dto, auth.userId);
  }
  @RequirePermissions('rbac.permissions.read')
  @Get('permissions/:id')
  getPermission(@Param('id') id: string) {
    return this.rbac.getPermission(id);
  }
  @RequirePermissions('rbac.permissions.manage')
  @Patch('permissions/:id')
  updatePermission(@Param('id') id: string, @Body() dto: UpdatePermissionDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.updatePermission(id, dto, auth.userId);
  }
  @RequirePermissions('rbac.permissions.manage')
  @Delete('permissions/:id')
  deletePermission(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.rbac.deletePermission(id, auth.userId);
  }

  @RequirePermissions('rbac.groups.read')
  @Get('groups')
  listGroups(@Query() query: { page?: number; limit?: number; search?: string }) {
    return this.rbac.listGroups(query);
  }
  @RequirePermissions('rbac.groups.manage')
  @Post('groups')
  createGroup(@Body() dto: CreateGroupDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.createGroup(dto, auth.userId);
  }
  @RequirePermissions('rbac.groups.read')
  @Get('groups/:id')
  getGroup(@Param('id') id: string) {
    return this.rbac.getGroup(id);
  }
  @RequirePermissions('rbac.groups.manage')
  @Patch('groups/:id')
  updateGroup(@Param('id') id: string, @Body() dto: UpdateGroupDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.updateGroup(id, dto, auth.userId);
  }
  @RequirePermissions('rbac.groups.manage')
  @Delete('groups/:id')
  deleteGroup(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.rbac.deleteGroup(id, auth.userId);
  }
  @RequirePermissions('rbac.groups.permissions.manage')
  @Put('groups/:groupId/permissions')
  replaceGroupPermissions(@Param('groupId') groupId: string, @Body() dto: ReplaceIdsDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.replaceGroupPermissions(groupId, dto.ids, auth.userId);
  }
  @RequirePermissions('rbac.groups.inheritance.manage')
  @Put('groups/:groupId/parents')
  replaceGroupParents(@Param('groupId') groupId: string, @Body() dto: ReplaceIdsDto, @CurrentAuth() auth: AuthContext) {
    return this.rbac.replaceGroupParents(groupId, dto.ids, auth.userId);
  }

  @RequirePermissions('rbac.audit.read')
  @Get('audit')
  listAudit(@Query() query: { page?: number; limit?: number }) {
    return this.rbac.listAudit(query);
  }
}
