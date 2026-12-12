import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { configureApp } from './app';
import { AppModule } from './app.module';
import { ENV, loadDotEnv, type Env } from './config/env';

async function bootstrap() {
  loadDotEnv();
  const app = await NestFactory.create(AppModule);
  const env = app.get<Env>(ENV);
  configureApp(app, env);
  await app.listen(env.PORT);
}

void bootstrap();
