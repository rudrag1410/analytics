'use client';

import { Badge, Box, Heading, HStack, List, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { track } from '@/lib/analytics/react';
import { CtaLink } from '@/components/CtaLink';

const free = [
  'Up to 3 habits',
  'Daily and weekly check-ins',
  'Streaks and milestones',
  'Email reminders',
];
const pro = [
  'Unlimited habits',
  'Insights across all habits',
  'CSV export of your check-ins',
  'Everything in Free',
];

function Features({ items, inverted }: { items: string[]; inverted?: boolean }) {
  return (
    <List.Root gap="3" variant="plain">
      {items.map((i) => (
        <List.Item key={i} alignItems="center" gap="3">
          <Box
            w="5"
            h="5"
            borderRadius="full"
            display="grid"
            placeItems="center"
            flexShrink={0}
            bg={inverted ? 'brand.solid' : 'brand.subtle'}
            color={inverted ? 'white' : 'brand.fg'}
          >
            <Check size={12} strokeWidth={3.5} />
          </Box>
          {i}
        </List.Item>
      ))}
    </List.Root>
  );
}

function Price({ note }: { note: string }) {
  return (
    <HStack align="baseline" gap="2">
      <Text fontSize="5xl" fontWeight="semibold" letterSpacing="-0.04em" lineHeight="1">
        $0
      </Text>
      <Text color="fg.muted">{note}</Text>
    </HStack>
  );
}

export function PricingPlans() {
  const plansRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = plansRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        track('pricing_viewed', { plan_shown: 'all' });
      },
      { threshold: 0.5 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Stack gap="8" align="center">
      <SimpleGrid
        ref={plansRef}
        columns={{ base: 1, md: 2 }}
        gap="6"
        w="full"
        maxW="4xl"
        alignItems="stretch"
      >
        <Stack
          gap="6"
          p={{ base: '6', md: '8' }}
          bg="bg"
          borderWidth="1px"
          borderColor="border.muted"
          borderRadius="2xl"
          shadow="card"
        >
          <Stack gap="1">
            <Heading as="h2" size="lg">
              Free
            </Heading>
            <Text color="fg.muted">Build your first habits.</Text>
          </Stack>
          <Price note="forever" />
          <CtaLink
            href="/signup"
            ctaId="pricing_free"
            location="pricing"
            variant="outline"
            size="lg"
            w="full"
          >
            Start free
          </CtaLink>
          <Box borderTopWidth="1px" borderColor="border.muted" />
          <Features items={free} />
        </Stack>

        <Stack
          gap="6"
          p={{ base: '6', md: '8' }}
          bg="bg"
          borderWidth="2px"
          borderColor="brand.solid"
          borderRadius="2xl"
          shadow="lifted"
          position="relative"
          bgGradient="to-b"
          gradientFrom="brand.subtle"
          gradientTo="bg"
        >
          <HStack justify="space-between" align="start">
            <Stack gap="1">
              <Heading as="h2" size="lg">
                Pro
              </Heading>
              <Text color="fg.muted">For habits that matter long-term.</Text>
            </Stack>
            <Badge colorPalette="brand" variant="solid" borderRadius="full" px="3" size="lg">
              Free during beta
            </Badge>
          </HStack>
          <Price note="during the beta" />
          <CtaLink
            href="/upgrade?trigger=pricing_page"
            ctaId="pricing_pro"
            location="pricing"
            colorPalette="brand"
            size="lg"
            w="full"
          >
            Get Pro
          </CtaLink>
          <Box borderTopWidth="1px" borderColor="brand.emphasized" />
          <Features items={pro} inverted />
        </Stack>
      </SimpleGrid>
      <Text color="fg.muted" fontSize="sm">
        No payment details needed. Switch back to Free any time in Settings.
      </Text>
    </Stack>
  );
}
