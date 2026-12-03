import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._:-]{1,128}$/;

export function getRequestId(request: Request): string | undefined {
  const header = request.headers['x-request-id'];
  if (typeof header === 'string' && SAFE_REQUEST_ID_RE.test(header)) {
    return header;
  }
  return undefined;
}

/**
 * Assign or preserve a safe `x-request-id` correlation header on every HTTP
 * request and echo it on the response before route/filter handling runs.
 */
export function requestIdMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const incoming = request.header('x-request-id')?.trim();
  const requestId =
    incoming && SAFE_REQUEST_ID_RE.test(incoming) ? incoming : randomUUID();
  request.headers['x-request-id'] = requestId;
  response.setHeader('x-request-id', requestId);
  next();
}
