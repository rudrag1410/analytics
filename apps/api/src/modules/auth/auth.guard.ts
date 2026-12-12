import {
  HttpStatus,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '../../common/api-exception';
import type { AuthedRequest } from '../../common/request-context';
import { SESSION_COOKIE, SessionsService } from './sessions.service';

const IS_PUBLIC = 'isPublic';
/** Opt a route out of the global session guard. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Global guard: every route needs a valid session cookie unless marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const found = await this.sessions.resolve(req.cookies?.[SESSION_COOKIE]);
    if (!found) {
      throw new ApiException(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Sign in required');
    }
    req.user = found.user;
    req.sessionId = found.sessionId;
    return true;
  }
}
