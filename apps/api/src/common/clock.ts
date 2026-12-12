/** Injectable time source, so tests can move "now" (streaks, 24h activation window). */
export abstract class Clock {
  abstract now(): Date;
}

export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
