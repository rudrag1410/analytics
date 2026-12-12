import { Global, Module } from '@nestjs/common';
import { Clock, SystemClock } from '../common/clock';
import { ENV, parseEnv } from './env';

@Global()
@Module({
  providers: [
    { provide: ENV, useFactory: () => parseEnv() },
    { provide: Clock, useClass: SystemClock },
  ],
  exports: [ENV, Clock],
})
export class ConfigModule {}
