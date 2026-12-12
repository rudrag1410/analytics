import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/api-exception';
import { Public } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
@Public()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness: the process is up. */
  @Get()
  live() {
    return { status: 'ok' };
  }

  /** Readiness: the database answers. */
  @Get('ready')
  async ready() {
    try {
      await this.prisma.db.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'ok' };
    } catch {
      throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, 'INTERNAL', 'Database unavailable');
    }
  }
}
