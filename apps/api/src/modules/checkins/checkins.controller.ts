import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  checkinRequestSchema,
  localDateSchema,
  type CheckinRequest,
  type CheckinResponse,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { CurrentUser, ReqAnalytics, type RequestAnalytics } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { CheckinsService } from './checkins.service';

@Controller('habits/:habitId/checkins')
export class CheckinsController {
  constructor(private readonly checkins: CheckinsService) {}

  @Post()
  create(
    @CurrentUser() user: User,
    @Param('habitId', ParseUUIDPipe) habitId: string,
    @Body(new ZodPipe(checkinRequestSchema)) body: CheckinRequest,
    @ReqAnalytics() request: RequestAnalytics,
  ): Promise<CheckinResponse> {
    return this.checkins.create(user, habitId, body.date, request);
  }

  @Delete(':date')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: User,
    @Param('habitId', ParseUUIDPipe) habitId: string,
    @Param('date', new ZodPipe(localDateSchema)) date: string,
  ): Promise<void> {
    return this.checkins.remove(user, habitId, date);
  }
}
