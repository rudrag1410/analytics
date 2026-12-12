'use client';

import { Box, Button, Card, Heading, List, Stack, Text } from '@chakra-ui/react';
import { upgradeTriggerSchema } from '@habitloop/contracts';
import { useMutation } from '@tanstack/react-query';
import { Check, Sparkles } from 'lucide-react';
import NextLink from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMe, useSetMe } from '@/features/auth/queries';
import { api, safeNext } from '@/lib/api';

const PRO_FEATURES = [
  'Unlimited habits',
  'Insights across all habits',
  'CSV export of your check-ins',
];

/**
 * Pro is free while HabitLoop has no payment gateway: one click, no card. The server
 * tracks `plan_upgraded` with the trigger that brought the user here.
 */
export function Upgrade() {
  const me = useMe();
  const setMe = useSetMe();
  const router = useRouter();
  const params = useSearchParams();
  const trigger = upgradeTriggerSchema.catch('pricing_page').parse(params.get('trigger'));
  const next = safeNext(params.get('next'), '/dashboard');
  const upgrade = useMutation({
    mutationFn: () => api.upgrade(trigger),
    onSuccess: (user) => {
      setMe(user);
      router.push(next);
    },
  });

  if (!me.data) return null;
  const isPro = me.data.plan === 'pro';

  return (
    <Card.Root
      variant="outline"
      borderRadius="2xl"
      borderColor="border.muted"
      shadow="lifted"
      maxW="lg"
      mx="auto"
      overflow="hidden"
    >
      <Box
        bgGradient="to-br"
        gradientFrom="brand.700"
        gradientTo="brand.900"
        color="white"
        px={{ base: '6', md: '8' }}
        py="8"
      >
        <Stack gap="3">
          <Box
            w="11"
            h="11"
            borderRadius="l3"
            bg="whiteAlpha.200"
            display="grid"
            placeItems="center"
          >
            <Sparkles size={22} />
          </Box>
          <Heading as="h1" size="2xl" letterSpacing="-0.03em">
            {isPro ? 'You are on Pro' : 'Upgrade to Pro'}
          </Heading>
          <Text color="whiteAlpha.800">
            {isPro
              ? 'Everything is unlocked. You can switch back to Free in Settings.'
              : 'Pro is free while HabitLoop is in beta. No payment details needed.'}
          </Text>
        </Stack>
      </Box>
      <Card.Body gap="5" px={{ base: '6', md: '8' }} py="6">
        <List.Root gap="3" variant="plain">
          {PRO_FEATURES.map((f) => (
            <List.Item key={f} alignItems="center" gap="3">
              <Box
                w="5"
                h="5"
                borderRadius="full"
                bg="brand.subtle"
                color="brand.fg"
                display="grid"
                placeItems="center"
                flexShrink={0}
              >
                <Check size={12} strokeWidth={3.5} />
              </Box>
              {f}
            </List.Item>
          ))}
        </List.Root>
        {upgrade.isError && <Text color="fg.error">Could not upgrade. Please try again.</Text>}
      </Card.Body>
      <Card.Footer gap="3" px={{ base: '6', md: '8' }} pb="8">
        {isPro ? (
          <Button asChild colorPalette="brand" size="lg" w="full">
            <NextLink href={next}>Continue</NextLink>
          </Button>
        ) : (
          <Stack w="full" gap="2">
            <Button
              colorPalette="brand"
              size="lg"
              loading={upgrade.isPending}
              onClick={() => upgrade.mutate()}
            >
              Upgrade for free
            </Button>
            <Button asChild variant="ghost">
              <NextLink href={next}>Not now</NextLink>
            </Button>
          </Stack>
        )}
      </Card.Footer>
    </Card.Root>
  );
}
