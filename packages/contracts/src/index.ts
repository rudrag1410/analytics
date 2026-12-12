/**
 * @habitloop/contracts: zod schemas shared by web, api and analytics.
 * Wire format is snake_case JSON; dates are ISO strings; local dates are YYYY-MM-DD.
 */
export const API_PREFIX = '/v1';

export * from './admin';
export * from './analytics';
export * from './auth';
export * from './common';
export * from './dates';
export * from './errors';
export * from './habits';
export * from './insights';
export * from './onboarding';
export * from './plan';
export * from './streaks';
export * from './users';
