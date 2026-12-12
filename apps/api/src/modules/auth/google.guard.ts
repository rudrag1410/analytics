import { Inject, Injectable, type ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiException } from '../../common/api-exception';
import { ENV, isGoogleConfigured, type Env } from '../../config/env';

/**
 * Runs the Passport Google flow. Returns 404 when Google is not configured, and never throws on
 * a failed callback: the controller redirects to /login?error=google instead.
 */
@Injectable()
export class GoogleAuthGuard extends AuthGuard('google') {
  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }

  override canActivate(ctx: ExecutionContext) {
    if (!isGoogleConfigured(this.env)) throw ApiException.notFound('Google sign-in');
    return super.canActivate(ctx);
  }

  override getAuthenticateOptions() {
    return { session: false };
  }

  override handleRequest<T>(_err: unknown, user: T): T {
    return (user || null) as T;
  }
}
