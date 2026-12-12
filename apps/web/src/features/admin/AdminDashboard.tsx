'use client';

import {
  Button,
  Card,
  Code,
  Heading,
  NativeSelect,
  SimpleGrid,
  Spinner,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { StatTile } from '@/components/charts/BarChart';
import { PageHeader } from '@/components/PageHeader';
import { api, ApiError } from '@/lib/api';

const DAYS = 30;

/** Stored analytics events, for admins (ADMIN_EMAILS); the API answers 403 to everyone else. */
export function AdminDashboard() {
  const [name, setName] = useState('');
  const summary = useQuery({
    queryKey: ['admin', 'analytics', DAYS],
    queryFn: () => api.adminAnalytics(DAYS),
    retry: false,
  });
  const latest = useQuery({
    queryKey: ['admin', 'events', name],
    queryFn: () => api.adminEvents(name),
    retry: false,
  });

  const error = summary.error ?? latest.error;
  if (error) {
    return (
      <Text color="fg.error">
        {error instanceof ApiError && error.status === 403
          ? 'This page is for admins only.'
          : 'Could not load events.'}
      </Text>
    );
  }
  if (!summary.data || !latest.data) return <Spinner color="brand.solid" />;

  const top = summary.data.top_events;
  return (
    <Stack gap="8">
      <PageHeader
        title="Events"
        description="What is stored in analytics_events."
        actions={
          <Button
            size="sm"
            variant="outline"
            loading={summary.isFetching || latest.isFetching}
            onClick={() => {
              void summary.refetch();
              void latest.refetch();
            }}
          >
            <RefreshCw size={16} /> Refresh
          </Button>
        }
      />

      <Stack gap="3">
        <Heading size="md">Top events, last {DAYS} days</Heading>
        <SimpleGrid columns={{ base: 2, md: 4 }} gap="4">
          {top.map((e) => (
            <StatTile key={e.name} label={e.name} value={String(e.count)} />
          ))}
        </SimpleGrid>
      </Stack>

      <Card.Root variant="outline" borderRadius="2xl" borderColor="border.muted" shadow="card">
        <Card.Header flexDirection="row" justifyContent="space-between" flexWrap="wrap" gap="3">
          <Heading size="md">Latest 100</Heading>
          <NativeSelect.Root size="sm" width="64">
            <NativeSelect.Field
              aria-label="Filter by event"
              value={name}
              onChange={(e) => setName(e.target.value)}
            >
              <option value="">All events</option>
              {top.map((e) => (
                <option key={e.name} value={e.name}>
                  {e.name}
                </option>
              ))}
            </NativeSelect.Field>
            <NativeSelect.Indicator />
          </NativeSelect.Root>
        </Card.Header>
        <Card.Body>
          <Table.ScrollArea>
            <Table.Root size="sm">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader>Received</Table.ColumnHeader>
                  <Table.ColumnHeader>Event</Table.ColumnHeader>
                  <Table.ColumnHeader>Source</Table.ColumnHeader>
                  <Table.ColumnHeader>Properties</Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {latest.data.events.map((e) => (
                  <Table.Row key={e.event_id}>
                    <Table.Cell whiteSpace="nowrap">
                      {new Date(e.received_at).toLocaleString()}
                    </Table.Cell>
                    <Table.Cell>{e.name}</Table.Cell>
                    <Table.Cell>{e.source}</Table.Cell>
                    <Table.Cell>
                      <Code whiteSpace="pre-wrap" wordBreak="break-all">
                        {JSON.stringify(e.properties)}
                      </Code>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </Table.ScrollArea>
        </Card.Body>
      </Card.Root>
    </Stack>
  );
}
