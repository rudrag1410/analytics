import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Res } from '@nestjs/common';
import { updateMeRequestSchema, type MeResponse, type UpdateMeRequest } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import type { Response } from 'express';
import { CurrentUser } from '../../common/request-context';
import { ZodPipe } from '../../common/zod.pipe';
import { SessionsService } from '../auth/sessions.service';
import { toMe } from './user.mapper';
import { UsersService } from './users.service';

@Controller('me')
export class UsersController {
  constructor(
    private readonly users: UsersService,
    private readonly sessions: SessionsService,
  ) {}

  @Get()
  me(@CurrentUser() user: User): MeResponse {
    return toMe(user);
  }

  @Patch()
  async update(
    @CurrentUser() user: User,
    @Body(new ZodPipe(updateMeRequestSchema)) body: UpdateMeRequest,
  ): Promise<MeResponse> {
    return toMe(await this.users.update(user, body));
  }

  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@CurrentUser() user: User, @Res({ passthrough: true }) res: Response) {
    await this.users.delete(user); // sessions cascade
    this.sessions.clearCookie(res);
  }
}
