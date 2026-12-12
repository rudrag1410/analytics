'use client';

import {
  Avatar,
  Badge,
  Box,
  Container,
  Flex,
  HStack,
  Link,
  Progress,
  Stack,
  Text,
} from '@chakra-ui/react';
import { FREE_HABIT_LIMIT, type MeResponse } from '@habitloop/contracts';
import { BarChart3, CalendarCheck, Settings, Sparkles } from 'lucide-react';
import NextLink from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Logo } from '@/components/Logo';
import { PageLoader } from '@/components/PageLoader';
import { useMe } from '@/features/auth/queries';
import { useHabits } from '@/features/habits/queries';
import { useIdentify } from '@/lib/analytics/react';
import { ApiError } from '@/lib/api';

const NAV = [
  { href: '/dashboard', label: 'Today', icon: CalendarCheck },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function SidebarLink({
  href,
  label,
  icon: Icon,
  active,
}: (typeof NAV)[number] & { active: boolean }) {
  return (
    <Link
      asChild
      display="flex"
      alignItems="center"
      gap="3"
      px="3"
      py="2"
      borderRadius="l2"
      fontWeight="medium"
      fontSize="sm"
      color={active ? 'fg' : 'fg.muted'}
      bg={active ? 'bg' : 'transparent'}
      shadow={active ? 'card' : 'none'}
      _hover={{ color: 'fg', bg: active ? 'bg' : 'bg.muted', textDecoration: 'none' }}
      aria-current={active ? 'page' : undefined}
    >
      <NextLink href={href}>
        <Box color={active ? 'brand.solid' : 'inherit'}>
          <Icon size={18} />
        </Box>
        {label}
      </NextLink>
    </Link>
  );
}

function PlanCard({ me }: { me: MeResponse }) {
  const habits = useHabits();
  if (me.plan === 'pro') {
    return (
      <HStack gap="2" px="3" py="2.5" borderRadius="l3" bg="brand.subtle" color="brand.fg">
        <Sparkles size={16} />
        <Text fontSize="sm" fontWeight="medium">
          Pro plan
        </Text>
      </HStack>
    );
  }
  const used = habits.data?.habits.length ?? 0;
  return (
    <Stack gap="3" p="3" borderRadius="l3" bg="bg" borderWidth="1px" borderColor="border.muted">
      <HStack justify="space-between">
        <Text fontSize="sm" fontWeight="medium">
          Free plan
        </Text>
        <Text fontSize="xs" color="fg.muted">
          {used} / {FREE_HABIT_LIMIT} habits
        </Text>
      </HStack>
      <Progress.Root
        value={Math.min(100, (used / FREE_HABIT_LIMIT) * 100)}
        size="xs"
        colorPalette="brand"
        borderRadius="full"
      >
        <Progress.Track borderRadius="full">
          <Progress.Range />
        </Progress.Track>
      </Progress.Root>
      <Link asChild fontSize="sm" color="brand.fg" fontWeight="medium">
        <NextLink href="/pricing">Compare plans</NextLink>
      </Link>
    </Stack>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  useIdentify(me.data);

  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) {
      router.replace(`/login?next=${encodeURIComponent(pathname + window.location.search)}`);
    } else if (me.data && !me.data.onboarded) {
      router.replace('/onboarding');
    }
  }, [me.error, me.data, pathname, router]);

  if (!me.data?.onboarded) {
    return <PageLoader />;
  }

  const user = me.data;
  const isActive = (href: string) => pathname.startsWith(href);
  const displayName = user.name ?? user.email.split('@')[0]!;

  return (
    <Flex minH="100dvh" bg="bg.canvas">
      {/* Desktop sidebar */}
      <Flex
        as="nav"
        aria-label="Main"
        display={{ base: 'none', md: 'flex' }}
        direction="column"
        w="64"
        flexShrink={0}
        position="sticky"
        top="0"
        h="100dvh"
        px="4"
        py="5"
        gap="8"
        borderRightWidth="1px"
        borderColor="border.muted"
      >
        <Box px="2">
          <Logo href="/dashboard" />
        </Box>
        <Stack gap="1">
          {NAV.map((n) => (
            <SidebarLink key={n.href} {...n} active={isActive(n.href)} />
          ))}
        </Stack>
        <Stack gap="4" mt="auto">
          <PlanCard me={user} />
          <HStack gap="3" px="2">
            <Avatar.Root size="sm" colorPalette="brand">
              <Avatar.Fallback name={displayName} />
            </Avatar.Root>
            <Stack gap="0" minW="0">
              <Text fontSize="sm" fontWeight="medium" truncate>
                {displayName}
              </Text>
              <Text fontSize="xs" color="fg.muted" truncate>
                {user.email}
              </Text>
            </Stack>
          </HStack>
        </Stack>
      </Flex>

      <Flex direction="column" flex="1" minW="0">
        {/* Mobile top bar */}
        <Flex
          as="header"
          display={{ base: 'flex', md: 'none' }}
          h="14"
          px="4"
          align="center"
          justify="space-between"
          bg="bg/85"
          backdropFilter="saturate(180%) blur(12px)"
          borderBottomWidth="1px"
          borderColor="border.muted"
          position="sticky"
          top="0"
          zIndex="docked"
        >
          <Logo href="/dashboard" />
          <Badge
            colorPalette={user.plan === 'pro' ? 'brand' : 'gray'}
            variant="subtle"
            borderRadius="full"
            px="2.5"
          >
            {user.plan === 'pro' ? 'Pro' : 'Free'}
          </Badge>
        </Flex>

        <Container
          as="main"
          maxW="4xl"
          px={{ base: '4', md: '10' }}
          pt={{ base: '6', md: '12' }}
          pb={{ base: '28', md: '12' }}
        >
          {children}
        </Container>

        {/* Mobile tab bar */}
        <Flex
          as="nav"
          aria-label="Main"
          display={{ base: 'flex', md: 'none' }}
          position="fixed"
          bottom="0"
          insetX="0"
          zIndex="docked"
          bg="bg/90"
          backdropFilter="saturate(180%) blur(12px)"
          borderTopWidth="1px"
          borderColor="border.muted"
          pb="env(safe-area-inset-bottom)"
        >
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                asChild
                flex="1"
                display="flex"
                flexDirection="column"
                alignItems="center"
                gap="1"
                py="2.5"
                fontSize="xs"
                fontWeight="medium"
                color={active ? 'brand.fg' : 'fg.muted'}
                aria-current={active ? 'page' : undefined}
                _hover={{ textDecoration: 'none' }}
              >
                <NextLink href={href}>
                  <Icon size={20} />
                  {label}
                </NextLink>
              </Link>
            );
          })}
        </Flex>
      </Flex>
    </Flex>
  );
}
