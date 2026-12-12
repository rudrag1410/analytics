'use client';

import { Button, Link, type ButtonProps, type LinkProps } from '@chakra-ui/react';
import NextLink from 'next/link';
import type { MouseEvent, ReactNode } from 'react';
import { track } from '@/lib/analytics/react';

export type CtaLocation = 'hero' | 'navbar' | 'pricing' | 'footer' | 'upgrade_modal' | 'dashboard';

interface CtaProps {
  href: string;
  /** Stable id for `cta_clicked` (TRACKING_PLAN), e.g. "hero_start_free". */
  ctaId: string;
  location: CtaLocation;
  children: ReactNode;
}

function trackClick(e: MouseEvent<HTMLElement>, ctaId: string, location: CtaLocation) {
  track('cta_clicked', {
    cta_id: ctaId,
    location,
    label: (e.currentTarget.textContent ?? '').trim().slice(0, 100),
  });
}

/** Every tracked call-to-action button goes through this component (`cta_clicked`). */
export function CtaLink({
  href,
  ctaId,
  location,
  children,
  onClick,
  ...button
}: CtaProps & Omit<ButtonProps, 'asChild'>) {
  return (
    <Button asChild {...button}>
      <NextLink
        href={href}
        data-cta-id={ctaId}
        data-cta-location={location}
        onClick={(e) => {
          trackClick(e, ctaId, location);
          onClick?.(e as unknown as MouseEvent<HTMLButtonElement>);
        }}
      >
        {children}
      </NextLink>
    </Button>
  );
}

/** A tracked call-to-action styled as a text link (footer, inline copy). */
export function CtaTextLink({
  href,
  ctaId,
  location,
  children,
  ...link
}: CtaProps & Omit<LinkProps, 'asChild' | 'href'>) {
  return (
    <Link asChild {...link}>
      <NextLink
        href={href}
        data-cta-id={ctaId}
        data-cta-location={location}
        onClick={(e) => trackClick(e, ctaId, location)}
      >
        {children}
      </NextLink>
    </Link>
  );
}
