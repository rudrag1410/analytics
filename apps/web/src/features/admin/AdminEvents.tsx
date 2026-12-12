'use client';

import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Flex,
  HStack,
  Spinner,
  Stack,
  Table,
  Text,
} from '@chakra-ui/react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import NextLink from 'next/link';
import { useState } from 'react';
import { Logo } from '@/components/Logo';
import { PageHeader } from '@/components/PageHeader';
import { PageLoader } from '@/components/PageLoader';
import { api } from '@/lib/api';

const time = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/** Properties as `key value` tags; URLs are shortened to their path. */
function Details({ properties }: { properties: unknown }) {
  const entries = Object.entries((properties ?? {}) as Record<string, unknown>).filter(
    ([key]) => key !== 'title',
  );
  if (entries.length === 0) return <Text color="fg.muted">—</Text>;
  return (
    <Flex gap="1.5" flexWrap="wrap">
      {entries.map(([key, value]) => (
        <Badge key={key} variant="surface" fontWeight="normal" textTransform="none">
          <Text as="span" color="fg.muted">
            {key}
          </Text>
          <Text as="span" fontWeight="medium" wordBreak="break-all">
            {String(value).replace(/^https?:\/\/[^/]+(?=\/)/, '')}
          </Text>
        </Badge>
      ))}
    </Flex>
  );
}

function Filter({
  label,
  count,
  active,
  onClick,
}: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <Button
      size="xs"
      borderRadius="full"
      variant={active ? 'solid' : 'outline'}
      colorPalette={active ? 'brand' : 'gray'}
      bg={active ? undefined : 'bg'}
      aria-pressed={active}
      onClick={onClick}
    >
      {label}
      <Text as="span" opacity="0.65">
        {count}
      </Text>
    </Button>
  );
}

/** Stored analytics events. Public: the API leaves out user, visitor and session ids. */
export function AdminEvents() {
  const [name, setName] = useState('');
  const events = useQuery({
    queryKey: ['admin', 'events', name],
    queryFn: () => api.adminEvents(name),
    placeholderData: keepPreviousData,
    retry: false,
  });

  if (events.isPending) return <PageLoader />;

  const totals = events.data?.totals ?? [];
  return (
    <Box minH="100dvh" bg="bg.canvas">
      <Box as="header" bg="bg" borderBottomWidth="1px" borderColor="border.muted">
        <Container maxW="6xl">
          <HStack h="14" justify="space-between">
            <Logo />
            <Button asChild size="sm" variant="ghost">
              <NextLink href="/">Open app</NextLink>
            </Button>
          </HStack>
        </Container>
      </Box>

      <Container as="main" maxW="6xl" py={{ base: '6', md: '10' }}>
        {!events.data ? (
          <Text color="fg.error">Could not load events.</Text>
        ) : (
          <Stack gap="6">
            <PageHeader
              title="Events"
              description={`Latest ${events.data.count} stored events`}
              actions={
                <Button
                  size="sm"
                  variant="outline"
                  bg="bg"
                  loading={events.isFetching}
                  onClick={() => void events.refetch()}
                >
                  <RefreshCw size={16} /> Refresh
                </Button>
              }
            />

            <Flex gap="2" flexWrap="wrap">
              <Filter
                label="All"
                count={totals.reduce((sum, t) => sum + t.count, 0)}
                active={name === ''}
                onClick={() => setName('')}
              />
              {totals.map((t) => (
                <Filter
                  key={t.name}
                  label={t.name}
                  count={t.count}
                  active={name === t.name}
                  onClick={() => setName(t.name)}
                />
              ))}
            </Flex>

            <Card.Root
              variant="outline"
              borderRadius="2xl"
              borderColor="border.muted"
              shadow="card"
              overflow="hidden"
            >
              <Table.ScrollArea>
                <Table.Root size="md" interactive>
                  <Table.Header>
                    <Table.Row bg="bg.muted">
                      <Table.ColumnHeader>Time</Table.ColumnHeader>
                      <Table.ColumnHeader>Event</Table.ColumnHeader>
                      <Table.ColumnHeader>Source</Table.ColumnHeader>
                      <Table.ColumnHeader>Details</Table.ColumnHeader>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {events.data.events.map((e) => (
                      <Table.Row key={e.event_id}>
                        <Table.Cell whiteSpace="nowrap" color="fg.muted">
                          {time.format(new Date(e.received_at))}
                        </Table.Cell>
                        <Table.Cell fontWeight="medium">{e.name}</Table.Cell>
                        <Table.Cell>
                          <Badge colorPalette={e.source === 'server' ? 'brand' : 'blue'}>
                            {e.source}
                          </Badge>
                        </Table.Cell>
                        <Table.Cell>
                          <Details properties={e.properties} />
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Table.ScrollArea>
              {events.isFetching && <Spinner size="sm" m="3" color="brand.solid" />}
            </Card.Root>
          </Stack>
        )}
      </Container>
    </Box>
  );
}
