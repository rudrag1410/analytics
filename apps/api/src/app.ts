import type { INestApplication } from '@nestjs/common';
import { API_PREFIX, ANALYTICS_HEADERS } from '@habitloop/contracts';
import cookieParser from 'cookie-parser';
import { ErrorFilter } from './common/error.filter';
import type { Env } from './config/env';

/** Shared app wiring for main.ts and integration tests. */
export function configureApp(app: INestApplication, env: Env): INestApplication {
  app.setGlobalPrefix(API_PREFIX.slice(1));
  app.use(cookieParser());
  // Behind the web app's /v1 rewrite every request comes from the Next server: trust its
  // X-Forwarded-For so per-IP rate limits see the real client.
  (app.getHttpAdapter().getInstance() as { set(k: string, v: unknown): void }).set(
    'trust proxy',
    env.TRUST_PROXY === 'true' ? true : env.TRUST_PROXY === 'false' ? false : env.TRUST_PROXY,
  );
  app.useGlobalFilters(new ErrorFilter());
  app.enableCors({
    origin: env.WEB_ORIGIN,
    credentials: true,
    allowedHeaders: ['content-type', ...Object.values(ANALYTICS_HEADERS)],
  });
  app.enableShutdownHooks();
  return app;
}
