import { Body, Controller, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { CONSENT_COOKIE, parseConsent } from '@habitloop/analytics';
import { ingestRequestSchema, type IngestRequest, type IngestResponse } from '@habitloop/contracts';
import { SkipThrottle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { ZodPipe } from '../../common/zod.pipe';
import { Public } from '../auth/auth.guard';
import { SESSION_COOKIE, SessionsService } from '../auth/sessions.service';
import { AnalyticsService } from './analytics.service';

/** First-party copy of client events (TRACKING_PLAN §8). Same-origin via the /v1 rewrite. */
@Controller('analytics')
@Public()
@UseGuards(ThrottlerGuard)
@SkipThrottle({ auth: true })
export class AnalyticsController {
  constructor(
    private readonly analytics: AnalyticsService,
    private readonly sessions: SessionsService,
  ) {}

  @Post('events')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingest(
    @Body(new ZodPipe(ingestRequestSchema)) body: IngestRequest,
    @Req() req: Request,
  ): Promise<IngestResponse> {
    const cookies = req.cookies as Record<string, string | undefined>;
    const session = await this.sessions.resolve(cookies[SESSION_COOKIE]);
    return this.analytics.ingest(body.events, {
      user: session?.user ?? null,
      consent: parseConsent(cookies[CONSENT_COOKIE]),
    });
  }
}
