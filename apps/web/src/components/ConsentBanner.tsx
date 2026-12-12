'use client';

import {
  Box,
  Button,
  CloseButton,
  Dialog,
  HStack,
  Link,
  Portal,
  Stack,
  Switch,
  Text,
} from '@chakra-ui/react';
import { DENIED_CONSENT, GRANTED_CONSENT, type ConsentState } from '@habitloop/analytics';
import { useEffect, useState } from 'react';
import { getAnalytics, useConsent } from '@/lib/analytics/react';

function PreferencesDialog({ open, current }: { open: boolean; current: ConsentState }) {
  const [draft, setDraft] = useState(current);
  useEffect(() => {
    if (open) setDraft(current);
  }, [open, current]);

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(e) => !e.open && getAnalytics()?.closePreferences()}
      placement="center"
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Cookie preferences</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Stack gap="5">
                <Category
                  title="Essential"
                  description="Sign-in and security. Always on."
                  checked
                  disabled
                />
                <Category
                  title="Analytics"
                  description="Google Analytics, to learn which features help people build habits. No ads, no data sales."
                  checked={draft.analytics}
                  onChange={(analytics) => setDraft((d) => ({ ...d, analytics }))}
                />
                <Category
                  title="Marketing"
                  description="Lets Google measure ad campaigns that bring people to HabitLoop."
                  checked={draft.marketing}
                  onChange={(marketing) => setDraft((d) => ({ ...d, marketing }))}
                />
              </Stack>
            </Dialog.Body>
            <Dialog.Footer>
              <Button variant="ghost" onClick={() => getAnalytics()?.closePreferences()}>
                Cancel
              </Button>
              <Button
                colorPalette="brand"
                onClick={() => getAnalytics()?.setConsent(draft, 'customize')}
              >
                Save preferences
              </Button>
            </Dialog.Footer>
            <Dialog.CloseTrigger asChild>
              <CloseButton size="sm" />
            </Dialog.CloseTrigger>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}

function Category(props: {
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
}) {
  return (
    <HStack justify="space-between" align="start" gap="6">
      <Stack gap="0.5">
        <Text fontWeight="medium">{props.title}</Text>
        <Text fontSize="sm" color="fg.muted">
          {props.description}
        </Text>
      </Stack>
      <Switch.Root
        colorPalette="brand"
        checked={props.checked}
        disabled={props.disabled}
        onCheckedChange={(e) => props.onChange?.(e.checked)}
        flexShrink={0}
        pt="1"
      >
        <Switch.HiddenInput aria-label={props.title} />
        <Switch.Control />
      </Switch.Root>
    </HStack>
  );
}

/**
 * Consent banner (docs/ANALYTICS.md §7). Shown until the visitor chooses; nothing vendor-side loads before.
 * Reject is as easy as accept: same size, same row.
 */
export function ConsentBanner() {
  const { ready, consent, preferencesOpen } = useConsent();
  if (!ready) return null;

  return (
    <>
      {consent === null && !preferencesOpen && (
        <Box
          role="region"
          aria-label="Cookie consent"
          position="fixed"
          insetX={{ base: '3', md: '6' }}
          bottom={{ base: '3', md: '6' }}
          zIndex="overlay"
          maxW="xl"
          bg="bg.panel"
          borderWidth="1px"
          borderRadius="xl"
          shadow="lg"
          p={{ base: '4', md: '5' }}
        >
          <Stack gap="4">
            <Text fontSize="sm">
              We use analytics cookies to see which parts of HabitLoop help people keep their
              streaks. Nothing is loaded until you choose.{' '}
              <Link
                as="button"
                fontSize="sm"
                color="brand.fg"
                onClick={() => getAnalytics()?.openPreferences()}
              >
                Customize
              </Link>
            </Text>
            <HStack gap="3" flexWrap="wrap">
              <Button
                size="sm"
                variant="outline"
                flex="1"
                onClick={() => getAnalytics()?.setConsent(DENIED_CONSENT, 'reject_all')}
              >
                Reject non-essential
              </Button>
              <Button
                size="sm"
                colorPalette="brand"
                flex="1"
                onClick={() => getAnalytics()?.setConsent(GRANTED_CONSENT, 'accept_all')}
              >
                Accept all
              </Button>
            </HStack>
          </Stack>
        </Box>
      )}
      <PreferencesDialog open={preferencesOpen} current={consent ?? DENIED_CONSENT} />
    </>
  );
}

/** "Cookie settings": reopens the preferences (footer, settings page). */
export function CookieSettingsButton({ children = 'Cookie settings' }: { children?: string }) {
  return (
    <Link as="button" onClick={() => getAnalytics()?.openPreferences()}>
      {children}
    </Link>
  );
}
