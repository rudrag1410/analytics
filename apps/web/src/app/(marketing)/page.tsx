import { Badge, Box, Container, Heading, HStack, SimpleGrid, Stack, Text } from '@chakra-ui/react';
import {
  BarChart3,
  BellRing,
  Check,
  Download,
  Flame,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { CtaLink } from '@/components/CtaLink';

const features: { icon: ReactNode; title: string; body: string }[] = [
  {
    icon: <Zap size={20} />,
    title: 'One tap a day',
    body: 'Check in from your dashboard in a second. Daily or weekly, your call.',
  },
  {
    icon: <Flame size={20} />,
    title: 'Streaks that pull you back',
    body: 'Watch streaks grow and celebrate milestones at 3, 7, 30 and 100 days.',
  },
  {
    icon: <BellRing size={20} />,
    title: 'Reminders that land',
    body: 'An email at the time you pick, and a nudge in the evening when a streak is at risk.',
  },
  {
    icon: <BarChart3 size={20} />,
    title: 'Insights with Pro',
    body: 'Completion rates, streaks and your best weekday across every habit.',
  },
  {
    icon: <Download size={20} />,
    title: 'Your data, exportable',
    body: 'Download every check-in as a CSV whenever you like.',
  },
  {
    icon: <ShieldCheck size={20} />,
    title: 'Private by default',
    body: 'Analytics cookies only after you agree, and your habit names are never shared.',
  },
];

const steps = [
  { n: '1', title: 'Pick a goal', body: 'Health, focus, learning: start with why.' },
  { n: '2', title: 'Create your first habit', body: 'Something small enough to do today.' },
  { n: '3', title: 'Check in daily', body: 'Your streak starts with the first tap.' },
];

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A static, illustrative dashboard preview. */
function DashboardPreview() {
  const rows = [
    { name: 'Read 10 pages', streak: 12, done: true, week: [1, 1, 1, 1, 1, 1, 1] },
    { name: 'Morning stretch', streak: 5, done: true, week: [0, 1, 1, 1, 1, 1, 1] },
    { name: 'No phone after 10pm', streak: 2, done: false, week: [1, 0, 0, 1, 1, 1, 0] },
  ];
  return (
    <Box position="relative" aria-hidden>
      <Box
        position="absolute"
        inset="-10"
        bgGradient="to-br"
        gradientFrom="brand.200"
        gradientTo="streak.100"
        filter="blur(48px)"
        opacity="0.6"
        borderRadius="full"
      />
      <Stack
        position="relative"
        gap="4"
        bg="bg"
        borderWidth="1px"
        borderColor="border.muted"
        borderRadius="2xl"
        shadow="lifted"
        p={{ base: '5', md: '6' }}
      >
        <HStack justify="space-between">
          <Stack gap="0">
            <Text fontSize="xs" color="fg.muted" fontWeight="medium">
              Today
            </Text>
            <Text fontWeight="semibold">2 of 3 done</Text>
          </Stack>
          <Box w="28" h="2" bg="bg.muted" borderRadius="full" overflow="hidden">
            <Box w="66%" h="full" bg="brand.solid" borderRadius="full" />
          </Box>
        </HStack>
        {rows.map((r) => (
          <HStack
            key={r.name}
            gap="3"
            borderWidth="1px"
            borderColor={r.done ? 'brand.emphasized' : 'border.muted'}
            borderRadius="xl"
            px="4"
            py="3"
            bg={r.done ? 'brand.subtle' : 'bg'}
          >
            <Box
              w="9"
              h="9"
              borderRadius="full"
              display="grid"
              placeItems="center"
              flexShrink={0}
              bg={r.done ? 'brand.solid' : 'transparent'}
              borderWidth={r.done ? '0' : '2px'}
              borderColor="border.emphasized"
              color="white"
            >
              {r.done && <Check size={18} strokeWidth={3} />}
            </Box>
            <Stack gap="1" flex="1" minW="0">
              <Text fontWeight="medium" truncate>
                {r.name}
              </Text>
              <HStack gap="1" color="streak.fg" fontSize="xs" fontWeight="medium">
                <Flame size={13} />
                <Text>{r.streak} day streak</Text>
              </HStack>
            </Stack>
            <HStack gap="1" display={{ base: 'none', sm: 'flex' }}>
              {r.week.map((d, i) => (
                <Stack key={i} gap="0.5" align="center">
                  <Box w="2.5" h="2.5" borderRadius="full" bg={d ? 'brand.400' : 'bg.emphasized'} />
                  <Text fontSize="2xs" color="fg.subtle">
                    {WEEK[i]}
                  </Text>
                </Stack>
              ))}
            </HStack>
          </HStack>
        ))}
        <HStack
          gap="2"
          bg="streak.subtle"
          color="streak.fg"
          borderRadius="lg"
          px="3"
          py="2"
          fontSize="sm"
          fontWeight="medium"
        >
          <Sparkles size={15} />
          <Text>12 days! Two more to your best streak.</Text>
        </HStack>
      </Stack>
    </Box>
  );
}

export default function LandingPage() {
  return (
    <>
      <Box position="relative" overflow="hidden">
        <Box
          position="absolute"
          inset="0"
          bgGradient="to-b"
          gradientFrom="brand.subtle"
          gradientTo="bg"
          pointerEvents="none"
        />
        <Box
          position="absolute"
          inset="0"
          opacity="0.5"
          pointerEvents="none"
          backgroundImage="radial-gradient(circle at 1px 1px, var(--chakra-colors-border-emphasized) 1px, transparent 0)"
          backgroundSize="24px 24px"
          maskImage="linear-gradient(to bottom, black, transparent 80%)"
        />
        <Container maxW="6xl" position="relative" py={{ base: '14', md: '24' }}>
          <SimpleGrid
            columns={{ base: 1, lg: 2 }}
            gap={{ base: '14', lg: '16' }}
            alignItems="center"
          >
            <Stack gap="7">
              <Badge
                alignSelf="start"
                colorPalette="brand"
                variant="surface"
                size="lg"
                borderRadius="full"
                px="3"
              >
                <Sparkles size={14} /> Free for up to 3 habits
              </Badge>
              <Heading
                as="h1"
                fontSize={{ base: '5xl', md: '6xl' }}
                fontWeight="semibold"
                letterSpacing="-0.04em"
                lineHeight="1.02"
              >
                Small habits.
                <br />
                <Box as="span" color="brand.solid">
                  Real streaks.
                </Box>
              </Heading>
              <Text fontSize={{ base: 'lg', md: 'xl' }} color="fg.muted" maxW="lg" lineHeight="1.6">
                HabitLoop turns the things you mean to do into a one-tap daily check-in, with
                streaks that make tomorrow easier than today.
              </Text>
              <Stack gap="4">
                <HStack gap="3" flexWrap="wrap">
                  <CtaLink
                    href="/signup"
                    ctaId="hero_start_free"
                    location="hero"
                    colorPalette="brand"
                    size="xl"
                    shadow="lifted"
                  >
                    Start free
                  </CtaLink>
                  <CtaLink
                    href="/pricing"
                    ctaId="hero_see_pricing"
                    location="hero"
                    variant="outline"
                    size="xl"
                    bg="bg"
                  >
                    See pricing
                  </CtaLink>
                </HStack>
                <HStack gap="5" color="fg.muted" fontSize="sm" flexWrap="wrap">
                  {['No card needed', 'Set up in two minutes', 'Private by default'].map((t) => (
                    <HStack key={t} gap="1.5">
                      <Box color="brand.solid">
                        <Check size={15} strokeWidth={3} />
                      </Box>
                      <Text>{t}</Text>
                    </HStack>
                  ))}
                </HStack>
              </Stack>
            </Stack>
            <DashboardPreview />
          </SimpleGrid>
        </Container>
      </Box>

      <Container maxW="6xl" py={{ base: '16', md: '24' }}>
        <Stack gap="3" textAlign="center" mb={{ base: '10', md: '14' }} align="center">
          <Text color="brand.fg" fontWeight="semibold" fontSize="sm">
            Everything you need, nothing you don&apos;t
          </Text>
          <Heading as="h2" fontSize={{ base: '3xl', md: '4xl' }} letterSpacing="-0.03em">
            Built for the days motivation runs out
          </Heading>
        </Stack>
        <SimpleGrid columns={{ base: 1, sm: 2, lg: 3 }} gap="5">
          {features.map((f) => (
            <Stack
              key={f.title}
              gap="3"
              p="6"
              bg="bg"
              borderWidth="1px"
              borderColor="border.muted"
              borderRadius="2xl"
              shadow="card"
              transition="transform 0.2s, box-shadow 0.2s"
              _hover={{ transform: 'translateY(-2px)', shadow: 'lifted' }}
            >
              <Box
                color="brand.fg"
                bg="brand.subtle"
                borderRadius="l3"
                w="10"
                h="10"
                display="grid"
                placeItems="center"
              >
                {f.icon}
              </Box>
              <Heading as="h3" size="md" letterSpacing="-0.01em">
                {f.title}
              </Heading>
              <Text color="fg.muted">{f.body}</Text>
            </Stack>
          ))}
        </SimpleGrid>
      </Container>

      <Box
        bg="bg.canvas"
        borderYWidth="1px"
        borderColor="border.muted"
        py={{ base: '16', md: '24' }}
      >
        <Container maxW="5xl">
          <Heading
            as="h2"
            fontSize={{ base: '3xl', md: '4xl' }}
            letterSpacing="-0.03em"
            textAlign="center"
            mb={{ base: '10', md: '14' }}
          >
            Up and running in two minutes
          </Heading>
          <SimpleGrid columns={{ base: 1, md: 3 }} gap={{ base: '8', md: '6' }} position="relative">
            <Box
              display={{ base: 'none', md: 'block' }}
              position="absolute"
              top="6"
              left="16%"
              right="16%"
              borderTopWidth="2px"
              borderStyle="dashed"
              borderColor="brand.emphasized"
            />
            {steps.map((s) => (
              <Stack
                key={s.n}
                gap="3"
                align={{ base: 'start', md: 'center' }}
                textAlign={{ md: 'center' }}
                position="relative"
              >
                <Box
                  bg="brand.solid"
                  color="brand.contrast"
                  borderRadius="full"
                  w="12"
                  h="12"
                  display="grid"
                  placeItems="center"
                  fontWeight="semibold"
                  fontSize="lg"
                  shadow="lifted"
                  outline="6px solid"
                  outlineColor="bg.canvas"
                >
                  {s.n}
                </Box>
                <Heading as="h3" size="md">
                  {s.title}
                </Heading>
                <Text color="fg.muted">{s.body}</Text>
              </Stack>
            ))}
          </SimpleGrid>
        </Container>
      </Box>

      <Container maxW="6xl" py={{ base: '16', md: '24' }}>
        <Stack
          align="center"
          textAlign="center"
          gap="6"
          px={{ base: '6', md: '12' }}
          py={{ base: '12', md: '16' }}
          borderRadius="3xl"
          bgGradient="to-br"
          gradientFrom="brand.700"
          gradientTo="brand.900"
          color="white"
          shadow="lifted"
          position="relative"
          overflow="hidden"
        >
          <Box
            position="absolute"
            top="-24"
            right="-24"
            w="72"
            h="72"
            borderRadius="full"
            bg="brand.500"
            opacity="0.25"
            filter="blur(40px)"
          />
          <Heading
            as="h2"
            fontSize={{ base: '3xl', md: '4xl' }}
            letterSpacing="-0.03em"
            position="relative"
          >
            Your first streak starts today
          </Heading>
          <Text fontSize="lg" color="whiteAlpha.800" maxW="lg" position="relative">
            Pick one small thing. Check in once. Come back tomorrow.
          </Text>
          <CtaLink
            href="/signup"
            ctaId="steps_start_free"
            location="hero"
            size="xl"
            bg="white"
            color="brand.800"
            _hover={{ bg: 'brand.50' }}
            position="relative"
          >
            Create your first habit
          </CtaLink>
        </Stack>
      </Container>
    </>
  );
}
