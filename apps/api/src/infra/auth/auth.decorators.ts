import {
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';

export const IS_PUBLIC_KEY = 'isPublic';
export const IS_OPTIONAL_AUTH_KEY = 'isOptionalAuth';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const OptionalAuth = () => SetMetadata(IS_OPTIONAL_AUTH_KEY, true);

export interface AuthSessionData {
  user: {
    id: string;
    email: string;
    name: string;
    role?: string | null;
    isAnonymous?: boolean | null;
    emailVerified?: boolean;
  };
  session: {
    id: string;
    userId: string;
    expiresAt: Date;
  };
}

export interface RequestWithSession extends Request {
  authSession?: AuthSessionData | null;
}

export const Session = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthSessionData | null => {
    const req = ctx.switchToHttp().getRequest<RequestWithSession>();
    return req.authSession ?? null;
  },
);
