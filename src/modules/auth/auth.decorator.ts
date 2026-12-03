import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const IS_AUTHENTICATED_KEY = 'isAuthenticated';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const Authenticated = () => SetMetadata(IS_AUTHENTICATED_KEY, true);

export interface AuthContext {
  userId: string;
  sessionId: string;
}
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthContext => {
    const request = context.switchToHttp().getRequest<{ auth?: AuthContext }>();
    return request.auth!;
  },
);
