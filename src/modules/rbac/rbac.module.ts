import { forwardRef, Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { Permission, PermissionSchema } from './schemas/permission.schema.js';
import { RbacGroup, RbacGroupSchema } from './schemas/group.schema.js';
import { RbacAudit, RbacAuditSchema } from './schemas/audit.schema.js';
import { RbacService } from './rbac.service.js';
import { RbacController } from './rbac.controller.js';
import { UsersRbacController } from './users-rbac.controller.js';
import { PermissionsGuard } from './permissions.guard.js';
import { PermissionResolver } from './permission-resolver.js';
import { AuthModule } from '../auth/auth.module.js';

@Module({
  imports: [
    forwardRef(() => AuthModule),
    MongooseModule.forFeature([
      { name: Permission.name, schema: PermissionSchema },
      { name: RbacGroup.name, schema: RbacGroupSchema },
      { name: RbacAudit.name, schema: RbacAuditSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [RbacController, UsersRbacController],
  providers: [RbacService, PermissionsGuard, PermissionResolver],
  exports: [RbacService, PermissionsGuard],
})
export class RbacModule {}
