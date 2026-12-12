import { Module } from '@nestjs/common';
import { RateLimitModule } from './common/rate-limit.module';
import { ConfigModule } from './config/config.module';
import { JobsModule } from './jobs/jobs.module';
import { AdminModule } from './modules/admin/admin.module';
import { AnalyticsIngestModule } from './modules/analytics/analytics-ingest.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuthModule } from './modules/auth/auth.module';
import { CheckinsModule } from './modules/checkins/checkins.module';
import { HabitsModule } from './modules/habits/habits.module';
import { HealthModule } from './modules/health/health.module';
import { InsightsModule } from './modules/insights/insights.module';
import { OnboardingModule } from './modules/onboarding/onboarding.module';
import { PlanModule } from './modules/plan/plan.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { RemindersModule } from './modules/reminders/reminders.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  imports: [
    ConfigModule,
    RateLimitModule,
    PrismaModule,
    AnalyticsModule,
    AuthModule,
    UsersModule,
    HabitsModule,
    CheckinsModule,
    OnboardingModule,
    PlanModule,
    InsightsModule,
    RemindersModule,
    AdminModule,
    HealthModule,
    AnalyticsIngestModule,
    JobsModule,
  ],
})
export class AppModule {}
