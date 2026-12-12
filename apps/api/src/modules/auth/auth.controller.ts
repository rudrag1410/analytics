import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import {
  loginRequestSchema,
  signupRequestSchema,
  type AuthProvidersResponse,
  type AuthResponse,
  type LoginRequest,
} from '@habitloop/contracts';
import type { Request, Response } from 'express';
import type { z } from 'zod';
import { ReqAnalytics, type RequestAnalytics } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { ENV, isGoogleConfigured, type Env } from '../../config/env';
import { toMe } from '../users/user.mapper';
import { Public } from './auth.guard';
import { AuthService, GoogleSignInError } from './auth.service';
import { GoogleAuthGuard } from './google.guard';
import type { GoogleProfile } from './google.strategy';
import { SESSION_COOKIE, SessionsService } from './sessions.service';

@Controller('auth')
@Public()
@UseGuards(ThrottlerGuard)
@SkipThrottle({ ingest: true })
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('providers')
  providers(): AuthProvidersResponse {
    return { google: isGoogleConfigured(this.env) };
  }

  @Post('signup')
  async signup(
    @Body(new ZodPipe(signupRequestSchema)) body: z.output<typeof signupRequestSchema>,
    @ReqAnalytics() request: RequestAnalytics,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return { user: toMe(await this.auth.signup(body, request, res)) };
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodPipe(loginRequestSchema)) body: LoginRequest,
    @ReqAnalytics() request: RequestAnalytics,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    return { user: toMe(await this.auth.login(body, request, res)) };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.sessions.destroy(req.cookies?.[SESSION_COOKIE], res);
  }

  /** Redirects to Google (handled entirely by the guard). */
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  google(): void {}

  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(
    @Req() req: Request & { user?: GoogleProfile | null },
    @ReqAnalytics() request: RequestAnalytics,
    @Res() res: Response,
  ): Promise<void> {
    const web = this.env.WEB_ORIGIN;
    if (!req.user) return res.redirect(`${web}/login?error=google`);
    try {
      const { user, isNew } = await this.auth.googleSignIn(req.user, req, request, res);
      res.redirect(`${web}${isNew || !user.onboardedAt ? '/onboarding' : '/dashboard'}`);
    } catch (error) {
      if (error instanceof GoogleSignInError) return res.redirect(`${web}/login?error=google`);
      throw error;
    }
  }
}
