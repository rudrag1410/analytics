import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { isUuid } from '@habitloop/analytics';
import { ANALYTICS_HEADERS } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import type { Request } from 'express';

/** Browser identity forwarded on API calls so server events join it (docs/ANALYTICS.md §8). */
export interface RequestAnalytics {
  anonymousId: string | null;
  sessionId: string | null;
  gaClientId: string | null;
  gaSessionId: string | null;
}

export interface AuthedRequest extends Request {
  user?: User;
  sessionId?: string;
}

function header(req: Request, name: string, pattern: RegExp): string | null {
  const value = req.headers[name];
  return typeof value === 'string' && value.length <= 64 && pattern.test(value) ? value : null;
}

export function readRequestAnalytics(req: Request): RequestAnalytics {
  const anon = req.headers[ANALYTICS_HEADERS.anonymousId];
  return {
    anonymousId: isUuid(anon) ? anon : null,
    sessionId: header(req, ANALYTICS_HEADERS.sessionId, /^[\w-]+$/),
    gaClientId: header(req, ANALYTICS_HEADERS.gaClientId, /^\d+\.\d+$/),
    gaSessionId: header(req, ANALYTICS_HEADERS.gaSessionId, /^\d+$/),
  };
}

export const ReqAnalytics = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestAnalytics =>
    readRequestAnalytics(ctx.switchToHttp().getRequest<Request>()),
);

/** The authenticated user (set by AuthGuard). */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): User => {
  const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
  if (!user) throw new Error('CurrentUser used on a public route');
  return user;
});
