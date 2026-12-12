import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  createHabitRequestSchema,
  updateHabitRequestSchema,
  type HabitListResponse,
  type HabitResponse,
  type UpdateHabitRequest,
} from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import type { z } from 'zod';
import { CurrentUser, ReqAnalytics, type RequestAnalytics } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { HabitsService } from './habits.service';

@Controller('habits')
export class HabitsController {
  constructor(private readonly habits: HabitsService) {}

  @Get()
  async list(@CurrentUser() user: User): Promise<HabitListResponse> {
    return { habits: await this.habits.list(user) };
  }

  @Get(':id')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string): Promise<HabitResponse> {
    return this.habits.get(user, id);
  }

  @Post()
  create(
    @CurrentUser() user: User,
    @Body(new ZodPipe(createHabitRequestSchema)) body: z.output<typeof createHabitRequestSchema>,
    @ReqAnalytics() request: RequestAnalytics,
  ): Promise<HabitResponse> {
    return this.habits.create(user, body, request);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateHabitRequestSchema)) body: UpdateHabitRequest,
  ): Promise<HabitResponse> {
    return this.habits.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  archive(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @ReqAnalytics() request: RequestAnalytics,
  ): Promise<void> {
    return this.habits.archive(user, id, request);
  }
}
