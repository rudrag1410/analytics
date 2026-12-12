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

  @Get('events')
  events(
    @CurrentUser() user: User,
    @Query(new ZodPipe(adminEventsQuerySchema))
    query: z.output<typeof adminEventsQuerySchema>,
  ) {
    this.admin.assertAdmin(user);
    return this.admin.events(query.name, query.limit);
  }
}
