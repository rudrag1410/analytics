import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ENV, isGoogleConfigured, type Env } from '../../config/env';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import { GoogleAuthGuard } from './google.guard';
import { GoogleStrategy } from './google.strategy';
import { SessionsService } from './sessions.service';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsService,
    GoogleAuthGuard,
    { provide: APP_GUARD, useClass: AuthGuard },
    {
      // Constructing the strategy registers it with Passport; skip it when unconfigured.
      provide: GoogleStrategy,
      inject: [ENV],
      useFactory: (env: Env) => (isGoogleConfigured(env) ? new GoogleStrategy(env) : null),
    },
  ],
  exports: [SessionsService, AuthService],
})
export class AuthModule {}
