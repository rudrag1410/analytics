import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { InMemoryDestination, type Envelope, type EventName } from '@habitloop/analytics';
import type { SignupRequest } from '@habitloop/contracts';
import request from 'supertest';
import { configureApp } from '../src/app';
import { AppModule } from '../src/app.module';
import { Clock } from '../src/common/clock';
import { ENV, type Env } from '../src/config/env';
import { ANALYTICS_DESTINATIONS } from '../src/modules/analytics/analytics.service';
import { PrismaService } from '../src/modules/prisma/prisma.service';

export const START = '2026-12-11T12:00:00.000Z';

export class FakeClock extends Clock {
  current = new Date(START);
  now(): Date {
    return new Date(this.current);
  }
  set(iso: string): void {
    this.current = new Date(iso);
  }
  advanceHours(hours: number): void {
    this.current = new Date(this.current.getTime() + hours * 3_600_000);
  }
  advanceDays(days: number): void {
    this.advanceHours(days * 24);
  }
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;

export async function createTestApp() {
  const clock = new FakeClock();
  const ga4 = new InMemoryDestination('ga4');
  const db = new InMemoryDestination('db');

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(ANALYTICS_DESTINATIONS)
    .useValue([ga4, db])
    .compile();

  const app: INestApplication = moduleRef.createNestApplication({ logger: false });
  configureApp(app, app.get<Env>(ENV));
  await app.init();
  const prisma = app.get(PrismaService).db;

  return {
    app,
    clock,
    prisma,
    dest: { ga4, db },
    /** A client with its own cookie jar (one browser). */
    client: () => request.agent(app.getHttpServer()),
    /** Clean slate between tests. */
    async reset() {
      await prisma.$executeRawUnsafe(
        'TRUNCATE users, sessions, habits, checkins, reminder_logs, analytics_events CASCADE',
      );
      for (const d of [ga4, db]) d.clear();
      clock.set(START);
    },
    close: () => app.close(),
  };
}

let counter = 0;
export function signupBody(overrides: Partial<SignupRequest> = {}): SignupRequest {
  counter += 1;
  return {
    email: `user${counter}@example.com`,
    password: 'a-long-enough-password',
    analytics_consent: true,
    ...overrides,
  };
}

/** Sign up through the API; the returned agent is logged in. */
export async function signedInClient(t: TestApp, overrides: Partial<SignupRequest> = {}) {
  const agent = t.client();
  const res = await agent.post('/v1/auth/signup').send(signupBody(overrides)).expect(201);
  return { agent, user: res.body.user as { id: string; email: string } };
}

export const eventsNamed = <E extends EventName>(d: InMemoryDestination, name: E) =>
  d.events.filter((e): e is Envelope<E> => e.event_name === name);
