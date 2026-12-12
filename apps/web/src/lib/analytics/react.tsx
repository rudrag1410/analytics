'use client';

import {
  cleanReferrer,
  readUtmParams,
  type EventName,
  type EventProps,
} from '@habitloop/analytics';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { getAnalytics, track, type ConsentSnapshot } from './runtime';

export { getAnalytics, track } from './runtime';

const SERVER_SNAPSHOT: ConsentSnapshot = { ready: false, consent: null, preferencesOpen: false };
const noopSubscribe = () => () => {};

/** Consent state for UI (banner, settings). `ready` is false during SSR/hydration. */
export function useConsent(): ConsentSnapshot {
  const a = typeof window === 'undefined' ? null : getAnalytics();
  return useSyncExternalStore(
    a?.subscribe ?? noopSubscribe,
    a?.getSnapshot ?? (() => SERVER_SNAPSHOT),
    () => SERVER_SNAPSHOT,
  );
}

/** Track a view-type event once per mount, when `enabled` becomes true. */
export function useTrackOnce<E extends EventName>(name: E, props: EventProps<E>, enabled = true) {
  const done = useRef(false);
  const latest = useRef(props);
  latest.current = props;
  useEffect(() => {
    if (!enabled || done.current) return;
    done.current = true;
    track(name, latest.current);
  }, [name, enabled]);
}

/** Identify a signed-in user on page load (and sync this device's consent to the account). */
export function useIdentify(
  user: { id: string; plan: 'free' | 'pro'; analytics_consent: boolean } | undefined,
) {
  useEffect(() => {
    if (user) getAnalytics()?.syncUser(user);
  }, [user]);
}

/**
 * The only source of `page_viewed` (GA4's automatic page views are off): initial load and every
 * App Router navigation. Also captures UTMs for attribution.
 */
function PageViewTracker() {
  const pathname = usePathname();
  const params = useSearchParams();
  const search = params.toString();
  const previous = useRef<string | null>(null);
  // During render (idempotent): runs before this commit's effects in any other component.
  getAnalytics()?.expectPage(pathname);

  useEffect(() => {
    const a = getAnalytics();
    // Internal admin pages are not product usage: keep our own visits out of the data.
    if (!a || pathname.startsWith('/admin')) return;
    const utm = readUtmParams(search);
    a.captureUtm(utm);
    // Defer a tick so document.title reflects the new route's metadata.
    const timer = setTimeout(() => {
      const referrer = previous.current ?? cleanReferrer(document.referrer) ?? undefined;
      previous.current = `${location.origin}${pathname}`;
      a.track('page_viewed', {
        path: pathname,
        ...(document.title && { title: document.title }),
        ...(referrer && { referrer }),
        ...utm,
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [pathname, search]);

  return null;
}

export function AnalyticsProvider({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Suspense fallback={null}>
        <PageViewTracker />
      </Suspense>
    </>
  );
}
