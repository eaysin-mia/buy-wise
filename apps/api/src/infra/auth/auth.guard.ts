import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@buywise/dtos';
import { AuthSessionSchema } from '@buywise/dtos/auth';
import { fromNodeHeaders } from 'better-auth/node';
import {
  IS_OPTIONAL_AUTH_KEY,
  IS_PUBLIC_KEY,
  ROLES_KEY,
  type RequestWithSession,
} from './auth.decorators.js';
import { AUTH_INSTANCE, type AuthInstance } from './auth.instance.js';

function isBanActive(
  banned: boolean | null | undefined,
  banExpires: string | Date | null | undefined,
): boolean {
  if (!banned) return false;
  if (!banExpires) return true;
  const expiresMs =
    banExpires instanceof Date ? banExpires.getTime() : Date.parse(banExpires);
  return Number.isNaN(expiresMs) || expiresMs > Date.now();
}

@Injectable()
export class AuthGuard implements CanActivate {
  private readonly logger = new Logger(AuthGuard.name);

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
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiresPrivilegedRoles = Boolean(
      requiredRoles && requiredRoles.length > 0,
    );

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const rawSession: unknown = await this.auth.api
      .getSession({
        headers: fromNodeHeaders(request.headers),
        ...(requiresPrivilegedRoles
          ? { query: { disableCookieCache: true } }
          : {}),
      })
      .catch(() => null);

    const parsed = AuthSessionSchema.safeParse(rawSession);

    if (!parsed.success) {
      if (rawSession !== null && rawSession !== undefined) {
        this.logger.warn(
          'Better Auth returned a session object that failed AuthSessionSchema validation',
        );
      }
      if (isOptional) {
        request.authSession = null;
        return true;
      }
      throw new UnauthorizedException('Authentication required');
    }

    if (isBanActive(parsed.data.user.banned, parsed.data.user.banExpires)) {
      throw new ForbiddenException('Account is banned');
    }

    request.authSession = parsed.data;
    return true;
  }
}
