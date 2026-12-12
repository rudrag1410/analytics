import { Injectable } from '@nestjs/common';
import type { UpdateMeRequest } from '@habitloop/contracts';
import type { User } from '@habitloop/db';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  update(user: User, input: UpdateMeRequest): Promise<User> {
    return this.prisma.db.user.update({
      where: { id: user.id },
      data: {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.timezone !== undefined && { timezone: input.timezone }),
        ...(input.analytics_consent !== undefined && { analyticsConsent: input.analytics_consent }),
        ...(input.email_reminders !== undefined && { emailReminders: input.email_reminders }),
      },
    });
  }

  /**
   * Delete the account and everything tied to it, including the first-party analytics copy
   * (docs/ANALYTICS.md §7). GA4 user deletion is manual.
   */
  async delete(user: User): Promise<void> {
    await this.prisma.db.$transaction([
      this.prisma.db.analyticsEvent.deleteMany({ where: { userId: user.id } }),
      this.prisma.db.user.delete({ where: { id: user.id } }),
    ]);
  }
}
