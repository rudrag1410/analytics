import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { createPrismaClient, type PrismaClient } from '@habitloop/db';
import { ENV, type Env } from '../../config/env';

/** Thin holder for the Prisma client; inject it and use `.db`. */
@Injectable()
export class PrismaService implements OnApplicationShutdown {
  readonly db: PrismaClient;

  constructor(@Inject(ENV) env: Env) {
    this.db = createPrismaClient(env.DATABASE_URL);
  }

  /** Last shutdown step: background jobs finish first (JobsService.beforeApplicationShutdown). */
  async onApplicationShutdown(): Promise<void> {
    await this.db.$disconnect();
  }
}

/** True for a Prisma unique-constraint violation. */
export function isUniqueViolation(error: unknown): boolean {
  return (error as { code?: string } | null)?.code === 'P2002';
}
