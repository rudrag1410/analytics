'use client';

import { Alert, Button, Field, Heading, Input, Link, Stack, Text } from '@chakra-ui/react';
import { useMutation } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { signupRequestSchema } from '@habitloop/contracts';
import { getAnalytics, track, useTrackOnce } from '@/lib/analytics/react';
import { api, ApiError, browserTimezone } from '@/lib/api';
import { GoogleButton } from './GoogleButton';
import { useSetMe } from './queries';

export function SignupForm() {
  const router = useRouter();
  const setMe = useSetMe();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [clientErrors, setClientErrors] = useState<Record<string, string>>({});
  useTrackOnce('signup_started', { method: 'email' });

  const body = () => ({
    email: form.email.trim(),
    password: form.password,
    name: form.name.trim() || undefined,
    timezone: browserTimezone(),
  });

  const signup = useMutation({
    mutationFn: () => {
      const analytics = getAnalytics();
      return api.signup({
        ...body(),
        analytics_consent: analytics?.consent.analytics ?? false,
        attribution: analytics?.attribution(),
      });
    },
    onSuccess: ({ user }) => {
      // signup_completed itself is tracked by the API (business events are server-side).
      getAnalytics()?.identify(user);
      setMe(user);
      router.push('/onboarding');
    },
  });

  const error = signup.error instanceof ApiError ? signup.error : null;
  const fields = { ...(error?.fieldErrors() ?? {}), ...clientErrors };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = signupRequestSchema.safeParse(body());
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !errs[key]) errs[key] = key === 'email' ? 'Enter a valid email' : issue.message;
      }
      setClientErrors(errs);
      return;
    }
    setClientErrors({});
    track('signup_submitted', { method: 'email' });
    signup.mutate();
  };
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  return (
    <Stack gap="7">
      <Stack gap="2">
        <Heading as="h1" size="2xl" letterSpacing="-0.03em">
          Create your account
        </Heading>
        <Text color="fg.muted">Free for up to 3 habits. No card needed.</Text>
      </Stack>

      <GoogleButton label="Sign up with Google" intent="signup" />

      <form onSubmit={onSubmit} noValidate>
        <Stack gap="4">
          {error && error.code !== 'VALIDATION_FAILED' && (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Title>
                {error.code === 'EMAIL_TAKEN' ? (
                  <>
                    An account with this email already exists.{' '}
                    <Link asChild fontWeight="semibold">
                      <NextLink href="/login">Log in instead</NextLink>
                    </Link>
                  </>
                ) : (
                  error.message
                )}
              </Alert.Title>
            </Alert.Root>
          )}
          <Field.Root invalid={!!fields.name}>
            <Field.Label>Name (optional)</Field.Label>
            <Input name="name" autoComplete="given-name" value={form.name} onChange={set('name')} />
            <Field.ErrorText>{fields.name}</Field.ErrorText>
          </Field.Root>
          <Field.Root required invalid={!!fields.email}>
            <Field.Label>
              Email <Field.RequiredIndicator />
            </Field.Label>
            <Input
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={set('email')}
            />
            <Field.ErrorText>{fields.email}</Field.ErrorText>
          </Field.Root>
          <Field.Root required invalid={!!fields.password}>
            <Field.Label>
              Password <Field.RequiredIndicator />
            </Field.Label>
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={set('password')}
            />
            {fields.password ? (
              <Field.ErrorText>{fields.password}</Field.ErrorText>
            ) : (
              <Field.HelperText>At least 10 characters.</Field.HelperText>
            )}
          </Field.Root>
          <Button type="submit" colorPalette="brand" size="lg" loading={signup.isPending} w="full">
            Create account
          </Button>
        </Stack>
      </form>

      <Text color="fg.muted" fontSize="sm" textAlign="center">
        Already have an account?{' '}
        <Link asChild color="brand.fg" fontWeight="medium">
          <NextLink href="/login">Log in</NextLink>
        </Link>
      </Text>
    </Stack>
  );
}
