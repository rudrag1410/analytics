'use client';

import {
  Badge,
  Button,
  Card,
  CloseButton,
  Dialog,
  Field,
  Heading,
  HStack,
  Input,
  NativeSelect,
  Portal,
  Stack,
  Switch,
  Text,
} from '@chakra-ui/react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import type { MeResponse } from '@habitloop/contracts';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/PageHeader';
import { useMemo, useState, type FormEvent } from 'react';
import { CtaLink } from '@/components/CtaLink';
import { toaster } from '@/components/ui/toaster';
import { useLogout, useMe, useSetMe } from '@/features/auth/queries';
import { CookieSettingsButton } from '@/components/ConsentBanner';
import { getAnalytics, track, useConsent, useTrackOnce } from '@/lib/analytics/react';
import { api, ApiError, EXPORT_CSV_URL } from '@/lib/api';

function RemindersCard({ me }: { me: MeResponse }) {
  const setMe = useSetMe();
  const save = useMutation({
    mutationFn: (on: boolean) => api.updateMe({ email_reminders: on }),
    onSuccess: setMe,
  });
  return (
    <Card.Root variant="outline" borderRadius="2xl" shadow="card">
      <Card.Header>
        <Heading size="md">Notifications</Heading>
      </Card.Header>
      <Card.Body>
        <Switch.Root
          checked={save.isPending ? save.variables : me.email_reminders}
          onCheckedChange={(e) => save.mutate(e.checked)}
          disabled={save.isPending}
        >
          <Switch.HiddenInput aria-label="Reminder emails" />
          <Switch.Control />
          <Switch.Label>
            Reminder emails at each habit&apos;s reminder time, and a nudge when a streak is at risk
          </Switch.Label>
        </Switch.Root>
      </Card.Body>
    </Card.Root>
  );
}

function DataCard({ me }: { me: MeResponse }) {
  const [locked, setLocked] = useState(false);
  return (
    <Card.Root variant="outline" borderRadius="2xl" shadow="card">
      <Card.Header>
        <Heading size="md">Your data</Heading>
      </Card.Header>
      <Card.Body gap="3" alignItems="start">
        <Text color="fg.muted">Download every check-in as a CSV file.</Text>
        {me.plan === 'pro' ? (
          <Button asChild size="sm" variant="outline">
            <a href={EXPORT_CSV_URL} download>
              <Download size={16} /> Export CSV
            </a>
          </Button>
        ) : locked ? (
          <HStack gap="3" flexWrap="wrap">
            <Text fontSize="sm">CSV export is a Pro feature (free during the beta).</Text>
            <CtaLink
              href="/upgrade?trigger=export_locked&next=/settings"
              ctaId="export_upgrade"
              location="dashboard"
              size="sm"
              colorPalette="brand"
            >
              Upgrade for free
            </CtaLink>
          </HStack>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setLocked(true);
              track('upgrade_prompt_viewed', { reason: 'export_locked', plan_current: 'free' });
            }}
          >
            <Download size={16} /> Export CSV
          </Button>
        )}
      </Card.Body>
    </Card.Root>
  );
}

function SwitchToFree() {
  const setMe = useSetMe();
  const downgrade = useMutation({ mutationFn: api.downgrade, onSuccess: setMe });
  return (
    <Button
      size="sm"
      variant="ghost"
      loading={downgrade.isPending}
      onClick={() => downgrade.mutate()}
    >
      Switch to Free
    </Button>
  );
}

function ProfileCard({ me }: { me: MeResponse }) {
  const setMe = useSetMe();
  const [name, setName] = useState(me.name ?? '');
  const [timezone, setTimezone] = useState(me.timezone);
  const zones = useMemo(() => {
    const all = Intl.supportedValuesOf('timeZone');
    return all.includes(me.timezone) ? all : [me.timezone, ...all];
  }, [me.timezone]);

  const save = useMutation({
    mutationFn: () => api.updateMe({ name: name.trim() || null, timezone }),
    onSuccess: (user) => {
      setMe(user);
      toaster.create({ type: 'success', title: 'Profile saved' });
    },
  });
  const fields = save.error instanceof ApiError ? save.error.fieldErrors() : {};

  return (
    <Card.Root variant="outline" borderRadius="2xl" shadow="card">
      <Card.Header>
        <Heading size="md">Profile</Heading>
      </Card.Header>
      <Card.Body>
        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <Stack gap="4">
            <Field.Root invalid={!!fields.name}>
              <Field.Label>Name</Field.Label>
              <Input
                name="name"
                value={name}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
              <Field.ErrorText>{fields.name}</Field.ErrorText>
            </Field.Root>
            <Field.Root>
              <Field.Label>Time zone</Field.Label>
              <NativeSelect.Root>
                <NativeSelect.Field
                  name="timezone"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                >
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z.replaceAll('_', ' ')}
                    </option>
                  ))}
                </NativeSelect.Field>
                <NativeSelect.Indicator />
              </NativeSelect.Root>
              <Field.HelperText>
                Your day, and your streaks, roll over at midnight here.
              </Field.HelperText>
            </Field.Root>
            <Button type="submit" colorPalette="brand" alignSelf="start" loading={save.isPending}>
              Save
            </Button>
          </Stack>
        </form>
      </Card.Body>
    </Card.Root>
  );
}

