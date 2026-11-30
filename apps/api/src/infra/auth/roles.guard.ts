import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { UserRole } from '@buywise/dtos';
import { ROLES_KEY, type RequestWithSession } from './auth.decorators.js';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithSession>();
    const session = request.authSession;
    if (!session) {
      throw new UnauthorizedException('Authentication required');
    }

    const rawRole = session.user.role ?? 'user';
    const userRoles = rawRole
      .split(',')
      .map((r) => r.trim())
      .filter(Boolean);

    // 'admin' satisfies 'editor' routes per API_SPEC.md §1
    const hasAccess =
      userRoles.includes('admin') ||
      requiredRoles.some((role) => userRoles.includes(role));

    if (!hasAccess) {
      throw new ForbiddenException('Insufficient permissions');
    }

    return true;
  }
}
