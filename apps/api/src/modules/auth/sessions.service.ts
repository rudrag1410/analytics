import { Inject, Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import type { User } from '@habitloop/db';
import type { CookieOptions, Response } from 'express';
import { Clock } from '../../common/clock';
import { ENV, type Env } from '../../config/env';
import { PrismaService } from '../prisma/prisma.service';

export const SESSION_COOKIE = 'hl_session';

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Opaque, DB-backed sessions. The cookie holds a random token; the database stores only
 * its sha256, so a database leak does not leak live sessions. Logout and account deletion revoke
 * instantly.
 */
@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clock: Clock,
    @Inject(ENV) private readonly env: Env,
  ) {}

  private get ttlMs(): number {
    return this.env.SESSION_TTL_DAYS * 86_400_000;
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.env.APP_ENV !== 'local',
      path: '/',
    };
  }

  async create(userId: string, res: Response): Promise<void> {
    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    await this.prisma.db.session.create({
      data: {
        id: hashToken(token),
        userId,
        createdAt: now,
        lastSeenAt: now,
        expiresAt: new Date(now.getTime() + this.ttlMs),
      },
    });
    res.cookie(SESSION_COOKIE, token, { ...this.cookieOptions(), maxAge: this.ttlMs });
  }

  /** Resolve a cookie token to its session and user, or null if missing/expired. */
  async resolve(token: string | undefined): Promise<{ sessionId: string; user: User } | null> {
    if (!token) return null;
    const session = await this.prisma.db.session.findUnique({
      where: { id: hashToken(token) },
      include: { user: true },
    });
    if (!session || session.expiresAt <= this.clock.now()) return null;
    return { sessionId: session.id, user: session.user };
  }

  async destroy(token: string | undefined, res: Response): Promise<void> {
    if (token) await this.prisma.db.session.deleteMany({ where: { id: hashToken(token) } });
    this.clearCookie(res);
  }

  clearCookie(res: Response): void {
    res.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }
}
