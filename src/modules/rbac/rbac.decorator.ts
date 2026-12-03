import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const IS_AUTHENTICATED_KEY = 'isAuthenticated';
export const PERMISSIONS_KEY = 'requiredPermissions';

export interface PermissionRequirement {
  permissions: string[];
  mode: 'all' | 'any';
}

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Authenticated = () => SetMetadata(IS_AUTHENTICATED_KEY, true);
export const RequirePermissions = (
  ...permissions: string[]
): MethodDecorator & ClassDecorator =>
  SetMetadata(PERMISSIONS_KEY, {
    permissions,
    mode: 'all',
  } satisfies PermissionRequirement);

export const RequireAnyPermissions = (
  ...permissions: string[]
): MethodDecorator & ClassDecorator =>
  SetMetadata(PERMISSIONS_KEY, {
    permissions,
    mode: 'any',
  } satisfies PermissionRequirement);