function DeleteAccount() {
  const router = useRouter();
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: api.deleteMe,
    onSuccess: () => {
      getAnalytics()?.reset();
      qc.clear();
      router.replace('/');
    },
  });
  return (
    <Dialog.Root role="alertdialog">
      <Dialog.Trigger asChild>
        <Button colorPalette="red" variant="outline" alignSelf="start">
          Delete account
        </Button>
      </Dialog.Trigger>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Delete your account?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body>
              <Text>
                This permanently deletes your habits, check-ins and analytics history. It cannot be
                undone.
              </Text>
            </Dialog.Body>
            <Dialog.Footer>
              <Dialog.ActionTrigger asChild>
                <Button variant="ghost">Cancel</Button>
              </Dialog.ActionTrigger>
              <Button colorPalette="red" loading={remove.isPending} onClick={() => remove.mutate()}>
                Delete permanently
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

export function Settings() {
  const me = useMe();
  const router = useRouter();
  const logout = useLogout();
  const { consent } = useConsent();
  useTrackOnce(
    'upgrade_prompt_viewed',
    { reason: 'settings', plan_current: 'free' },
    me.data?.plan === 'free',
  );
  if (!me.data) return null;

  return (
    <Stack gap="6">
      <PageHeader title="Settings" description="Your account, reminders, privacy and data." />
      <ProfileCard me={me.data} />
      <RemindersCard me={me.data} />

      <Card.Root variant="outline" borderRadius="2xl" shadow="card">
        <Card.Header>
          <Heading size="md">Account</Heading>
        </Card.Header>
        <Card.Body>
          <Stack gap="4">
            <HStack justify="space-between">
              <Stack gap="0">
                <Text fontSize="sm" color="fg.muted">
                  Email
                </Text>
                <Text>{me.data.email}</Text>
              </Stack>
            </HStack>
            <HStack justify="space-between" flexWrap="wrap" gap="3">
              <HStack>
                <Text fontSize="sm" color="fg.muted">
                  Plan
                </Text>
                <Badge colorPalette={me.data.plan === 'pro' ? 'brand' : 'gray'}>
                  {me.data.plan === 'pro' ? 'Pro' : 'Free'}
                </Badge>
              </HStack>
              {me.data.plan === 'pro' && <SwitchToFree />}
              {me.data.plan === 'free' && (
                <CtaLink
                  href="/upgrade?trigger=settings&next=/settings"
                  ctaId="settings_upgrade"
                  location="dashboard"
                  size="sm"
                  colorPalette="brand"
                  variant="subtle"
                >
                  Upgrade to Pro
                </CtaLink>
              )}
            </HStack>
            <Button
              variant="outline"
              alignSelf="start"
              loading={logout.isPending}
              onClick={() =>
                logout.mutate(undefined, {
                  onSettled: () => {
                    getAnalytics()?.reset();
                    router.replace('/login');
                  },
                })
              }
            >
              Log out
            </Button>
          </Stack>
        </Card.Body>
      </Card.Root>

      <Card.Root variant="outline" borderRadius="2xl" shadow="card">
        <Card.Header>
          <Heading size="md">Privacy</Heading>
        </Card.Header>
        <Card.Body>
          <HStack justify="space-between" flexWrap="wrap" gap="3">
            <Text color="fg.muted" data-testid="consent-summary">
              Analytics cookies: {consent?.analytics ? 'on' : 'off'} · Marketing:{' '}
              {consent?.marketing ? 'on' : 'off'}
            </Text>
            <CookieSettingsButton>Change cookie settings</CookieSettingsButton>
          </HStack>
        </Card.Body>
      </Card.Root>

      <DataCard me={me.data} />

      <Card.Root variant="outline" borderRadius="2xl" shadow="card" borderColor="border.error">
        <Card.Header>
          <Heading size="md" color="fg.error">
            Danger zone
          </Heading>
        </Card.Header>
        <Card.Body>
          <DeleteAccount />
        </Card.Body>
      </Card.Root>
    </Stack>
  );
}
