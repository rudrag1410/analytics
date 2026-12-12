import { Controller, Get, Header, Query } from '@nestjs/common';
import { insightsQuerySchema, type InsightsResponse } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import type { z } from 'zod';
import { CurrentUser, ReqAnalytics, type RequestAnalytics } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { InsightsService } from './insights.service';

@Controller()
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('insights')
  get(
    @CurrentUser() user: User,
    @Query(new ZodPipe(insightsQuerySchema)) query: z.output<typeof insightsQuerySchema>,
  ): Promise<InsightsResponse> {
    return this.insights.insights(user, query.range);
  }

  @Get('export.csv')
  @Header('content-type', 'text/csv; charset=utf-8')
  @Header('content-disposition', 'attachment; filename="habitloop-checkins.csv"')
  @Header('cache-control', 'no-store')
  export(@CurrentUser() user: User, @ReqAnalytics() request: RequestAnalytics): Promise<string> {
    return this.insights.exportCsv(user, request);
  }
}
