import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { upgradeRequestSchema, type MeResponse, type UpgradeRequest } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { CurrentUser, ReqAnalytics, type RequestAnalytics } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { toMe } from '../users/user.mapper';
import { PlanService } from './plan.service';

@Controller('plan')
export class PlanController {
  constructor(private readonly plan: PlanService) {}

  /** Idempotent: upgrading a Pro account returns it unchanged and tracks nothing. */
  @Post('upgrade')
  @HttpCode(HttpStatus.OK)
  async upgrade(
    @CurrentUser() user: User,
    @Body(new ZodPipe(upgradeRequestSchema)) body: UpgradeRequest,
    @ReqAnalytics() request: RequestAnalytics,
  ): Promise<MeResponse> {
    return toMe(await this.plan.upgrade(user, body.trigger, request));
  }

  @Post('downgrade')
  @HttpCode(HttpStatus.OK)
  async downgrade(
    @CurrentUser() user: User,
    @ReqAnalytics() request: RequestAnalytics,
  ): Promise<MeResponse> {
    return toMe(await this.plan.downgrade(user, request));
  }
}
