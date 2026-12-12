'use client';

import { Alert, Button, Field, Heading, Input, Link, Stack, Text } from '@chakra-ui/react';
import { useMutation } from '@tanstack/react-query';
import NextLink from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { getAnalytics } from '@/lib/analytics/react';
import { api, ApiError, safeNext } from '@/lib/api';
import { GoogleButton } from './GoogleButton';
import { useSetMe } from './queries';

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const setMe = useSetMe();
  const [form, setForm] = useState({ email: '', password: '' });

  const login = useMutation({
    mutationFn: () => api.login({ ...form, attribution: getAnalytics()?.attribution() }),
    onSuccess: ({ user }) => {
      getAnalytics()?.identify(user);
      setMe(user);
      router.push(user.onboarded ? safeNext(params.get('next'), '/dashboard') : '/onboarding');
    },
  });

  const error = login.error instanceof ApiError ? login.error : null;
  const googleFailed = params.get('error') === 'google';

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    login.mutate();
  };

  return (
    <Stack gap="7">
      <Stack gap="2">
        <Heading as="h1" size="2xl" letterSpacing="-0.03em">
          Welcome back
        </Heading>
        <Text color="fg.muted">Log in to keep your streaks going.</Text>
      </Stack>

      {googleFailed && (
        <Alert.Root status="warning">
          <Alert.Indicator />
          <Alert.Title>Google sign-in did not complete. Please try again.</Alert.Title>
        </Alert.Root>
      )}

      <GoogleButton label="Log in with Google" intent="login" />

      <form onSubmit={onSubmit} noValidate>
        <Stack gap="4">
          {error && (
            <Alert.Root status="error">
              <Alert.Indicator />
              <Alert.Title>
                {error.code === 'VALIDATION_FAILED'
                  ? 'Enter your email and password.'
                  : error.message}
              </Alert.Title>
            </Alert.Root>
          )}
          <Field.Root required>
            <Field.Label>Email</Field.Label>
            <Input
              name="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field.Root>
          <Field.Root required>
            <Field.Label>Password</Field.Label>
            <Input
              name="password"
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
          </Field.Root>
          <Button type="submit" colorPalette="brand" size="lg" loading={login.isPending} w="full">
            Log in
          </Button>
        </Stack>
      </form>

      <Text color="fg.muted" fontSize="sm" textAlign="center">
        New to HabitLoop?{' '}
        <Link asChild color="brand.fg" fontWeight="medium">
          <NextLink href="/signup">Create an account</NextLink>
        </Link>
      </Text>
    </Stack>
  );
}
