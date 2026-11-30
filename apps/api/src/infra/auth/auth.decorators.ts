import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthSessionDto } from '@buywise/dtos/auth';
import type { Request } from 'express';

export const IS_PUBLIC_KEY = 'isPublic';
export const IS_OPTIONAL_AUTH_KEY = 'isOptionalAuth';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

export type RequestWithSession = Request & {
  authSession?: AuthSessionDto | null;
};

export const Session = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthSessionDto | null => {
    const req = ctx.switchToHttp().getRequest<RequestWithSession>();
    return req.authSession ?? null;
  },
);
