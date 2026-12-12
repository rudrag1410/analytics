'use client';

import {
  Alert,
  Box,
  Button,
  EmptyState,
  HStack,
  Progress,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
} from '@chakra-ui/react';
import { FREE_HABIT_LIMIT } from '@habitloop/contracts';
import { Flame, Sprout, Trophy } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { useMe } from '@/features/auth/queries';
import { HabitCard } from './HabitCard';
import { NewHabitDialog } from './NewHabitDialog';
import { useHabits } from './queries';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function MiniStat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <HStack gap="3">
      <Box
        w="9"
        h="9"
        borderRadius="l3"
        bg="streak.subtle"
        color="streak.fg"
        display="grid"
        placeItems="center"
        flexShrink={0}
      >
        {icon}
      </Box>
      <Stack gap="0">
        <Text fontSize="xs" color="fg.muted">
          {label}
        </Text>
        <Text fontWeight="semibold">{value}</Text>
      </Stack>
    </HStack>
  );
}

export function Dashboard() {
  const me = useMe();
  const habits = useHabits();
  const now = new Date();
  const list = habits.data?.habits ?? [];
  const done = list.filter((h) => h.done_for_period).length;
  const firstName = me.data?.name?.split(' ')[0];
  const topStreak = Math.max(0, ...list.map((h) => h.current_streak));
  const bestEver = Math.max(0, ...list.map((h) => h.longest_streak));
  const allDone = list.length > 0 && done === list.length;

  return (
    <Stack gap="8">
      <PageHeader
        eyebrow={now.toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        })}
        title={`${greeting(now.getHours())}${firstName ? `, ${firstName}` : ''}`}
        actions={<NewHabitDialog />}
      />

      {list.length > 0 && (
        <Stack
          gap="5"
          p={{ base: '5', md: '6' }}
          bg="bg"
          borderWidth="1px"
          borderColor="border.muted"
          borderRadius="2xl"
          shadow="card"
        >
          <Stack gap="3">
            <HStack justify="space-between" align="baseline">
              <Text fontWeight="semibold" fontSize="lg" data-testid="progress-summary">
                {allDone ? 'All done for today. Nice.' : `${done} of ${list.length} done`}
              </Text>
              <Text color="fg.muted" fontSize="sm">
                {Math.round((done / list.length) * 100)}%
              </Text>
            </HStack>
            <Progress.Root
              value={(done / list.length) * 100}
              colorPalette="brand"
              size="md"
              borderRadius="full"
              aria-label="Today's progress"
            >
              <Progress.Track borderRadius="full" bg="bg.muted">
                <Progress.Range borderRadius="full" />
              </Progress.Track>
            </Progress.Root>
          </Stack>
          <SimpleGrid columns={{ base: 2, sm: 3 }} gap="4">
            <MiniStat
              icon={<Flame size={18} />}
              label="Longest current streak"
              value={topStreak === 0 ? '—' : `${topStreak}`}
            />
            <MiniStat
              icon={<Trophy size={18} />}
              label="Best streak ever"
              value={bestEver === 0 ? '—' : `${bestEver}`}
            />
            {me.data?.plan === 'free' && (
              <Box display={{ base: 'none', sm: 'block' }}>
                <MiniStat
                  icon={<Sprout size={18} />}
                  label="Free habits used"
                  value={`${list.length} of ${FREE_HABIT_LIMIT}`}
                />
              </Box>
            )}
          </SimpleGrid>
        </Stack>
      )}

      {habits.isPending ? (
        <Stack gap="3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h="20" borderRadius="xl" />
          ))}
        </Stack>
      ) : habits.isError ? (
        <Alert.Root status="error" borderRadius="xl">
          <Alert.Indicator />
          <Alert.Title>Could not load your habits.</Alert.Title>
          <Button size="sm" variant="outline" ms="auto" onClick={() => habits.refetch()}>
            Retry
          </Button>
        </Alert.Root>
      ) : list.length === 0 ? (
        <EmptyState.Root
          bg="bg"
          borderWidth="1px"
          borderStyle="dashed"
          borderColor="border.emphasized"
          borderRadius="2xl"
          py="14"
        >
          <EmptyState.Content>
            <EmptyState.Indicator color="brand.solid">
              <Sprout />
            </EmptyState.Indicator>
            <EmptyState.Title>No habits yet</EmptyState.Title>
            <EmptyState.Description>
              Start with something small you can do today.
            </EmptyState.Description>
          </EmptyState.Content>
        </EmptyState.Root>
      ) : (
        <Stack gap="3">
          <Text fontSize="sm" fontWeight="semibold" color="fg.muted">
            Your habits
          </Text>
          {list.map((h) => (
            <HabitCard key={h.id} habit={h} />
          ))}
        </Stack>
      )}
    </Stack>
  );
}
