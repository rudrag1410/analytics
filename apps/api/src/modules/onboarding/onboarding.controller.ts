import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  completeOnboardingRequestSchema,
  type CompleteOnboardingRequest,
  type MeResponse,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { CurrentUser, ReqAnalytics, type RequestAnalytics } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { toMe } from '../users/user.mapper';
import { OnboardingService } from './onboarding.service';

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly onboarding: OnboardingService) {}

  @Post('complete')
  @HttpCode(HttpStatus.OK)
  async complete(
    @CurrentUser() user: User,
    @Body(new ZodPipe(completeOnboardingRequestSchema)) body: CompleteOnboardingRequest,
    @ReqAnalytics() request: RequestAnalytics,
  ): Promise<MeResponse> {
    return toMe(await this.onboarding.complete(user, body, request));
  }
}
