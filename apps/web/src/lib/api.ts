import {
  API_PREFIX,
  errorResponseSchema,
  type AdminAnalyticsResponse,
  type AdminEventsResponse,
  type AuthProvidersResponse,
  type AuthResponse,
  type CheckinResponse,
  type CompleteOnboardingRequest,
  type CreateHabitRequest,
  type ErrorCode,
  type HabitListResponse,
  type HabitResponse,
  type InsightsRange,
  type InsightsResponse,
  type LoginRequest,
  type MeResponse,
  type SignupRequest,
  type UpdateHabitRequest,
  type UpdateMeRequest,
  type UpgradeTrigger,
} from '@habitloop/contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK',
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Field-level messages from a VALIDATION_FAILED response, keyed by path. */
  fieldErrors(): Record<string, string> {
    if (!Array.isArray(this.details)) return {};
    const out: Record<string, string> = {};
    for (const d of this.details as { path?: string; message?: string }[]) {
      if (d.path && d.message && !out[d.path]) out[d.path] = d.message;
    }
    return out;
  }
}

/** Extra headers per request (Phase 4 adds the analytics identity headers here). */
let headerProvider: () => Record<string, string> = () => ({});
export function setRequestHeaderProvider(fn: () => Record<string, string>): void {
  headerProvider = fn;
}

/** Same-origin: Next rewrites /v1/* to the API, so the session cookie is first-party. */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_PREFIX}${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...headerProvider(),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Could not reach HabitLoop. Check your connection.');
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = errorResponseSchema.safeParse(data);
    if (parsed.success) {
      const { code, message, details } = parsed.data.error;
      throw new ApiError(res.status, code, message, details);
    }
    throw new ApiError(res.status, 'INTERNAL', 'Something went wrong. Please try again.');
  }
  return data as T;
}

export const api = {
  providers: () => request<AuthProvidersResponse>('GET', '/auth/providers'),
  signup: (body: SignupRequest) => request<AuthResponse>('POST', '/auth/signup', body),
  login: (body: LoginRequest) => request<AuthResponse>('POST', '/auth/login', body),
  logout: () => request<void>('POST', '/auth/logout'),

  adminAnalytics: (days: number) =>
    request<AdminAnalyticsResponse>('GET', `/admin/analytics?days=${days}`),
  adminEvents: (name: string) =>
    request<AdminEventsResponse>('GET', `/admin/events?limit=100${name && `&name=${name}`}`),

  me: () => request<MeResponse>('GET', '/me'),
  updateMe: (body: UpdateMeRequest) => request<MeResponse>('PATCH', '/me', body),
  deleteMe: () => request<void>('DELETE', '/me'),
  upgrade: (trigger: UpgradeTrigger) => request<MeResponse>('POST', '/plan/upgrade', { trigger }),
  downgrade: () => request<MeResponse>('POST', '/plan/downgrade', {}),
  insights: (range: InsightsRange) => request<InsightsResponse>('GET', `/insights?range=${range}`),
  completeOnboarding: (body: CompleteOnboardingRequest) =>
    request<MeResponse>('POST', '/onboarding/complete', body),

  habits: () => request<HabitListResponse>('GET', '/habits'),
  createHabit: (body: CreateHabitRequest) => request<HabitResponse>('POST', '/habits', body),
  updateHabit: (id: string, body: UpdateHabitRequest) =>
    request<HabitResponse>('PATCH', `/habits/${id}`, body),
  archiveHabit: (id: string) => request<void>('DELETE', `/habits/${id}`),
  checkIn: (id: string) => request<CheckinResponse>('POST', `/habits/${id}/checkins`, {}),
  undoCheckIn: (id: string, date: string) =>
    request<void>('DELETE', `/habits/${id}/checkins/${date}`),
};

/** Same-origin download (the session cookie authorizes it). */
export const EXPORT_CSV_URL = `${API_PREFIX}/export.csv`;

/** Only allow same-site relative redirects (prevents open redirects via ?next=). */
export function safeNext(next: string | null | undefined, fallback: string): string {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback;
}

export function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
}
