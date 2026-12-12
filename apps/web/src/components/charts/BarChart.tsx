'use client';

import { Box, Flex, HStack, Stack, Table, Text } from '@chakra-ui/react';
import { useId, useState, type ReactNode } from 'react';

export interface Bar {
  key: string;
  /** Axis / tooltip label. */
  label: string;
  value: number;
}

interface BarChartProps {
  bars: Bar[];
  /** What a value counts, for the tooltip and table header ("check-ins"). */
  unit: string;
  height?: number;
  /** Label every n-th bar on the axis (others stay unlabeled to avoid collisions). */
  labelEvery?: number;
  /** Accessible name; the visible title is the caller's heading. */
  ariaLabel: string;
}

/**
 * Single-series vertical bars: one brand hue (no legend needed), thin bars with 4px rounded tops
 * anchored to the baseline, 2px gaps, recessive baseline, a hover/focus tooltip and a table view.
 */
export function BarChart({ bars, unit, height = 140, labelEvery = 1, ariaLabel }: BarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const tableId = useId();
  const max = Math.max(1, ...bars.map((b) => b.value));
  const current = active === null ? null : bars[active];

  return (
    <Stack gap="2">
      <Text fontSize="sm" color="fg.muted" minH="5" aria-live="polite">
        {current ? `${current.label}: ${current.value} ${unit}` : ' '}
      </Text>
      <Flex
        role="img"
        aria-label={ariaLabel}
        aria-describedby={tableId}
        h={`${height}px`}
        align="end"
        gap="2px"
        borderBottomWidth="1px"
        borderColor="border.muted"
        onMouseLeave={() => setActive(null)}
      >
        {bars.map((b, i) => (
          <Flex
            key={b.key}
            flex="1"
            h="full"
            align="end"
            cursor="default"
            tabIndex={0}
            outline="none"
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
          >
            <Box
              w="full"
              maxW="28px"
              mx="auto"
              h={b.value === 0 ? '0' : `${Math.max(2, (b.value / max) * 100)}%`}
              bg={active === i ? 'brand.fg' : 'brand.solid'}
              borderTopRadius="4px"
              transition="background 0.1s"
            />
          </Flex>
        ))}
      </Flex>
      <HStack gap="2px" aria-hidden>
        {bars.map((b, i) => (
          <Text key={b.key} flex="1" fontSize="2xs" color="fg.subtle" textAlign="center" truncate>
            {i % labelEvery === 0 ? b.label : ''}
          </Text>
        ))}
      </HStack>
      <Box as="details" fontSize="sm" color="fg.muted">
        <Box as="summary" cursor="pointer" w="fit-content">
          Show as table
        </Box>
        <Table.Root id={tableId} size="sm" mt="2" variant="outline">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader>Label</Table.ColumnHeader>
              <Table.ColumnHeader textAlign="end">{unit}</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {bars.map((b) => (
              <Table.Row key={b.key}>
                <Table.Cell>{b.label}</Table.Cell>
                <Table.Cell textAlign="end">{b.value}</Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table.Root>
      </Box>
    </Stack>
  );
}

/** A headline number: when the answer is one value, it is not a chart. */
export function StatTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <Stack gap="1" p="5" borderWidth="1px" borderRadius="l3" bg="bg" shadow="card">
      <HStack justify="space-between" color="fg.muted">
        <Text fontSize="sm" fontWeight="medium">
          {label}
        </Text>
        {icon && (
          <Box color="brand.fg" bg="brand.subtle" borderRadius="l2" p="1.5">
            {icon}
          </Box>
        )}
      </HStack>
      <Text fontSize="3xl" fontWeight="semibold" letterSpacing="-0.02em" lineHeight="1.1">
        {value}
      </Text>
      {hint && (
        <Text fontSize="xs" color="fg.subtle">
          {hint}
        </Text>
      )}
    </Stack>
  );
}
