import { Controller, Get, Query } from '@nestjs/common';
import {
  adminAnalyticsQuerySchema,
  adminEventsQuerySchema,
  type AdminAnalyticsResponse,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import type { z } from 'zod';
import { CurrentUser } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { Public } from '../auth/auth.guard';
import { AdminService } from './admin.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('analytics')
  analytics(
    @CurrentUser() user: User,
    @Query(new ZodPipe(adminAnalyticsQuerySchema))
    query: z.output<typeof adminAnalyticsQuerySchema>,
  ): Promise<AdminAnalyticsResponse> {
    this.admin.assertAdmin(user);
    return this.admin.analytics(query.days);
  }

  /** Public, for demos: the response carries no user, visitor or session ids. */
  @Public()
  @Get('events')
  events(
    @Query(new ZodPipe(adminEventsQuerySchema))
    query: z.output<typeof adminEventsQuerySchema>,
  ) {
    return this.admin.events(query.name, query.limit);
  }
}
