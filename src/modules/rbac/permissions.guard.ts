import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthContext } from '../auth/auth.decorator.js';
import { IS_PUBLIC_KEY, IS_AUTHENTICATED_KEY, PERMISSIONS_KEY } from './rbac.decorator.js';
import type { PermissionRequirement } from './rbac.decorator.js';
import { RbacService } from './rbac.service.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{
      auth?: AuthContext;
    }>();
    if (!request.auth) throw new UnauthorizedException('Unauthorized');

    const requirement = this.reflector.getAllAndOverride<
      PermissionRequirement | undefined
    >(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
    const authenticated = this.reflector.getAllAndOverride<boolean>(
      IS_AUTHENTICATED_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requirement) {
      const effective = await this.rbac.resolveUserPermissionCodes(
        request.auth.userId,
      );
      const granted = new Set(effective);
      const allowed =
        requirement.mode === 'any'
          ? requirement.permissions.some((permission) => granted.has(permission))
          : requirement.permissions.every((permission) => granted.has(permission));
      if (!allowed) throw new ForbiddenException('Insufficient permissions');
      return true;
    }
    if (authenticated) return true;
    throw new ForbiddenException('Endpoint access policy is not defined');
  }
}
