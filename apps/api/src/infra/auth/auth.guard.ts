import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { fromNodeHeaders } from 'better-auth/node';
import {
  type AuthSessionData,
  IS_OPTIONAL_AUTH_KEY,
  IS_PUBLIC_KEY,
  type RequestWithSession,
} from './auth.decorators.js';
import { AUTH_INSTANCE, type AuthInstance } from './auth.instance.js';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(AUTH_INSTANCE) private readonly auth: AuthInstance,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const isOptional = this.reflector.getAllAndOverride<boolean>(
      IS_OPTIONAL_AUTH_KEY,
      [context.getHandler(), context.getClass()],
    );

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const session = (await this.auth.api
      .getSession({ headers: fromNodeHeaders(request.headers) })
      .catch(() => null)) as AuthSessionData | null;

    if (!session) {
      if (isOptional) {
        request.authSession = null;
        return true;
      }
      throw new UnauthorizedException('Authentication required');
    }

    request.authSession = session;
    return true;
  }
}
