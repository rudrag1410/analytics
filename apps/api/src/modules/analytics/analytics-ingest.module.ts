import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AnalyticsController } from './analytics.controller';

/** POST /analytics/events. Separate from the global AnalyticsModule, which auth itself depends on. */
@Module({
  imports: [AuthModule],
  controllers: [AnalyticsController],
})
export class AnalyticsIngestModule {}
