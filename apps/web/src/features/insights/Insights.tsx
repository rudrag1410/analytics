'use client';

import {
  Box,
  Button,
  Card,
  Heading,
  HStack,
  SegmentGroup,
  SimpleGrid,
  Spinner,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react';
import type { InsightsRange, InsightsResponse } from '@habitloop/contracts';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, CalendarDays, CheckCircle2, Download, Lock, Percent } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BarChart, StatTile } from '@/components/charts/BarChart';
import { CtaLink } from '@/components/CtaLink';
import { PageHeader } from '@/components/PageHeader';
import { useMe } from '@/features/auth/queries';
import { track, useTrackOnce } from '@/lib/analytics/react';
import { api, EXPORT_CSV_URL } from '@/lib/api';

const RANGES: { value: InsightsRange; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All time' },
];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const pct = (x: number) => `${Math.round(x * 100)}%`;
const shortDate = (d: string) =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });

function Locked() {
  useTrackOnce('upgrade_prompt_viewed', { reason: 'insights_locked', plan_current: 'free' });
  return (
    <Card.Root
      variant="outline"
      borderRadius="2xl"
      borderColor="border.muted"
      shadow="card"
      overflow="hidden"
    >
      <Box
        h="36"
        bgGradient="to-br"
        gradientFrom="brand.subtle"
        gradientTo="bg"
        display="flex"
        alignItems="end"
        gap="2"
        px="8"
        pt="8"
        aria-hidden
      >
        {[40, 65, 35, 80, 55, 95, 70, 50, 85, 60, 75, 90].map((h, i) => (
          <Box key={i} flex="1" h={`${h}%`} bg="brand.emphasized" borderTopRadius="md" />
        ))}
      </Box>
      <Card.Body gap="4" alignItems="start" p={{ base: '6', md: '8' }}>
        <HStack color="brand.fg" gap="2">
          <Lock size={16} />
          <Text fontWeight="semibold" fontSize="sm">
            Insights are a Pro feature
          </Text>
        </HStack>
        <Text color="fg.muted" maxW="lg">
          See completion rates, streaks and your best day across all habits, and export your
          check-ins. Pro is free during the beta.
        </Text>
        <CtaLink
          href="/upgrade?trigger=insights_locked&next=/insights"
          ctaId="insights_upgrade"
          location="dashboard"
          colorPalette="brand"
        >
          Unlock insights
        </CtaLink>
      </Card.Body>
    </Card.Root>
  );
}

function Report({ data }: { data: InsightsResponse }) {
  const daily = data.daily.slice(-90); // "all" can be long: keep the chart readable
  return (
    <Stack gap="6">
      <SimpleGrid columns={{ base: 1, sm: 3 }} gap="4">
        <StatTile
          label="Check-ins"
          value={String(data.totals.checkins)}
          icon={<CheckCircle2 size={16} />}
        />
        <StatTile
          label="Completion"
          value={pct(data.totals.completion_rate)}
          hint="Check-ins ÷ check-ins possible"
          icon={<Percent size={16} />}
        />
        <StatTile
          label="Best day"
          value={data.best_weekday === null ? '—' : WEEKDAYS[data.best_weekday]!}
          icon={<CalendarDays size={16} />}
        />
      </SimpleGrid>

      <Card.Root variant="outline" borderRadius="2xl" borderColor="border.muted" shadow="card">
        <Card.Header>
          <HStack gap="2">
            <Box color="brand.fg">
              <BarChart3 size={18} />
            </Box>
            <Heading size="md">Check-ins per day</Heading>
          </HStack>
          {daily.length < data.daily.length && (
            <Text fontSize="sm" color="fg.muted">
              Last 90 days shown
            </Text>
          )}
        </Card.Header>
        <Card.Body>
          <BarChart
            ariaLabel="Check-ins per day"
            unit="check-ins"
            bars={daily.map((d) => ({ key: d.date, label: shortDate(d.date), value: d.checkins }))}
            labelEvery={Math.ceil(daily.length / 7)}
          />
        </Card.Body>
      </Card.Root>

      <Card.Root variant="outline" borderRadius="2xl" borderColor="border.muted" shadow="card">
        <Card.Header>
          <Heading size="md">By habit</Heading>
        </Card.Header>
        <Card.Body>
          {data.habits.length === 0 ? (
            <Text color="fg.muted">No active habits yet.</Text>
          ) : (
            <Table.Root size="sm" interactive>
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader>Habit</Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">Check-ins</Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">Completion</Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">Streak</Table.ColumnHeader>
                  <Table.ColumnHeader textAlign="end">Best</Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {data.habits.map((h) => (
                  <Table.Row key={h.habit_id}>
                    <Table.Cell>{h.name}</Table.Cell>
                    <Table.Cell textAlign="end">{h.checkins}</Table.Cell>
                    <Table.Cell textAlign="end">{pct(h.completion_rate)}</Table.Cell>
                    <Table.Cell textAlign="end">{h.current_streak}</Table.Cell>
                    <Table.Cell textAlign="end">{h.longest_streak}</Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          )}
        </Card.Body>
      </Card.Root>
    </Stack>
  );
}

export function Insights() {
  const me = useMe();
  const [range, setRange] = useState<InsightsRange>('30d');
  const isPro = me.data?.plan === 'pro';
  const insights = useQuery({
    queryKey: ['insights', range],
    queryFn: () => api.insights(range),
    enabled: isPro,
  });

  // Once per range the user actually sees with data.
  const shownRange = insights.data?.range;
  useEffect(() => {
    if (shownRange) track('insights_viewed', { range: shownRange });
  }, [shownRange]);

  if (!me.data) return null;
  return (
    <Stack gap="8">
      <PageHeader
        title="Insights"
        description="How your habits are going, across every habit."
        actions={
          isPro && (
            <>
              <SegmentGroup.Root
                size="sm"
                bg="bg"
                value={range}
                onValueChange={(e) => setRange(e.value as InsightsRange)}
              >
                <SegmentGroup.Indicator />
                <SegmentGroup.Items items={RANGES} />
              </SegmentGroup.Root>
              <Button asChild size="sm" variant="outline">
                <a href={EXPORT_CSV_URL} download>
                  <Download size={16} /> Export CSV
                </a>
              </Button>
            </>
          )
        }
      />
      {!isPro ? (
        <Locked />
      ) : insights.data ? (
        <Report data={insights.data} />
      ) : insights.isError ? (
        <Text color="fg.error">Could not load insights.</Text>
      ) : (
        <Spinner color="brand.solid" />
      )}
    </Stack>
  );
}
